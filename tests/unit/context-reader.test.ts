import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ControlContextReader } from "../../src/adapters/fs/control-context-reader.js";
import { createReqDir } from "./helpers.js";

describe("control context reader", () => {
  it("rereads context when the file changes", async () => {
    const reqDir = await createReqDir();
    const contextPath = path.join(reqDir, ".runs", "control-context.json");
    const reader = new ControlContextReader(contextPath);

    expect(await reader.read()).toMatchObject({ runId: "run-123" });

    const updated = JSON.parse(await readFile(contextPath, "utf8")) as Record<string, unknown>;
    updated.runId = "run-456";
    await writeFile(contextPath, `${JSON.stringify(updated)}\n`, "utf8");

    expect(await reader.read()).toMatchObject({ runId: "run-456" });
  });
});
