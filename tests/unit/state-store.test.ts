import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FlowMcpError } from "../../src/errors.js";
import { executeFlowCommand } from "../../src/flow-mcp.js";
import { NoopLogger } from "../../src/log.js";
import type { BusinessControl } from "../../src/types.js";
import { createReqDir, flowEnv } from "./helpers.js";

const logger = new NoopLogger();

describe("flow state store", () => {
  it("writes each business control primitive with stable state semantics", async () => {
    const cases = [
      {
        command: "finish",
        input: { result: "success", message: "done" },
        expected: { state: "succeeded", lastCommand: "finish", result: "success" }
      },
      {
        command: "finish",
        input: { result: "failure", reason: "business_rule_failed" },
        expected: { state: "failed", lastCommand: "finish", result: "failure" }
      },
      {
        command: "pause",
        input: { reason: "user_required", message: "wait for approval" },
        expected: { state: "waiting", lastCommand: "pause", reason: "user_required" }
      },
      {
        command: "resume",
        input: { message: "approval received" },
        expected: { state: "ready", lastCommand: "resume" }
      },
      {
        command: "rewind",
        input: { rewindTo: { kind: "last_stable" }, reason: "dependency_changed" },
        expected: { state: "rewind_requested", lastCommand: "rewind", reason: "dependency_changed" }
      },
      {
        command: "abort",
        input: { reason: "flow_cancelled" },
        expected: { state: "aborted", lastCommand: "abort", reason: "flow_cancelled" }
      }
    ] as const;

    for (const testCase of cases) {
      const reqDir = await createReqDir();
      const receipt = await executeFlowCommand(testCase.command, testCase.input, {
        env: flowEnv(reqDir),
        logger,
        operationId: `op-${testCase.command}`
      });
      const businessControl = await readBusinessControl(reqDir);

      expect(receipt.ok).toBe(true);
      expect(receipt.command).toBe(`flow.${testCase.command}`);
      expect(businessControl).toMatchObject({
        ...testCase.expected,
        runId: "run-123",
        stage: "design",
        actionIndex: 1,
        seq: 1
      });
      expect(typeof businessControl.updatedAt).toBe("number");
    }
  });

  it("increments seq and preserves unrelated top-level state fields", async () => {
    const reqDir = await createReqDir();
    const statePath = path.join(reqDir, ".runs", "state.json");
    await writeFile(statePath, `${JSON.stringify({ runtime: { status: "success" } })}\n`, "utf8");

    await executeFlowCommand("pause", { reason: "user_required" }, { env: flowEnv(reqDir), logger });
    await executeFlowCommand("resume", {}, { env: flowEnv(reqDir), logger });

    const state = JSON.parse(await readFile(statePath, "utf8")) as Record<string, unknown>;
    expect(state.runtime).toEqual({ status: "success" });
    expect(state.businessControl).toMatchObject({
      state: "ready",
      lastCommand: "resume",
      seq: 2
    });
  });

  it("allows checkpoint rewind only when authorized by control context", async () => {
    const reqDir = await createReqDir({
      rewind: {
        allowedTargets: [{ kind: "checkpoint", checkpointId: "stable-api-v1" }]
      }
    });

    await expect(
      executeFlowCommand(
        "rewind",
        { rewindTo: { kind: "checkpoint", checkpointId: "stable-api-v1" }, reason: "test_failed" },
        { env: flowEnv(reqDir), logger }
      )
    ).resolves.toMatchObject({ state: "rewind_requested" });

    await expect(
      executeFlowCommand(
        "rewind",
        { rewindTo: { kind: "checkpoint", checkpointId: "forged" }, reason: "test_failed" },
        { env: flowEnv(reqDir), logger }
      )
    ).rejects.toMatchObject({ code: "FLOW_REWIND_TARGET_INVALID" });
  });

  it("fails cleanly when FLOW_MCP_REQ_PATH is missing", async () => {
    await expect(
      executeFlowCommand("finish", { result: "success" }, { env: {}, logger })
    ).rejects.toMatchObject({ code: "FLOW_ENV_MISSING" });
  });

  it("rejects invalid control context", async () => {
    const reqDir = await createReqDir({ runId: "" });

    await expect(
      executeFlowCommand("finish", { result: "success" }, { env: flowEnv(reqDir), logger })
    ).rejects.toMatchObject({ code: "FLOW_CONTEXT_INVALID" });
  });

  it("does not overwrite malformed state.json", async () => {
    const reqDir = await createReqDir();
    const statePath = path.join(reqDir, ".runs", "state.json");
    await writeFile(statePath, "{not-json", "utf8");

    await expect(
      executeFlowCommand("finish", { result: "success" }, { env: flowEnv(reqDir), logger })
    ).rejects.toMatchObject({ code: "FLOW_STATE_INVALID" });

    await expect(readFile(statePath, "utf8")).resolves.toBe("{not-json");
  });

  it("times out when another writer holds the lock", async () => {
    const reqDir = await createReqDir();
    const lockPath = path.join(reqDir, ".runs", "state.json.lock");
    await writeFile(lockPath, "locked\n", "utf8");

    await expect(
      executeFlowCommand("pause", { reason: "user_required" }, {
        env: flowEnv(reqDir),
        logger,
        storeOptions: { lockTimeoutMs: 10, staleLockMs: 60_000 }
      })
    ).rejects.toMatchObject({ code: "FLOW_WRITE_LOCK_TIMEOUT" });
  });

  it("handles concurrent writes without dropping seq updates", async () => {
    const reqDir = await createReqDir();

    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        executeFlowCommand("pause", { reason: `reason_${index}` }, {
          env: flowEnv(reqDir),
          logger,
          operationId: `concurrent-${index}`
        })
      )
    );

    const businessControl = await readBusinessControl(reqDir);
    expect(businessControl.seq).toBe(12);
    expect(businessControl.state).toBe("waiting");
    expect(businessControl.reason).toMatch(/^reason_/);
  });
});

async function readBusinessControl(reqDir: string): Promise<BusinessControl> {
  const state = JSON.parse(await readFile(path.join(reqDir, ".runs", "state.json"), "utf8")) as {
    businessControl: BusinessControl;
  };
  return state.businessControl;
}
