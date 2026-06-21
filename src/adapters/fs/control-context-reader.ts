import { readFile, stat } from "node:fs/promises";
import { ERROR_CODES, FlowControlMcpError, getNodeErrorCode } from "../../errors.js";
import { controlContextSchema, type ControlContext } from "../../domain/schemas.js";

interface CachedContext {
  readonly mtimeMs: number;
  readonly size: number;
  readonly context: ControlContext;
}

export class ControlContextReader {
  private cachedContext: CachedContext | undefined;

  constructor(private readonly contextPath: string) {}

  async read(): Promise<ControlContext> {
    const contextStat = await this.statContext();
    if (
      this.cachedContext !== undefined &&
      this.cachedContext.mtimeMs === contextStat.mtimeMs &&
      this.cachedContext.size === contextStat.size
    ) {
      return this.cachedContext.context;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(await readFile(this.contextPath, "utf8"));
    } catch (error) {
      throw new FlowControlMcpError(ERROR_CODES.CONTEXT_INVALID, "Control context is not valid JSON.", {
        cause: error,
        details: { path: this.contextPath }
      });
    }

    const result = controlContextSchema.safeParse(parsedJson);
    if (!result.success) {
      throw new FlowControlMcpError(ERROR_CODES.CONTEXT_INVALID, "Control context does not match the flow-control-mcp contract.", {
        details: { issues: result.error.issues.map((issue) => issue.message) }
      });
    }

    this.cachedContext = {
      mtimeMs: contextStat.mtimeMs,
      size: contextStat.size,
      context: result.data
    };

    return result.data;
  }

  clearCache(): void {
    this.cachedContext = undefined;
  }

  private async statContext(): Promise<{ mtimeMs: number; size: number }> {
    try {
      const contextStat = await stat(this.contextPath);
      return {
        mtimeMs: contextStat.mtimeMs,
        size: contextStat.size
      };
    } catch (error) {
      if (getNodeErrorCode(error) === "ENOENT") {
        throw new FlowControlMcpError(
          ERROR_CODES.CONTEXT_NOT_FOUND,
          `Control context not found at ${this.contextPath}.`
        );
      }

      throw new FlowControlMcpError(ERROR_CODES.CONTEXT_INVALID, "Cannot access control context.", {
        cause: error,
        details: { path: this.contextPath }
      });
    }
  }
}
