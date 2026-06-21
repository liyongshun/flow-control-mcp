import * as z from "zod/v4";
import { SERVER_NAME } from "../version.js";

export const nonEmptyIdSchema = z.string().trim().min(1).max(256);
export const reasonSchema = z.string().trim().min(1).max(256);
export const messageSchema = z.string().max(4000).optional();

export const finishInputSchema = z
  .object({
    result: z.enum(["success", "failure"]),
    reason: reasonSchema.optional(),
    message: messageSchema
  })
  .strict();

export const pauseInputSchema = z
  .object({
    reason: reasonSchema,
    message: messageSchema
  })
  .strict();

export const resumeInputSchema = z
  .object({
    message: messageSchema
  })
  .strict();

export const rewindToInputSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("last_stable")
    })
    .strict(),
  z
    .object({
      kind: z.literal("checkpoint"),
      checkpointId: nonEmptyIdSchema
    })
    .strict()
]);

export const rewindInputSchema = z
  .object({
    rewindTo: rewindToInputSchema,
    reason: reasonSchema,
    message: messageSchema
  })
  .strict();

export const abortInputSchema = z
  .object({
    reason: reasonSchema,
    message: messageSchema
  })
  .strict();

const checkpointTargetSchema = z
  .object({
    kind: z.literal("checkpoint"),
    checkpointId: nonEmptyIdSchema
  })
  .strict();

export const controlContextSchema = z
  .object({
    runId: nonEmptyIdSchema,
    stage: nonEmptyIdSchema,
    actionIndex: z.number().int().nonnegative(),
    rewind: z
      .object({
        allowedTargets: z.array(checkpointTargetSchema).default([])
      })
      .strict()
      .optional()
  })
  .passthrough();

export const flowToolNameSchema = z.enum([
  "flow.finish",
  "flow.pause",
  "flow.resume",
  "flow.rewind",
  "flow.abort"
]);

export const businessControlStateSchema = z.enum([
  "succeeded",
  "failed",
  "waiting",
  "ready",
  "rewind_requested",
  "aborted"
]);

export const flowReceiptOutputSchema = z
  .object({
    ok: z.literal(true),
    server: z.literal(SERVER_NAME),
    command: flowToolNameSchema,
    state: businessControlStateSchema,
    runId: z.string(),
    stage: z.string(),
    actionIndex: z.number().int().nonnegative(),
    seq: z.number().int().positive(),
    updatedAt: z.number().int().nonnegative(),
    operationId: z.string()
  })
  .strict();

export type FinishInput = z.infer<typeof finishInputSchema>;
export type PauseInput = z.infer<typeof pauseInputSchema>;
export type ResumeInput = z.infer<typeof resumeInputSchema>;
export type RewindInput = z.infer<typeof rewindInputSchema>;
export type AbortInput = z.infer<typeof abortInputSchema>;
export type RewindToInput = z.infer<typeof rewindToInputSchema>;
export type ControlContext = z.infer<typeof controlContextSchema>;
