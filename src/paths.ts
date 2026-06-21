import path from "node:path";
import { ERROR_CODES, FlowControlMcpError } from "./errors.js";
import type { FlowPaths } from "./types.js";

export const FLOW_MCP_REQ_PATH_ENV = "FLOW_MCP_REQ_PATH";

export function resolveFlowPaths(reqPathValue: string | undefined): FlowPaths {
  const trimmed = reqPathValue?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    throw new FlowControlMcpError(
      ERROR_CODES.ENV_MISSING,
      `${FLOW_MCP_REQ_PATH_ENV} is required and must point to the workflow request directory.`
    );
  }

  const reqPath = path.resolve(trimmed);
  const runsDir = path.join(reqPath, ".runs");

  return {
    reqPath,
    runsDir,
    contextPath: path.join(runsDir, "control-context.json"),
    statePath: path.join(runsDir, "state.json"),
    lockPath: path.join(runsDir, "state.json.lock")
  };
}
