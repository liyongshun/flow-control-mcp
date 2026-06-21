import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import {
  abortInputSchema,
  finishInputSchema,
  flowReceiptOutputSchema,
  pauseInputSchema,
  resumeInputSchema,
  rewindInputSchema
} from "../../domain/schemas.js";
import type { FlowCommand, FlowToolName } from "../../domain/types.js";

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false
} satisfies ToolAnnotations;

export interface FlowToolSpec {
  readonly command: FlowCommand;
  readonly name: FlowToolName;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: object;
  readonly outputSchema: typeof flowReceiptOutputSchema;
  readonly annotations: ToolAnnotations;
}

export const toolSpecs = [
  {
    command: "finish",
    name: "flow.finish",
    title: "Finish business execution",
    description: "End the current business action with an explicit success or failure conclusion.",
    inputSchema: finishInputSchema,
    outputSchema: flowReceiptOutputSchema,
    annotations: writeAnnotations
  },
  {
    command: "pause",
    name: "flow.pause",
    title: "Pause business execution",
    description: "Pause the current business action while waiting for a user, dependency, or external system.",
    inputSchema: pauseInputSchema,
    outputSchema: flowReceiptOutputSchema,
    annotations: writeAnnotations
  },
  {
    command: "resume",
    name: "flow.resume",
    title: "Resume business execution",
    description: "Mark a waiting business action as ready for continued scheduling.",
    inputSchema: resumeInputSchema,
    outputSchema: flowReceiptOutputSchema,
    annotations: writeAnnotations
  },
  {
    command: "rewind",
    name: "flow.rewind",
    title: "Request business rewind",
    description: "Request a rewind to the last stable point or an authorized checkpoint before re-execution.",
    inputSchema: rewindInputSchema,
    outputSchema: flowReceiptOutputSchema,
    annotations: writeAnnotations
  },
  {
    command: "abort",
    name: "flow.abort",
    title: "Abort business flow",
    description: "Terminate the current business flow without treating it as business failure.",
    inputSchema: abortInputSchema,
    outputSchema: flowReceiptOutputSchema,
    annotations: writeAnnotations
  }
] as const satisfies readonly FlowToolSpec[];
