import { open, readFile, rename } from "node:fs/promises";
import path from "node:path";
import { ERROR_CODES, FlowControlMcpError, getNodeErrorCode, toFlowControlMcpError } from "../../errors.js";
import { isJsonObject } from "../../domain/json.js";
import type { JsonObject } from "../../domain/types.js";
import { bestEffortUnlink, retryTransientFileOperation } from "./file-lock.js";

export class StateJsonFile {
  constructor(
    private readonly filePath: string,
    private readonly now: () => number = Date.now
  ) {}

  async readObject(options: { missingAsEmpty: true }): Promise<JsonObject>;
  async readObject(options?: { missingAsEmpty?: false }): Promise<JsonObject>;
  async readObject(options: { missingAsEmpty?: boolean } = {}): Promise<JsonObject> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(await readFile(this.filePath, "utf8"));
    } catch (error) {
      if (options.missingAsEmpty === true && getNodeErrorCode(error) === "ENOENT") {
        return {};
      }

      throw new FlowControlMcpError(ERROR_CODES.STATE_INVALID, "State file is not valid JSON.", {
        cause: error,
        details: { path: this.filePath }
      });
    }

    if (!isJsonObject(parsedJson)) {
      throw new FlowControlMcpError(ERROR_CODES.STATE_INVALID, "State file must contain a JSON object.", {
        details: { path: this.filePath }
      });
    }

    return parsedJson;
  }

  async writeObjectAtomically(value: JsonObject, operationId: string): Promise<void> {
    const tmpPath = path.join(
      path.dirname(this.filePath),
      `.state.json.${process.pid}.${sanitizePathFragment(operationId)}.${this.now()}.tmp`
    );

    try {
      const serialized = `${JSON.stringify(value, null, 2)}\n`;
      const handle = await open(tmpPath, "wx");
      try {
        await handle.writeFile(serialized, { encoding: "utf8" });
        await handle.datasync();
      } finally {
        await handle.close();
      }

      await retryTransientFileOperation(() => rename(tmpPath, this.filePath));
      await bestEffortFsyncDirectory(path.dirname(this.filePath));
    } catch (error) {
      await bestEffortUnlink(tmpPath);
      throw new FlowControlMcpError(ERROR_CODES.WRITE_FAILED, "Failed to atomically write state.json.", {
        cause: toFlowControlMcpError(error),
        details: { path: this.filePath }
      });
    }
  }
}

async function bestEffortFsyncDirectory(dirPath: string): Promise<void> {
  try {
    const handle = await open(dirPath, "r");
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch {
    // Directory fsync is unavailable on some platforms, including common Windows setups.
  }
}

function sanitizePathFragment(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
}
