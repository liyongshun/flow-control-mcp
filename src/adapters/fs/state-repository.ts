import { buildBusinessControl, buildFlowReceipt, getNextSeq } from "../../domain/business-control.js";
import type { ControlContext } from "../../domain/schemas.js";
import type { FlowCommand, FlowInputByCommand, FlowPaths, FlowReceipt, JsonObject } from "../../domain/types.js";
import { StateJsonFile } from "./state-json-file.js";
import { withFileLock, type FileLockOptions } from "./file-lock.js";

export interface StateRepositoryOptions extends FileLockOptions {
  readonly now?: () => number;
}

export class StateRepository {
  private readonly stateFile: StateJsonFile;
  private readonly now: () => number;

  constructor(
    private readonly paths: FlowPaths,
    private readonly options: StateRepositoryOptions = {}
  ) {
    this.now = options.now ?? Date.now;
    this.stateFile = new StateJsonFile(paths.statePath, this.now);
  }

  async updateBusinessControl<C extends FlowCommand>(
    command: C,
    input: FlowInputByCommand[C],
    context: ControlContext,
    operationId: string
  ): Promise<FlowReceipt> {
    return withFileLock(this.paths.lockPath, operationId, this.options, async () => {
      const currentState = await this.readState();
      const seq = getNextSeq(currentState);
      const updatedAt = this.now();
      const businessControl = buildBusinessControl(command, input, context, seq, updatedAt);
      await this.stateFile.writeObjectAtomically({ ...currentState, businessControl }, operationId);
      return buildFlowReceipt(businessControl, operationId);
    });
  }

  async readState(): Promise<JsonObject> {
    return this.stateFile.readObject({ missingAsEmpty: true });
  }
}
