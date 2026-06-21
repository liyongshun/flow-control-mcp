import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runDoctor } from "../../src/doctor.js";
import { createReqDir } from "./helpers.js";

describe("doctor", () => {
  it("passes on a valid request directory without creating state.json", async () => {
    const reqDir = await createReqDir();
    const report = await runDoctor({ reqPath: reqDir });

    expect(report.ok).toBe(true);
    expect(report.paths?.statePath).toBe(path.join(reqDir, ".runs", "state.json"));
    await expect(access(path.join(reqDir, ".runs", "state.json"))).rejects.toBeTruthy();
  });

  it("reports malformed state.json", async () => {
    const reqDir = await createReqDir();
    const statePath = path.join(reqDir, ".runs", "state.json");
    await writeFile(statePath, "{bad", "utf8");

    const report = await runDoctor({ reqPath: reqDir });

    expect(report.ok).toBe(false);
    expect(report.checks.some((check) => check.code === "FLOW_STATE_INVALID")).toBe(true);
    await expect(readFile(statePath, "utf8")).resolves.toBe("{bad");
  });
});
