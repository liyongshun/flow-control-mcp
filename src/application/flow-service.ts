import { randomUUID } from "node:crypto";
import type { FlowCommand, FlowInputByCommand, FlowPaths, FlowReceipt } from "../domain/types.js";
import { toFlowControlMcpError } from "../errors.js";
import { StderrJsonLogger, type FlowLogger } from "../log.js";
import { resolveFlowPaths } from "../paths.js";
import { StateStore, type StateStoreOptions } from "../state-store.js";

export interface FlowServiceOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly logger?: FlowLogger;
  readonly storeOptions?: StateStoreOptions;
  readonly operationIdFactory?: () => string;
}

export interface FlowExecutionOptions {
  readonly operationId?: string;
}

export class FlowService {
  private readonly env: NodeJS.ProcessEnv;
  private readonly logger: FlowLogger;
  private readonly storeOptions: StateStoreOptions | undefined;
  private readonly operationIdFactory: () => string;
  private cachedPaths: FlowPaths | undefined;
  private cachedStore: StateStore | undefined;
  private cachedReqPathValue: string | undefined;

  constructor(options: FlowServiceOptions = {}) {
    this.env = options.env ?? process.env;
    this.logger = options.logger ?? new StderrJsonLogger();
    this.storeOptions = options.storeOptions;
    this.operationIdFactory = options.operationIdFactory ?? randomUUID;
  }

  async execute<C extends FlowCommand>(
    command: C,
    input: FlowInputByCommand[C],
    options: FlowExecutionOptions = {}
  ): Promise<FlowReceipt> {
    const operationId = options.operationId ?? this.operationIdFactory();
    const startedAt = Date.now();

    this.logger.event("info", "flow_command_received", {
      operationId,
      command: `flow.${command}`,
      messageLength: getMessageLength(input)
    });

    try {
      const store = this.getStore();
      const receipt = await store.applyCommand(command, input, operationId);

      this.logger.event("info", "flow_command_succeeded", {
        operationId,
        command: receipt.command,
        state: receipt.state,
        runId: receipt.runId,
        stage: receipt.stage,
        actionIndex: receipt.actionIndex,
        seq: receipt.seq,
        durationMs: Date.now() - startedAt
      });

      return receipt;
    } catch (error) {
      const flowError = toFlowControlMcpError(error);
      this.logger.event("error", "flow_command_failed", {
        operationId,
        command: `flow.${command}`,
        durationMs: Date.now() - startedAt,
        errorCode: flowError.code,
        error: flowError.message
      });
      throw error;
    }
  }

  getPaths(): FlowPaths {
    return this.getStoreBinding().paths;
  }

  private getStore(): StateStore {
    return this.getStoreBinding().store;
  }

  private getStoreBinding(): { paths: FlowPaths; store: StateStore } {
    const reqPathValue = this.env.FLOW_MCP_REQ_PATH;
    if (this.cachedStore !== undefined && this.cachedPaths !== undefined && this.cachedReqPathValue === reqPathValue) {
      return {
        paths: this.cachedPaths,
        store: this.cachedStore
      };
    }

    const paths = resolveFlowPaths(reqPathValue);
    const store = new StateStore(paths, this.storeOptions);
    this.cachedReqPathValue = reqPathValue;
    this.cachedPaths = paths;
    this.cachedStore = store;

    return { paths, store };
  }
}

function getMessageLength(input: { message?: string | undefined }): number | undefined {
  return input.message === undefined ? undefined : input.message.length;
}
