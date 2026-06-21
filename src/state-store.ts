import { assertCommandAllowedByContext } from "./domain/business-control.js";
import type { ControlContext } from "./domain/schemas.js";
import type { FlowCommand, FlowInputByCommand, FlowPaths, FlowReceipt, JsonObject } from "./domain/types.js";
import { ControlContextReader } from "./adapters/fs/control-context-reader.js";
import { StateRepository } from "./adapters/fs/state-repository.js";
import { withFileLock } from "./adapters/fs/file-lock.js";

export interface StateStoreOptions {
  readonly lockTimeoutMs?: number;
  readonly staleLockMs?: number;
  readonly now?: () => number;
}

export class StateStore {
  private readonly contextReader: ControlContextReader;
  private readonly repository: StateRepository;

  constructor(
    private readonly paths: FlowPaths,
    options: StateStoreOptions = {}
  ) {
    this.contextReader = new ControlContextReader(paths.contextPath);
    this.repository = new StateRepository(paths, toRepositoryOptions(options));
  }

  async loadContext(): Promise<ControlContext> {
    return this.contextReader.read();
  }

  async applyCommand<C extends FlowCommand>(
    command: C,
    input: FlowInputByCommand[C],
    operationId: string
  ): Promise<FlowReceipt> {
    const context = await this.loadContext();
    assertCommandAllowedByContext(command, input, context);
    return this.repository.updateBusinessControl(command, input, context, operationId);
  }

  async readStateForDiagnostics(): Promise<JsonObject> {
    return this.repository.readState();
  }
}

function toRepositoryOptions(options: StateStoreOptions) {
  return {
    ...(options.lockTimeoutMs === undefined ? {} : { timeoutMs: options.lockTimeoutMs }),
    ...(options.staleLockMs === undefined ? {} : { staleLockMs: options.staleLockMs }),
    ...(options.now === undefined ? {} : { now: options.now })
  };
}

export async function withStateLock<T>(
  lockPath: string,
  operationId: string,
  timeoutMs: number,
  staleLockMs: number,
  callback: () => Promise<T>
): Promise<T> {
  return withFileLock(lockPath, operationId, { timeoutMs, staleLockMs }, callback);
}
