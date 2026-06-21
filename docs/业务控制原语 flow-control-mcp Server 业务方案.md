
## 1. 背景问题

在 Agent 执行 workflow action 时，不能只依赖 Agent 最终文本判断业务结果。

原因是：
* Agent Runtime 成功，只能说明“进程或任务执行完了”；
* 业务是否成功、是否失败、是否需要暂停、是否需要回退，必须有结构化、可验证的控制信号；
* 如果继续解析 Agent 文本，会导致状态判断不稳定、不可审计、不可自动调度。

因此，需要在 Agent Runtime 侧引入 `flow-control-mcp` MCP Server，让业务 Agent/Skill 通过标准工具显式交还业务控制权。

---

## 2. 方案定位

`flow-control-mcp` 是 Agent Runtime 侧挂载的业务控制 MCP Server。

它的核心职责是：
> 将 Agent/Skill 的业务控制动作，转换为 `.runs/state.json` 中可验证、可审计、可调度消费的结构化状态事实。

`flow-control-mcp` 负责 Runtime 内部的业务控制信号落盘。

---
## 3. 核心目标

`flow-control-mcp` 解决三个问题：

1. **明确业务结论**
   区分 Runtime 执行成功和业务执行成功。

2. **显式交还控制权**
   Agent 需要暂停、恢复、回退、终止时，通过工具调用表达，而不是靠文本说明。

3. **形成可验证事实**
   所有业务控制结果统一写入 `.runs/state.json.businessControl`，供后续调度层消费。

---

## 4. 适用范围

当前只面向三类 Agent Runtime：
* Local Agent（通过ACP集成Claude Agent SDK)
* Cloud Agent
* CoSight Agent（自研Agent，类似Claude code）

暂不覆盖 OpenCode、Codex 等其他 Runtime。

---

## 5. 核心原语

`flow-control-mcp` 只提供 5 个业务控制工具：

| 工具            | 含义                      |
| ------------- | ----------------------- |
| `flow.finish` | 结束当前业务执行，并给出成功或失败结论     |
| `flow.pause`  | 暂停当前业务执行，等待用户、外部系统或依赖条件 |
| `flow.resume` | 解除等待态，允许继续调度            |
| `flow.rewind` | 回退到稳定点后重新执行             |
| `flow.abort`  | 终止当前业务流程                |
工具名保持 `flow.*`，MCP Server 名称固定为 `flow-control-mcp`。

抽象层次边界：
finish 是业务结论原语，只回答“这次业务执行是否达成目标”。
pause/resume 是协作控制原语，只回答“是否把控制权交还给 Workbench 并等待外部条件”。
rewind 是时间轴控制原语，只回答“从哪个稳定点回退并重新执行”。
abort 是生命周期控制原语，只回答“是否终止该业务流程”。

---
## 6. 最小业务链路

标准链路如下：
1. Runtime 启动 Agent/Skill。
2. Runtime 挂载 `flow-control-mcp` MCP Server。
3. Runtime 向 MCP 子进程注入 `FLOW_MCP_REQ_PATH`。
4. Agent/Skill 在执行过程中调用 `flow.finish / pause / resume / rewind / abort`。
5. `flow-control-mcp` 读取 `.runs/control-context.json`。
6. `flow-control-mcp` 校验本次 action 的控制上下文。
7. `flow-control-mcp` 原子写入 `.runs/state.json.businessControl`。
8. `flow-control-mcp` 返回结构化 tool 回执。

注：`.runs/state.json`在`FLOW_MCP_REQ_PATH`指定的路径下，businessControl是`.runs/state.json`中的字段
核心链路可以概括为：

```text
Agent/Skill 调用 flow.* 
→ flow-control-mcp 校验 control-context 
→ 写入 state.json.businessControl 
→ 返回结构化回执
```

---

## 7. 控制上下文

Agent 不允许自行传入 `runId`、`stage`、`actionIndex`、`statePath` 等调度位置参数。
这些信息只能来自 `.runs/control-context.json`。

`flow-control-mcp` 通过环境变量定位上下文：
```text
FLOW_MCP_REQ_PATH/.runs/control-context.json
```
这样可以避免 Agent 伪造调度位置，也可以保证业务控制状态与当前 workflow action 严格绑定。

---

## 8. 状态写入规范

`flow-control-mcp` 只写入 `.runs/state.json` 中的业务控制字段：

```json
{
  "businessControl": {
    "state": "waiting",
    "lastCommand": "pause",
    "reason": "user_required",
    "stage": "design",
    "actionIndex": 1,
    "runId": "run-123",
    "seq": 12,
    "updatedAt": 1780245600000,
    "message": "等待用户确认 API 兼容性策略。"
  }
}
```

`.runs/state.json.businessControl` 是业务控制状态的唯一事实源。

---

## 9. Runtime 接入要求

### Local Agent
Local Agent 需要在 Claude Agent SDK / ACP 实际读取的 MCP 配置中启用 `flow-control-mcp`，并确保 MCP 子进程拿到 `FLOW_MCP_REQ_PATH`。
### CoSight Agent

CoSight Agent 与 Local 类似，需要在 CoSight 实际使用的 MCP 配置中启用 `flow-control-mcp`，并通过 Runtime env 注入 `FLOW_MCP_REQ_PATH`。
### Cloud Agent
Cloud Agent 需要将 `runtimeContext.flowMcpReqPath` 映射为 MCP 子进程环境变量 `FLOW_MCP_REQ_PATH`，并确保 Cloud Runtime 能访问对应 `.runs` 目录。

---

## 10. 状态语义

需要明确区分三类状态：

| 状态层次                | 回答的问题              |
| ------------------- | ------------------ |
| Runtime 状态          | Agent 进程是否执行完成     |
| Business Control 状态 | 业务是否成功、失败、等待、回退或终止 |
| Workflow 调度状态       | 后续状态机应该如何流转        |

典型关系：

| Runtime 结果 | flow-control-mcp 状态       | 含义                      |
| ---------- | ----------------- | ----------------------- |
| success    | `finish success`  | 业务成功                    |
| success    | `finish failure`  | Runtime 成功，但业务失败        |
| success    | `pause`           | Runtime 成功，但业务等待        |
| success    | 无 businessControl | 缺少业务控制信号                |
| failed     | `finish success`  | Runtime 异常优先，不能直接视为业务成功 |
| cancelled  | `abort`           | 流程取消或废弃                 |

---

## 11. 默认策略
* 默认兼容旧 Agent/Skill，不强制调用 `flow-control-mcp`。
* 只有Skill中显示调用业务控制元语，才必须调用对应的`flow.*` 工具。
* 开启强业务控制后，如果 Runtime 成功但没有合法 businessControl，应视为缺少业务信号，而不是自动成功。
* `finish failure` 与 `abort` 必须区分：前者是业务失败，后者是流程终止。
* `pause` 是可恢复状态，不应被视为失败。
* `resume` 只表示解除等待，不表示业务成功。

---
## 12. 验收标准

`flow-control-mcp` Runtime 侧方案是否成立，重点看以下结果：
1. Agent 能稳定发现并调用 5 个 `flow.*` 工具。
2. MCP 子进程能通过 `FLOW_MCP_REQ_PATH` 定位 `.runs/control-context.json`。
3. 每次合法工具调用都能原子写入 `.runs/state.json.businessControl`。
4. Runtime success 不再被直接等同为业务 success。
5. 缺少 `flow-control-mcp` 或缺少合法回执时，强业务控制 action 不能被误判为成功。

---

## 13. 一句话结论

`flow-control-mcp` 的本质不是给 Agent 增加几个工具，而是在 Agent Runtime 侧建立一条确定性的业务控制回执通道：让 Agent 的完成、失败、暂停、恢复、回退和终止，都变成 `.runs/state.json` 中可验证、可审计、可调度消费的状态事实。
