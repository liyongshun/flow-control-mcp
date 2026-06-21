import { ERROR_CODES, FlowControlMcpError } from "../errors.js";
import type { ControlContext } from "./schemas.js";
import type {
  BusinessControl,
  BusinessControlState,
  FlowCommand,
  FlowInputByCommand,
  FlowReceipt,
  JsonObject
} from "./types.js";
import { isJsonObject } from "./json.js";
import { SERVER_NAME } from "../version.js";

export function assertCommandAllowedByContext<C extends FlowCommand>(
  command: C,
  input: FlowInputByCommand[C],
  context: ControlContext
): void {
  if (command !== "rewind") {
    return;
  }

  const rewindTo = (input as FlowInputByCommand["rewind"]).rewindTo;
  if (rewindTo.kind === "last_stable") {
    return;
  }

  const allowedTargets = context.rewind?.allowedTargets ?? [];
  const isAllowed = allowedTargets.some(
    (target) => target.kind === "checkpoint" && target.checkpointId === rewindTo.checkpointId
  );

  if (!isAllowed) {
    throw new FlowControlMcpError(
      ERROR_CODES.REWIND_TARGET_INVALID,
      `Rewind checkpoint "${rewindTo.checkpointId}" is not allowed by control-context.json.`
    );
  }
}

export function buildBusinessControl<C extends FlowCommand>(
  command: C,
  input: FlowInputByCommand[C],
  context: ControlContext,
  seq: number,
  updatedAt: number
): BusinessControl {
  const base = {
    state: stateForCommand(command, input),
    lastCommand: command,
    runId: context.runId,
    stage: context.stage,
    actionIndex: context.actionIndex,
    seq,
    updatedAt
  } satisfies Omit<BusinessControl, "result" | "reason" | "message" | "rewindTo">;

  switch (command) {
    case "finish": {
      const finishInput = input as FlowInputByCommand["finish"];
      return {
        ...base,
        result: finishInput.result,
        ...(finishInput.reason === undefined ? {} : { reason: finishInput.reason }),
        ...messagePatch(finishInput.message)
      };
    }
    case "pause": {
      const pauseInput = input as FlowInputByCommand["pause"];
      return {
        ...base,
        reason: pauseInput.reason,
        ...messagePatch(pauseInput.message)
      };
    }
    case "resume": {
      const resumeInput = input as FlowInputByCommand["resume"];
      return {
        ...base,
        ...messagePatch(resumeInput.message)
      };
    }
    case "rewind": {
      const rewindInput = input as FlowInputByCommand["rewind"];
      return {
        ...base,
        reason: rewindInput.reason,
        rewindTo: rewindInput.rewindTo,
        ...messagePatch(rewindInput.message)
      };
    }
    case "abort": {
      const abortInput = input as FlowInputByCommand["abort"];
      return {
        ...base,
        reason: abortInput.reason,
        ...messagePatch(abortInput.message)
      };
    }
  }
}

export function buildFlowReceipt(
  businessControl: BusinessControl,
  operationId: string
): FlowReceipt {
  return {
    ok: true,
    server: SERVER_NAME,
    command: `flow.${businessControl.lastCommand}`,
    state: businessControl.state,
    runId: businessControl.runId,
    stage: businessControl.stage,
    actionIndex: businessControl.actionIndex,
    seq: businessControl.seq,
    updatedAt: businessControl.updatedAt,
    operationId
  };
}

export function stateForCommand<C extends FlowCommand>(command: C, input: FlowInputByCommand[C]): BusinessControlState {
  switch (command) {
    case "finish":
      return (input as FlowInputByCommand["finish"]).result === "success" ? "succeeded" : "failed";
    case "pause":
      return "waiting";
    case "resume":
      return "ready";
    case "rewind":
      return "rewind_requested";
    case "abort":
      return "aborted";
  }
}

export function getNextSeq(state: JsonObject): number {
  const businessControl = state.businessControl;
  if (businessControl === undefined) {
    return 1;
  }

  if (!isJsonObject(businessControl)) {
    throw new FlowControlMcpError(ERROR_CODES.STATE_INVALID, "state.json.businessControl must be a JSON object.");
  }

  const currentSeq = businessControl.seq;
  if (currentSeq === undefined) {
    return 1;
  }

  if (!Number.isInteger(currentSeq) || typeof currentSeq !== "number" || currentSeq < 0) {
    throw new FlowControlMcpError(ERROR_CODES.STATE_INVALID, "state.json.businessControl.seq must be a non-negative integer.");
  }

  return currentSeq + 1;
}

function messagePatch(message: string | undefined): { message?: string } {
  if (message === undefined) {
    return {};
  }

  const trimmed = message.trim();
  return trimmed.length === 0 ? {} : { message: trimmed };
}
