import { readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertSupportedNodeVersion, isSupportedNodeVersion, MIN_NODE_MAJOR } from "./node-version.js";
import { ERROR_CODES, getNodeErrorCode, toFlowControlMcpError } from "./errors.js";
import { FLOW_MCP_REQ_PATH_ENV, resolveFlowPaths } from "./paths.js";
import { StateStore, withStateLock } from "./state-store.js";
import type { FlowPaths, JsonObject } from "./types.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export type DoctorSeverity = "error" | "warning" | "info";

export interface DoctorCheck {
  readonly name: string;
  readonly ok: boolean;
  readonly severity: DoctorSeverity;
  readonly code?: string | undefined;
  readonly message: string;
}

export interface DoctorReport {
  readonly ok: boolean;
  readonly server: typeof SERVER_NAME;
  readonly version: string;
  readonly node: {
    readonly version: string;
    readonly execPath: string;
    readonly minimumMajor: number;
    readonly supported: boolean;
  };
  readonly platform: {
    readonly platform: NodeJS.Platform;
    readonly arch: string;
  };
  readonly reqPath?: string;
  readonly paths?: FlowPaths;
  readonly checks: DoctorCheck[];
}

export interface DoctorOptions {
  readonly reqPath?: string | undefined;
}

export async function runDoctor(options: DoctorOptions = {}): Promise<DoctorReport> {
  const checks: DoctorCheck[] = [];
  const nodeSupported = isSupportedNodeVersion();
  addCheck(checks, {
    name: "node_version",
    ok: nodeSupported,
    severity: "error",
    code: nodeSupported ? undefined : ERROR_CODES.NODE_VERSION_UNSUPPORTED,
    message: nodeSupported
      ? `Node.js ${process.versions.node} satisfies >=${MIN_NODE_MAJOR}.`
      : `Node.js >=${MIN_NODE_MAJOR} is required; current version is ${process.versions.node}.`
  });

  let paths: FlowPaths | undefined;
  try {
    assertSupportedNodeVersion();
    paths = resolveFlowPaths(options.reqPath ?? process.env[FLOW_MCP_REQ_PATH_ENV]);
    addCheck(checks, {
      name: "req_path",
      ok: true,
      severity: "error",
      message: `${FLOW_MCP_REQ_PATH_ENV} resolves to ${paths.reqPath}.`
    });
  } catch (error) {
    const flowError = toFlowControlMcpError(error);
    addCheck(checks, {
      name: "req_path",
      ok: false,
      severity: "error",
      code: flowError.code,
      message: flowError.message
    });

    return buildReport(checks, paths);
  }

  await checkRunsDirectory(paths, checks);
  await checkContext(paths, checks);
  await checkState(paths, checks);
  await checkWritable(paths, checks);
  await checkLock(paths, checks);

  return buildReport(checks, paths);
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines = [
    `${report.server} ${report.version}`,
    `node=${report.node.version} execPath=${report.node.execPath}`,
    `platform=${report.platform.platform} arch=${report.platform.arch}`,
    `ok=${String(report.ok)}`
  ];

  for (const check of report.checks) {
    lines.push(`${check.ok ? "PASS" : "FAIL"} ${check.name}: ${check.message}`);
  }

  return `${lines.join("\n")}\n`;
}

async function checkRunsDirectory(paths: FlowPaths, checks: DoctorCheck[]): Promise<void> {
  try {
    const runsStat = await stat(paths.runsDir);
    addCheck(checks, {
      name: "runs_dir",
      ok: runsStat.isDirectory(),
      severity: "error",
      code: runsStat.isDirectory() ? undefined : "FLOW_RUNS_DIR_INVALID",
      message: runsStat.isDirectory() ? `.runs directory exists at ${paths.runsDir}.` : `${paths.runsDir} is not a directory.`
    });
  } catch (error) {
    addCheck(checks, {
      name: "runs_dir",
      ok: false,
      severity: "error",
      code: getNodeErrorCode(error) ?? "FLOW_RUNS_DIR_ERROR",
      message: `Cannot access .runs directory at ${paths.runsDir}.`
    });
  }
}

async function checkContext(paths: FlowPaths, checks: DoctorCheck[]): Promise<void> {
  try {
    const store = new StateStore(paths);
    const context = await store.loadContext();
    addCheck(checks, {
      name: "control_context",
      ok: true,
      severity: "error",
      message: `Context is valid for runId=${context.runId}, stage=${context.stage}, actionIndex=${context.actionIndex}.`
    });
  } catch (error) {
    const flowError = toFlowControlMcpError(error);
    addCheck(checks, {
      name: "control_context",
      ok: false,
      severity: "error",
      code: flowError.code,
      message: flowError.message
    });
  }
}

async function checkState(paths: FlowPaths, checks: DoctorCheck[]): Promise<void> {
  try {
    await readFile(paths.statePath, "utf8");
  } catch (error) {
    if (getNodeErrorCode(error) === "ENOENT") {
      addCheck(checks, {
        name: "state_file",
        ok: true,
        severity: "info",
        message: "state.json does not exist yet and will be created on first valid flow command."
      });
      return;
    }

    addCheck(checks, {
      name: "state_file",
      ok: false,
      severity: "error",
      code: getNodeErrorCode(error) ?? "FLOW_STATE_READ_FAILED",
      message: `Cannot read state file at ${paths.statePath}.`
    });
    return;
  }

  try {
    const store = new StateStore(paths);
    await store.readStateForDiagnostics();
    addCheck(checks, {
      name: "state_file",
      ok: true,
      severity: "error",
      message: `state.json is readable and valid at ${paths.statePath}.`
    });
  } catch (error) {
    const flowError = toFlowControlMcpError(error);
    addCheck(checks, {
      name: "state_file",
      ok: false,
      severity: "error",
      code: flowError.code,
      message: flowError.message
    });
  }
}

async function checkWritable(paths: FlowPaths, checks: DoctorCheck[]): Promise<void> {
  const probePath = path.join(paths.runsDir, `.flow-control-mcp-doctor.${process.pid}.${Date.now()}.tmp`);
  try {
    await writeFile(probePath, "ok\n", { encoding: "utf8", flag: "wx" });
    await unlink(probePath);
    addCheck(checks, {
      name: "runs_writable",
      ok: true,
      severity: "error",
      message: `.runs directory is writable.`
    });
  } catch (error) {
    await bestEffortUnlink(probePath);
    addCheck(checks, {
      name: "runs_writable",
      ok: false,
      severity: "error",
      code: getNodeErrorCode(error) ?? ERROR_CODES.WRITE_FAILED,
      message: `Cannot create and remove diagnostic probe file in ${paths.runsDir}.`
    });
  }
}

async function checkLock(paths: FlowPaths, checks: DoctorCheck[]): Promise<void> {
  try {
    await withStateLock(paths.lockPath, `doctor-${process.pid}-${Date.now()}`, 1_000, 30_000, async () => undefined);
    addCheck(checks, {
      name: "state_lock",
      ok: true,
      severity: "error",
      message: `State lock can be acquired and released at ${paths.lockPath}.`
    });
  } catch (error) {
    const flowError = toFlowControlMcpError(error);
    addCheck(checks, {
      name: "state_lock",
      ok: false,
      severity: "error",
      code: flowError.code,
      message: flowError.message
    });
  }
}

function buildReport(checks: DoctorCheck[], paths: FlowPaths | undefined): DoctorReport {
  const hasError = checks.some((check) => !check.ok && check.severity === "error");
  const base = {
    ok: !hasError,
    server: SERVER_NAME,
    version: SERVER_VERSION,
    node: {
      version: process.versions.node,
      execPath: process.execPath,
      minimumMajor: MIN_NODE_MAJOR,
      supported: isSupportedNodeVersion()
    },
    platform: {
      platform: process.platform,
      arch: process.arch
    },
    checks
  } satisfies Omit<DoctorReport, "reqPath" | "paths">;

  return {
    ...base,
    ...(paths === undefined ? {} : { reqPath: paths.reqPath, paths })
  };
}

function addCheck(checks: DoctorCheck[], check: DoctorCheck): void {
  checks.push(stripUndefined(check));
}

function stripUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entryValue]) => entryValue !== undefined)) as T;
}

async function bestEffortUnlink(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch {
    // Diagnostic cleanup only.
  }
}
