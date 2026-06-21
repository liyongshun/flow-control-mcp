import { describe, expect, it } from "vitest";
import { finishInputSchema, rewindInputSchema } from "../../src/schemas.js";

describe("tool schemas", () => {
  it("rejects forged scheduler fields", () => {
    const result = finishInputSchema.safeParse({
      result: "success",
      runId: "fake-run",
      statePath: "/tmp/state.json"
    });

    expect(result.success).toBe(false);
  });

  it("requires professional rewind target shape", () => {
    expect(
      rewindInputSchema.safeParse({
        target: "checkpoint-a",
        reason: "bad_shape"
      }).success
    ).toBe(false);

    expect(
      rewindInputSchema.safeParse({
        rewindTo: { kind: "last_stable" },
        reason: "retry_from_stable_point"
      }).success
    ).toBe(true);
  });
});
