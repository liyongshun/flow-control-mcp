import { describe, expect, it } from "vitest";
import {
  assertCommandAllowedByContext,
  buildBusinessControl,
  getNextSeq,
  stateForCommand
} from "../../src/domain/business-control.js";

const context = {
  runId: "run-123",
  stage: "design",
  actionIndex: 1
};

describe("business control domain", () => {
  it("maps commands to stable business states", () => {
    expect(stateForCommand("finish", { result: "success" })).toBe("succeeded");
    expect(stateForCommand("finish", { result: "failure" })).toBe("failed");
    expect(stateForCommand("pause", { reason: "user_required" })).toBe("waiting");
    expect(stateForCommand("resume", {})).toBe("ready");
    expect(stateForCommand("rewind", { rewindTo: { kind: "last_stable" }, reason: "retry" })).toBe(
      "rewind_requested"
    );
    expect(stateForCommand("abort", { reason: "cancelled" })).toBe("aborted");
  });

  it("builds business control without IO", () => {
    expect(
      buildBusinessControl("pause", { reason: "user_required", message: "  wait  " }, context, 3, 123456)
    ).toEqual({
      state: "waiting",
      lastCommand: "pause",
      runId: "run-123",
      stage: "design",
      actionIndex: 1,
      seq: 3,
      updatedAt: 123456,
      reason: "user_required",
      message: "wait"
    });
  });

  it("authorizes rewind targets from control context", () => {
    expect(() =>
      assertCommandAllowedByContext(
        "rewind",
        { rewindTo: { kind: "checkpoint", checkpointId: "checkpoint-a" }, reason: "retry" },
        {
          ...context,
          rewind: {
            allowedTargets: [{ kind: "checkpoint", checkpointId: "checkpoint-a" }]
          }
        }
      )
    ).not.toThrow();

    expect(() =>
      assertCommandAllowedByContext(
        "rewind",
        { rewindTo: { kind: "checkpoint", checkpointId: "checkpoint-b" }, reason: "retry" },
        context
      )
    ).toThrow("FLOW_REWIND_TARGET_INVALID");
  });

  it("derives next seq from existing state", () => {
    expect(getNextSeq({})).toBe(1);
    expect(getNextSeq({ businessControl: { seq: 41 } })).toBe(42);
    expect(() => getNextSeq({ businessControl: { seq: -1 } })).toThrow("FLOW_STATE_INVALID");
  });
});
