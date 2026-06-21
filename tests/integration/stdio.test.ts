import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";
import { createReqDir } from "../unit/helpers.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const serverEntry = path.join(projectRoot, "dist", "index.mjs");

describe("stdio MCP server", () => {
  it("lists five flow tools and writes state through a real stdio client", async () => {
    const reqDir = await createReqDir();
    const client = new Client({ name: "flow-control-mcp-test-client", version: "0.1.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [serverEntry],
      env: stringifyEnv({ ...process.env, FLOW_MCP_REQ_PATH: reqDir }),
      stderr: "pipe"
    });

    await client.connect(transport);
    try {
      const tools = await client.listTools();
      const sortedTools = [...tools.tools].sort((left, right) => left.name.localeCompare(right.name));
      expect(sortedTools.map((tool) => tool.name)).toEqual([
        "flow.abort",
        "flow.finish",
        "flow.pause",
        "flow.resume",
        "flow.rewind"
      ]);
      for (const tool of sortedTools) {
        expect(tool.inputSchema.type).toBe("object");
        expect(tool.outputSchema?.type).toBe("object");
        expect(tool.annotations).toMatchObject({
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false
        });
      }

      const result = await client.callTool({
        name: "flow.pause",
        arguments: {
          reason: "user_required",
          message: "Need approval"
        }
      });

      const structuredContent =
        "structuredContent" in result ? (result.structuredContent as Record<string, unknown> | undefined) : undefined;
      expect("isError" in result ? result.isError : false).not.toBe(true);
      expect(structuredContent?.state).toBe("waiting");

      const state = JSON.parse(await readFile(path.join(reqDir, ".runs", "state.json"), "utf8")) as {
        businessControl: Record<string, unknown>;
      };
      expect(state.businessControl).toMatchObject({
        state: "waiting",
        lastCommand: "pause",
        runId: "run-123",
        stage: "design",
        actionIndex: 1,
        reason: "user_required"
      });
    } finally {
      await client.close();
    }
  });

  it("returns a tool error for forged scheduler fields", async () => {
    const reqDir = await createReqDir();
    const client = new Client({ name: "flow-control-mcp-test-client", version: "0.1.0" });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [serverEntry],
      env: stringifyEnv({ ...process.env, FLOW_MCP_REQ_PATH: reqDir }),
      stderr: "pipe"
    });

    await client.connect(transport);
    try {
      const result = await client.callTool({
        name: "flow.finish",
        arguments: {
          result: "success",
          runId: "fake-run"
        }
      });

      expect("isError" in result ? result.isError : false).toBe(true);
      expect(JSON.stringify(result)).toContain("Unrecognized key");
    } finally {
      await client.close();
    }
  });
});

function stringifyEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)
  );
}
