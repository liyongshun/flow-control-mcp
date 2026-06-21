#!/usr/bin/env node
import { assertSupportedNodeVersion } from "./node-version.js";
import { buildClaudeConfig, formatClaudeConfig } from "./adapters/cli/claude-config.js";
import { formatDoctorReport, runDoctor } from "./doctor.js";
import { startStdioServer } from "./server.js";
import { SERVER_VERSION } from "./version.js";
import { toFlowControlMcpError } from "./errors.js";

async function main(argv = process.argv.slice(2)): Promise<void> {
  assertSupportedNodeVersion();

  const [command] = argv;
  if (command === "--version" || command === "-v") {
    process.stdout.write(`${SERVER_VERSION}\n`);
    return;
  }

  if (command === "--help" || command === "-h") {
    process.stdout.write(helpText());
    return;
  }

  if (command === "doctor") {
    const report = await runDoctor({ reqPath: getArgValue(argv, "--req-path") });
    if (argv.includes("--json")) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(formatDoctorReport(report));
    }
    process.exitCode = report.ok ? 0 : 1;
    return;
  }

  if (command === "config" && argv[1] === "claude") {
    const config = buildClaudeConfig(getArgValue(argv, "--req-path"));
    if (argv.includes("--json")) {
      process.stdout.write(`${JSON.stringify(config, null, 2)}\n`);
    } else {
      process.stdout.write(formatClaudeConfig(config));
    }
    return;
  }

  await startStdioServer();
}

function getArgValue(argv: readonly string[], name: string): string | undefined {
  const inline = argv.find((arg) => arg.startsWith(`${name}=`));
  if (inline !== undefined) {
    return inline.slice(name.length + 1);
  }

  const index = argv.indexOf(name);
  if (index === -1) {
    return undefined;
  }

  return argv[index + 1];
}

function helpText(): string {
  return `flow-control-mcp ${SERVER_VERSION}

Usage:
  flow-control-mcp                 Start the stdio MCP server
  flow-control-mcp --version       Print version
  flow-control-mcp doctor [--req-path <path>] [--json]
  flow-control-mcp config claude [--req-path <path>] [--json]

Environment:
  FLOW_MCP_REQ_PATH        Workflow request directory containing .runs/control-context.json
`;
}

main().catch((error) => {
  const flowError = toFlowControlMcpError(error);
  process.stderr.write(
    `${JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      event: "server_failed",
      errorCode: flowError.code,
      error: flowError.message
    })}\n`
  );
  process.exitCode = 1;
});
