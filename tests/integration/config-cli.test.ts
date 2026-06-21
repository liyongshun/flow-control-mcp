import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const serverEntry = path.join(projectRoot, "dist", "index.mjs");

describe("config CLI", () => {
  it("prints portable Claude Code JSON config", async () => {
    const reqDir = await createReqDir();
    const result = spawnSync(process.execPath, [serverEntry, "config", "claude", "--req-path", reqDir, "--json"], {
      cwd: projectRoot,
      encoding: "utf8"
    });

    expect(result.status).toBe(0);
    const config = JSON.parse(result.stdout) as {
      mcpServers: {
        "flow-control-mcp": {
          command: string;
          args: string[];
          env: { FLOW_MCP_REQ_PATH: string };
        };
      };
    };

    expect(config.mcpServers["flow-control-mcp"].command).toBe("flow-control-mcp");
    expect(config.mcpServers["flow-control-mcp"].args).toEqual([]);
    expect(config.mcpServers["flow-control-mcp"].env.FLOW_MCP_REQ_PATH).toBe(reqDir);
  });

  it("prints portable placeholder when req-path is omitted", () => {
    const result = spawnSync(process.execPath, [serverEntry, "config", "claude", "--json"], {
      cwd: projectRoot,
      encoding: "utf8"
    });

    expect(result.status).toBe(0);
    const config = JSON.parse(result.stdout) as {
      mcpServers: {
        "flow-control-mcp": {
          command: string;
          args: string[];
          env: { FLOW_MCP_REQ_PATH: string };
        };
      };
    };

    expect(config.mcpServers["flow-control-mcp"].command).toBe("flow-control-mcp");
    expect(config.mcpServers["flow-control-mcp"].args).toEqual([]);
    expect(config.mcpServers["flow-control-mcp"].env.FLOW_MCP_REQ_PATH).toBe("${FLOW_MCP_REQ_PATH}");
  });
});

async function createReqDir(): Promise<string> {
  const reqDir = await mkdtemp(path.join(os.tmpdir(), "flow-control-mcp-config-"));
  const runsDir = path.join(reqDir, ".runs");
  await mkdir(runsDir);
  await writeFile(
    path.join(runsDir, "control-context.json"),
    `${JSON.stringify({ runId: "run-123", stage: "design", actionIndex: 1 })}\n`,
    "utf8"
  );
  return reqDir;
}
