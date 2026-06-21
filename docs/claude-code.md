# Claude Code 接入 flow-control-mcp

## 最短路径

安装后直接生成配置：

```bash
flow-control-mcp config claude --json
```

Windows PowerShell：

```powershell
flow-control-mcp config claude --json
```

该命令会自动填入：

- `command: "flow-control-mcp"`
- `args: []`
- `FLOW_MCP_REQ_PATH: "${FLOW_MCP_REQ_PATH}"`

`FLOW_MCP_REQ_PATH` 应由 Agent Runtime 按会话注入。不同会话可以注入不同 request path。

## 原则

Claude Code 或类似 Runtime 应通过可移植命令 `flow-control-mcp` 启动 server。

不要使用：

```bash
npx flow-control-mcp
node dist/index.mjs
```

原因：`npx` 可能临时拉取版本，`node dist/index.mjs` 依赖用户本机绝对路径。`flow-control-mcp` 由安装过程提供，配置可跨用户迁移。

## 确认安装

Linux/macOS：

```bash
flow-control-mcp --version
```

Windows PowerShell：

```powershell
flow-control-mcp --version
```

如果启动时报 `FLOW_NODE_VERSION_UNSUPPORTED`，说明当前 `flow-control-mcp` 命令实际使用的 Node 低于 20。请调整安装环境或 Runtime PATH。

## 本地构建

```bash
npm install
npm run build
```

确认入口存在：

```bash
npm run build
node dist/index.mjs --version
```

## CLI 注册示例

Linux/macOS：

```bash
claude mcp add flow-control-mcp \
  -e FLOW_MCP_REQ_PATH=/absolute/request/path \
  -- flow-control-mcp
```

Windows PowerShell：

```powershell
claude mcp add flow-control-mcp `
  -e FLOW_MCP_REQ_PATH=C:\absolute\request\path `
  -- flow-control-mcp
```

`--` 后面的内容才是 MCP Server 启动命令。

## 手写 JSON 配置示例

Linux/macOS：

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

Windows：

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

## 验证

```bash
claude mcp list
claude mcp get flow-control-mcp
```

在 Claude Code 会话内执行：

```text
/mcp
```

应该能看到 5 个工具：

- `flow.finish`
- `flow.pause`
- `flow.resume`
- `flow.rewind`
- `flow.abort`

## 诊断

先运行：

```bash
flow-control-mcp doctor --req-path /absolute/request/path --json
```

重点看：

- `node.execPath` 是否指向 Node >=20
- `paths.contextPath` 是否指向正确 `.runs/control-context.json`
- `control_context` 是否通过
- `state_lock` 是否通过

## 常见故障

`FLOW_NODE_VERSION_UNSUPPORTED`：
`flow-control-mcp` 命令实际使用了低版本 Node。请调整全局安装环境或 Runtime PATH。

`FLOW_ENV_MISSING`：
缺少 `FLOW_MCP_REQ_PATH`。检查 Claude Code MCP env 配置。

`FLOW_CONTEXT_NOT_FOUND`：
`FLOW_MCP_REQ_PATH` 指向了错误目录，或 Runtime 尚未写入 `.runs/control-context.json`。

`FLOW_REWIND_TARGET_INVALID`：
Agent 请求了未授权 checkpoint。把 checkpoint 加入 `control-context.json.rewind.allowedTargets`，或改用 `{ "kind": "last_stable" }`。
