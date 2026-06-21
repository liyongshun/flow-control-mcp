# Skill 使用 flow-control-mcp 业务控制原语

`flow-control-mcp` 的 5 个工具用于 `Skill.md` 中显式交还业务控制权。

Skill 不应让 Runtime 从最终文本里猜业务结果；需要在关键分支调用对应的 `flow.*` 工具。

## 何时调用

| 场景 | 工具 | 语义 |
| --- | --- | --- |
| 业务目标达成 | `flow.finish` | 写入 `succeeded` |
| Runtime 正常结束但业务失败 | `flow.finish` | 写入 `failed` |
| 等用户、外部系统、依赖条件 | `flow.pause` | 写入 `waiting` |
| 等待条件已解除 | `flow.resume` | 写入 `ready` |
| 需要回退到稳定点再执行 | `flow.rewind` | 写入 `rewind_requested` |
| 当前流程应终止 | `flow.abort` | 写入 `aborted` |

## 推荐规则

- 业务完成时必须调用 `flow.finish`，不要只在最终回答里说“完成”。
- 业务失败用 `flow.finish({ result: "failure" })`，不要用 `flow.abort`。
- `flow.abort` 只表示流程终止或废弃，不表示业务失败。
- `flow.pause` 是可恢复等待态，不应被当成失败。
- `flow.resume` 只表示解除等待，不表示业务成功。
- 不要向工具传 `runId`、`stage`、`actionIndex`、`statePath`；这些只能由 Runtime 通过 `.runs/control-context.json` 提供。

## 示例调用

业务成功：

```json
{
  "result": "success",
  "reason": "objective_completed",
  "message": "需求已实现并通过验证。"
}
```

业务失败：

```json
{
  "result": "failure",
  "reason": "acceptance_failed",
  "message": "验收命令失败，业务目标未达成。"
}
```

等待用户：

```json
{
  "reason": "user_required",
  "message": "需要用户确认 API 兼容策略。"
}
```

回退到最近稳定点：

```json
{
  "rewindTo": {
    "kind": "last_stable"
  },
  "reason": "implementation_invalid",
  "message": "当前实现偏离业务目标，需要回退后重做。"
}
```

终止流程：

```json
{
  "reason": "flow_cancelled",
  "message": "用户取消本次业务流程。"
}
```

完整 Skill 模板见 [../examples/Skill.md](../examples/Skill.md)。
