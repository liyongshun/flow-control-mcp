import type { AbortInput, FinishInput, PauseInput, ResumeInput, RewindInput, RewindToInput } from "./schemas.js";
import type { SERVER_NAME } from "../version.js";

export type FlowCommand = "finish" | "pause" | "resume" | "rewind" | "abort";
export type FlowToolName = `flow.${FlowCommand}`;
export type FinishResult = "success" | "failure";
export type BusinessControlState = "succeeded" | "failed" | "waiting" | "ready" | "rewind_requested" | "aborted";

export interface FlowPaths {
  readonly reqPath: string;
  readonly runsDir: string;
  readonly contextPath: string;
  readonly statePath: string;
  readonly lockPath: string;
}

export type FlowInputByCommand = {
  finish: FinishInput;
  pause: PauseInput;
  resume: ResumeInput;
  rewind: RewindInput;
  abort: AbortInput;
};

export type FlowToolInput = FlowInputByCommand[FlowCommand];

export interface BusinessControl {
  readonly state: BusinessControlState;
  readonly lastCommand: FlowCommand;
  readonly runId: string;
  readonly stage: string;
  readonly actionIndex: number;
  readonly seq: number;
  readonly updatedAt: number;
  readonly result?: FinishResult;
  readonly reason?: string;
  readonly message?: string;
  readonly rewindTo?: RewindToInput;
}

export interface FlowReceipt {
  readonly ok: true;
  readonly server: typeof SERVER_NAME;
  readonly command: FlowToolName;
  readonly state: BusinessControlState;
  readonly runId: string;
  readonly stage: string;
  readonly actionIndex: number;
  readonly seq: number;
  readonly updatedAt: number;
  readonly operationId: string;
}

export interface JsonObject {
  [key: string]: unknown;
}
