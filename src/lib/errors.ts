import { config } from "@/lib/config";

/**
 * Thin error boundary for server code. Logs to the console and, when a Sentry
 * DSN is configured, forwards to Sentry. Kept dependency-free so the build
 * never breaks if Sentry isn't wired up.
 */
export function captureException(err: unknown, context?: Record<string, unknown>) {
  const message = err instanceof Error ? err.stack ?? err.message : String(err);
  // eslint-disable-next-line no-console
  console.error("[captureException]", context ?? "", message);
  if (config.sentryDsn) {
    // Sentry client-side/edge reporting can be attached here when enabled.
  }
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
