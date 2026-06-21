import { open, stat, unlink } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { ERROR_CODES, FlowControlMcpError, getNodeErrorCode } from "../../errors.js";
import { SERVER_NAME } from "../../version.js";

export const DEFAULT_LOCK_TIMEOUT_MS = 5_000;
export const DEFAULT_STALE_LOCK_MS = 30_000;

const TRANSIENT_WINDOWS_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

export interface FileLockOptions {
  readonly timeoutMs?: number;
  readonly staleLockMs?: number;
}

export async function withFileLock<T>(
  lockPath: string,
  operationId: string,
  options: FileLockOptions,
  callback: () => Promise<T>
): Promise<T> {
  const release = await acquireFileLock(
    lockPath,
    operationId,
    options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS,
    options.staleLockMs ?? DEFAULT_STALE_LOCK_MS
  );
  try {
    return await callback();
  } finally {
    await release();
  }
}

export async function retryTransientFileOperation<T>(operation: () => Promise<T>, attempts = 8): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientFileError(getNodeErrorCode(error)) || attempt === attempts - 1) {
        throw error;
      }

      await sleep(25 * (attempt + 1));
    }
  }

  throw lastError;
}

export async function bestEffortUnlink(filePath: string): Promise<void> {
  try {
    await retryTransientFileOperation(() => unlink(filePath));
  } catch {
    // Best effort cleanup only.
  }
}

async function acquireFileLock(
  lockPath: string,
  operationId: string,
  timeoutMs: number,
  staleLockMs: number
): Promise<() => Promise<void>> {
  const startedAt = Date.now();
  const deadline = startedAt + timeoutMs;

  while (Date.now() <= deadline) {
    try {
      const handle = await open(lockPath, "wx");
      try {
        await handle.writeFile(
          `${JSON.stringify({
            server: SERVER_NAME,
            operationId,
            pid: process.pid,
            createdAt: startedAt
          })}\n`,
          { encoding: "utf8" }
        );
      } finally {
        await handle.close();
      }

      return async () => {
        await bestEffortUnlink(lockPath);
      };
    } catch (error) {
      const code = getNodeErrorCode(error);
      if (code !== "EEXIST") {
        if (isTransientFileError(code)) {
          await sleep(50);
          continue;
        }

        throw new FlowControlMcpError(ERROR_CODES.WRITE_FAILED, "Failed to create state write lock.", {
          cause: error,
          details: { lockPath }
        });
      }

      await removeStaleLockIfNeeded(lockPath, staleLockMs);
      await sleep(50 + Math.floor(Math.random() * 50));
    }
  }

  throw new FlowControlMcpError(ERROR_CODES.WRITE_LOCK_TIMEOUT, `Timed out waiting for state write lock at ${lockPath}.`);
}

async function removeStaleLockIfNeeded(lockPath: string, staleLockMs: number): Promise<void> {
  try {
    const lockStat = await stat(lockPath);
    if (Date.now() - lockStat.mtimeMs > staleLockMs) {
      await retryTransientFileOperation(() => unlink(lockPath));
    }
  } catch (error) {
    if (getNodeErrorCode(error) === "ENOENT") {
      return;
    }

    if (!isTransientFileError(getNodeErrorCode(error))) {
      throw error;
    }
  }
}

function isTransientFileError(code: string | undefined): boolean {
  return code !== undefined && TRANSIENT_WINDOWS_CODES.has(code);
}
