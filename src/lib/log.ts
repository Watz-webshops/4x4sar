/** Structured JSON logging: one line per entry so hosting log tools can filter on level/scope. */
type Level = 'info' | 'warn' | 'error';

function write(level: Level, scope: string, msg: string, extra?: Record<string, unknown>) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, scope, msg, ...extra });
  (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line);
}

export const log = {
  info: (scope: string, msg: string, extra?: Record<string, unknown>) => write('info', scope, msg, extra),
  warn: (scope: string, msg: string, extra?: Record<string, unknown>) => write('warn', scope, msg, extra),
  error: (scope: string, err: unknown, extra?: Record<string, unknown>) =>
    write('error', scope, err instanceof Error ? err.message : String(err), { stack: err instanceof Error ? err.stack?.split('\n').slice(0, 4).join(' | ') : undefined, ...extra }),
};
