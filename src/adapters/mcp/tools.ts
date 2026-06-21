import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FlowService, type FlowServiceOptions } from "../../application/flow-service.js";
import type { FlowCommand, FlowInputByCommand, FlowReceipt } from "../../domain/types.js";
import { toolSpecs } from "./tool-specs.js";

export function registerFlowTools(
  server: McpServer,
  serviceOrOptions: FlowService | FlowServiceOptions = {}
): void {
  const service = serviceOrOptions instanceof FlowService ? serviceOrOptions : new FlowService(serviceOrOptions);

  for (const spec of toolSpecs) {
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.inputSchema,
        outputSchema: spec.outputSchema,
        annotations: spec.annotations
      },
      async (input: unknown) => toToolResult(await executeSpec(service, spec.command, input as never))
    );
  }
}

export function toToolResult(receipt: FlowReceipt): CallToolResult {
  const structuredContent: Record<string, unknown> = { ...receipt };

  return {
    structuredContent,
    content: [
      {
        type: "text",
        text: JSON.stringify(receipt)
      }
    ]
  };
}

function executeSpec<C extends FlowCommand>(
  service: FlowService,
  command: C,
  input: FlowInputByCommand[C]
): Promise<FlowReceipt> {
  return service.execute(command, input);
}
