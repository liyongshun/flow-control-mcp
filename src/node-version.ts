import { ERROR_CODES, FlowControlMcpError } from "./errors.js";

export const MIN_NODE_MAJOR = 20;

export function getNodeMajor(version = process.versions.node): number | undefined {
  const [majorText] = version.split(".");
  if (majorText === undefined || majorText.length === 0) {
    return undefined;
  }

  const major = Number.parseInt(majorText, 10);
  return Number.isFinite(major) ? major : undefined;
}

export function isSupportedNodeVersion(version = process.versions.node): boolean {
  const major = getNodeMajor(version);
  return major !== undefined && major >= MIN_NODE_MAJOR;
}

export function assertSupportedNodeVersion(version = process.versions.node): void {
  if (!isSupportedNodeVersion(version)) {
    throw new FlowControlMcpError(
      ERROR_CODES.NODE_VERSION_UNSUPPORTED,
      `Node.js >=${MIN_NODE_MAJOR} is required; current version is ${version}. Ensure the flow-control-mcp command resolves to Node >=${MIN_NODE_MAJOR} in the runtime PATH.`
    );
  }
}
