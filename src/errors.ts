export const ERROR_CODES = {
  NODE_VERSION_UNSUPPORTED: "FLOW_NODE_VERSION_UNSUPPORTED",
  ENV_MISSING: "FLOW_ENV_MISSING",
  CONTEXT_NOT_FOUND: "FLOW_CONTEXT_NOT_FOUND",
  CONTEXT_INVALID: "FLOW_CONTEXT_INVALID",
  STATE_INVALID: "FLOW_STATE_INVALID",
  REWIND_TARGET_INVALID: "FLOW_REWIND_TARGET_INVALID",
  WRITE_LOCK_TIMEOUT: "FLOW_WRITE_LOCK_TIMEOUT",
  WRITE_FAILED: "FLOW_WRITE_FAILED",
  INTERNAL_ERROR: "FLOW_INTERNAL_ERROR"
} as const;

export type FlowErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export class FlowControlMcpError extends Error {
  readonly code: FlowErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: FlowErrorCode,
    message: string,
    options: { cause?: unknown; details?: Record<string, unknown> } = {}
  ) {
    super(`[${code}] ${message}`, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "FlowControlMcpError";
    this.code = code;
    if (options.details !== undefined) {
      this.details = options.details;
    }
  }
}

export function toFlowControlMcpError(error: unknown): FlowControlMcpError {
  if (error instanceof FlowControlMcpError) {
    return error;
  }

  const message = error instanceof Error ? error.message : "Unknown error";
  return new FlowControlMcpError(ERROR_CODES.INTERNAL_ERROR, message, { cause: error });
}

export function getNodeErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const maybeCode = (error as { code?: unknown }).code;
  return typeof maybeCode === "string" ? maybeCode : undefined;
}
