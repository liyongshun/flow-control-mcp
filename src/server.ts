import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { FlowService } from "./application/flow-service.js";
import { registerFlowTools } from "./adapters/mcp/tools.js";
import { StderrJsonLogger } from "./log.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export function createFlowControlMcpServer(): McpServer {
  const service = new FlowService();
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION
  });

  registerFlowTools(server, service);
  return server;
}

export async function startStdioServer(): Promise<void> {
  const logger = new StderrJsonLogger();
  const server = createFlowControlMcpServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);
  logger.event("info", "server_started", {
    transport: "stdio",
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch
  });
}
