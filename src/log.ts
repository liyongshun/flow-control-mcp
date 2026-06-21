import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export type LogLevel = "info" | "warn" | "error";

export interface FlowLogger {
  event(level: LogLevel, event: string, fields?: Record<string, unknown>): void;
}

export class StderrJsonLogger implements FlowLogger {
  event(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
    const payload = omitUndefined({
      ts: new Date().toISOString(),
      level,
      event,
      server: SERVER_NAME,
      version: SERVER_VERSION,
      ...fields
    });

    process.stderr.write(`${JSON.stringify(payload)}\n`);
  }
}

export class NoopLogger implements FlowLogger {
  event(): void {
    // Intentionally empty for tests.
  }
}

function omitUndefined(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, entryValue]) => entryValue !== undefined));
}
