import { FlowService, type FlowServiceOptions } from "./application/flow-service.js";
import { registerFlowTools, toToolResult } from "./adapters/mcp/tools.js";
import type { FlowCommand, FlowInputByCommand, FlowReceipt } from "./types.js";

export interface ExecuteFlowOptions extends FlowServiceOptions {
  readonly operationId?: string;
}

export async function executeFlowCommand<C extends FlowCommand>(
  command: C,
  input: FlowInputByCommand[C],
  options: ExecuteFlowOptions = {}
): Promise<FlowReceipt> {
  const service = new FlowService(options);
  return service.execute(command, input, options.operationId === undefined ? {} : { operationId: options.operationId });
}

export { FlowService, registerFlowTools, toToolResult };
