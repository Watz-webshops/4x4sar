import type { Instrumentation } from 'next';

/** Log every unhandled request error as a structured JSON line. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { log } = await import('./lib/log');
  log.error('request', err, { path: request.path, method: request.method, route: context.routePath, kind: context.routeType });
};
