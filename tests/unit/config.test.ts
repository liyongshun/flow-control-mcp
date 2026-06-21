import { describe, expect, it } from "vitest";
import { buildClaudeConfig, formatClaudeConfig } from "../../src/adapters/cli/claude-config.js";

describe("claude config", () => {
  it("uses a portable flow-control-mcp command and placeholder req path by default", () => {
    const config = buildClaudeConfig();

    expect(config.mcpServers["flow-control-mcp"].command).toBe("flow-control-mcp");
    expect(config.mcpServers["flow-control-mcp"].args).toEqual([]);
    expect(config.mcpServers["flow-control-mcp"].env.FLOW_MCP_REQ_PATH).toBe("${FLOW_MCP_REQ_PATH}");
  });

  it("uses req-path when explicitly provided", () => {
    const config = buildClaudeConfig("/tmp/request");

    expect(config.mcpServers["flow-control-mcp"].command).toBe("flow-control-mcp");
    expect(config.mcpServers["flow-control-mcp"].args).toEqual([]);
    expect(config.mcpServers["flow-control-mcp"].env.FLOW_MCP_REQ_PATH).toBe("/tmp/request");
  });

  it("formats portable text output", () => {
    const config = buildClaudeConfig("/tmp/request");
    const text = formatClaudeConfig(config);

    expect(text).toContain("command: flow-control-mcp");
    expect(text).toContain("/tmp/request");
  });
});
