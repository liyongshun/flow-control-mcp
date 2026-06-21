# Example Skill: Business Control With flow-control-mcp

Use this skill when a workflow action must return an explicit business-control signal through `flow-control-mcp`.

## Rules

- Call exactly one final business-control primitive for the current business action.
- Use `flow.finish` with `result: "success"` only when the business objective is achieved.
- Use `flow.finish` with `result: "failure"` when execution completed but the business objective failed.
- Use `flow.pause` when progress requires user input, an external system, or an unavailable dependency.
- Use `flow.resume` only to mark a previously waiting action as ready to continue.
- Use `flow.rewind` when the correct next step is to return to a stable point and re-execute.
- Use `flow.abort` only when the business flow should be terminated or discarded.
- Never pass scheduler fields such as `runId`, `stage`, `actionIndex`, or `statePath`.

## Success

When the action succeeds, call:

```json
{
  "tool": "flow.finish",
  "arguments": {
    "result": "success",
    "reason": "objective_completed",
    "message": "Business objective completed and verified."
  }
}
```

## Business Failure

When the runtime completed but the business objective failed, call:

```json
{
  "tool": "flow.finish",
  "arguments": {
    "result": "failure",
    "reason": "acceptance_failed",
    "message": "Acceptance checks failed; the business objective was not met."
  }
}
```

## Waiting

When the action must wait for the user or an external dependency, call:

```json
{
  "tool": "flow.pause",
  "arguments": {
    "reason": "user_required",
    "message": "Waiting for user confirmation before continuing."
  }
}
```

## Resume

When the waiting condition has been cleared, call:

```json
{
  "tool": "flow.resume",
  "arguments": {
    "message": "The waiting condition has been cleared."
  }
}
```

## Rewind

When the action should be retried from the last stable point, call:

```json
{
  "tool": "flow.rewind",
  "arguments": {
    "rewindTo": {
      "kind": "last_stable"
    },
    "reason": "implementation_invalid",
    "message": "The current path is invalid; rewind and re-execute from the last stable point."
  }
}
```

For an authorized checkpoint, use only a checkpoint allowed by `.runs/control-context.json`:

```json
{
  "tool": "flow.rewind",
  "arguments": {
    "rewindTo": {
      "kind": "checkpoint",
      "checkpointId": "stable-api-v1"
    },
    "reason": "checkpoint_retry"
  }
}
```

## Abort

When the flow should be terminated, call:

```json
{
  "tool": "flow.abort",
  "arguments": {
    "reason": "flow_cancelled",
    "message": "The user cancelled this business flow."
  }
}
```
