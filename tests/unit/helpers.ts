import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export async function createReqDir(context: Record<string, unknown> = {}): Promise<string> {
  const reqDir = await mkdtemp(path.join(os.tmpdir(), "flow-control-mcp-test-"));
  const runsDir = path.join(reqDir, ".runs");
  await mkdir(runsDir);
  await writeFile(
    path.join(runsDir, "control-context.json"),
    `${JSON.stringify({
      runId: "run-123",
      stage: "design",
      actionIndex: 1,
      ...context
    })}\n`,
    "utf8"
  );
  return reqDir;
}

export function flowEnv(reqDir: string): NodeJS.ProcessEnv {
  return { FLOW_MCP_REQ_PATH: reqDir };
}
