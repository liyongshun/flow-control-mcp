import { SERVER_NAME } from "../../version.js";

const PORTABLE_FLOW_CONTROL_MCP_COMMAND = SERVER_NAME;
const FLOW_MCP_REQ_PATH_PLACEHOLDER = "${FLOW_MCP_REQ_PATH}";

export interface ClaudeMcpServerConfig {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: {
    readonly FLOW_MCP_REQ_PATH: string;
  };
}

export interface ClaudeMcpConfig {
  readonly mcpServers: Record<typeof SERVER_NAME, ClaudeMcpServerConfig>;
}

export function buildClaudeConfig(reqPath?: string): ClaudeMcpConfig {
  const trimmedReqPath = reqPath?.trim();

  return {
    mcpServers: {
      [SERVER_NAME]: {
        command: PORTABLE_FLOW_CONTROL_MCP_COMMAND,
        args: [],
        env: {
          FLOW_MCP_REQ_PATH:
            trimmedReqPath === undefined || trimmedReqPath.length === 0 ? FLOW_MCP_REQ_PATH_PLACEHOLDER : trimmedReqPath
        }
      }
    }
  };
}

export function formatClaudeConfig(config: ClaudeMcpConfig): string {
  const server = config.mcpServers[SERVER_NAME];
  return [
    "Claude Code MCP config:",
    "",
    JSON.stringify(config, null, 2),
    "",
    "Validation:",
    `  command: ${server.command}`,
    `  req path: ${server.env.FLOW_MCP_REQ_PATH}`,
    ""
  ].join("\n");
}
