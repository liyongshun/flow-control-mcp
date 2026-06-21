# flow-control-mcp Rename Design

## Goal

Rename the project identity from `flow-mcp` to `flow-control-mcp` everywhere the server is installed, configured, diagnosed, documented, tested, or identified at runtime.

The five business-control tools remain unchanged:

- `flow.finish`
- `flow.pause`
- `flow.resume`
- `flow.rewind`
- `flow.abort`

This lets `flow-control-mcp` run beside any unrelated MCP server named `flow-mcp` without binary, npm package, or MCP configuration-key conflicts.

## Scope

In scope:

- npm package name becomes `flow-control-mcp`.
- CLI binary becomes `flow-control-mcp`.
- Claude Code and compatible runtime config key becomes `flow-control-mcp`.
- MCP server name and receipt/state `server` field become `flow-control-mcp`.
- Doctor output, diagnostic messages, temporary probe filenames, README, docs, examples, tests, and package-lock metadata use the new name.
- Packaged artifacts naturally use the new npm package name.

Out of scope:

- No `flow-mcp` compatibility binary.
- No old MCP config key alias.
- No change to `FLOW_MCP_REQ_PATH`.
- No change to the five `flow.*` tool names, input schemas, output schemas, or business-control state transitions.
- No protocol migration for existing `.runs/state.json` beyond future receipts using the new server name.

## Architecture

Keep the existing architecture. This is a rename across stable identity constants and their consumers, not a structural refactor.

The implementation should prefer one source of truth for public identity:

- `SERVER_NAME = "flow-control-mcp"`
- `PORTABLE_COMMAND = "flow-control-mcp"`

Code that emits config, diagnostics, receipts, schemas, and user-facing help should reference these constants where practical. The `flow.*` tool namespace remains owned by domain schemas and MCP tool specs.

## Data Flow

Runtime startup remains the same:

1. Agent runtime starts `flow-control-mcp`.
2. Runtime injects `FLOW_MCP_REQ_PATH`.
3. Skill calls one of the existing `flow.*` tools.
4. Server validates context and writes `.runs/state.json.businessControl`.
5. Tool response returns `structuredContent` plus JSON text.

The only data change is the server identity value:

```json
{
  "server": "flow-control-mcp"
}
```

## Error Handling

Existing error behavior remains unchanged. Messages that name the command should use `flow-control-mcp`, especially Node version failures and doctor guidance, so users do not accidentally fix or invoke a different installed server named `flow-mcp`.

Doctor temporary files should also use the new prefix to avoid diagnostic collisions:

```text
.flow-control-mcp-doctor.<pid>.<time>.tmp
```

## Installation And Parallel Runtime

The recommended install path becomes:

```bash
npm install -g flow-control-mcp
flow-control-mcp config claude --json
flow-control-mcp doctor --req-path /absolute/request/path --json
```

Claude Code-compatible config should be portable:

```json
{
  "mcpServers": {
    "flow-control-mcp": {
      "command": "flow-control-mcp",
      "args": [],
      "env": {
        "FLOW_MCP_REQ_PATH": "${FLOW_MCP_REQ_PATH}"
      }
    }
  }
}
```

Because no `flow-mcp` binary or config key is emitted, users can keep another `flow-mcp` server installed and mounted separately.

## Testing

Required verification:

- `npm run typecheck`
- `npm run build`
- `npm test`
- `npm run test:integration`
- `node dist/index.mjs doctor --req-path <temp> --json`
- `node dist/index.mjs config claude --req-path <temp> --json`
- `npm pack --dry-run`

Focused assertions:

- `config claude` emits `mcpServers["flow-control-mcp"]`.
- `config claude` command is `flow-control-mcp`.
- MCP `listTools` still returns exactly the five `flow.*` tools.
- Receipt/state schema accepts `server: "flow-control-mcp"`.
- Product tests no longer expect `flow-mcp`.

## Acceptance Criteria

- Product code, README, operational docs, examples, tests, and package metadata no longer use `flow-mcp`; this design spec may mention the previous name to define the rename.
- Installing this package does not claim or emit a `flow-mcp` command.
- Existing Skill usage that calls `flow.finish`, `flow.pause`, `flow.resume`, `flow.rewind`, or `flow.abort` remains valid.
- A user can configure both `flow-control-mcp` and another server named `flow-mcp` in the same agent runtime under distinct MCP server keys.
