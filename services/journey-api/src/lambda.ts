import { FogModeRuntime, logJson } from '@fog-mode/shared';
import { FogModeApp } from './app';

interface HttpApiV2Event {
  rawPath?: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext?: {
    http?: { method?: string; path?: string };
    authorizer?: { jwt?: { claims?: Record<string, string> } };
  };
}

let cachedApp: FogModeApp | undefined;

export function buildJourneyApiLambda(appOverride?: FogModeApp) {
  const getApp = () => {
    if (appOverride) return appOverride;
    if (!cachedApp) {
      const runtime = FogModeRuntime.fromEnv(process.env);
      const shouldSeed = runtime.adapters.mode === 'LOCAL_DEMO';
      cachedApp = new FogModeApp(shouldSeed, runtime);
    }
    return cachedApp;
  };

  return async (event: HttpApiV2Event) => {
    const app = getApp();
    const method = event.requestContext?.http?.method ?? 'GET';
    const path = event.rawPath ?? event.requestContext?.http?.path ?? '/';
    const query: Record<string, string> = {};
    if (event.rawQueryString) {
      const params = new URLSearchParams(event.rawQueryString);
      params.forEach((v, k) => {
        query[k] = v;
      });
    }

    const headers: Record<string, string | undefined> = { ...(event.headers ?? {}) };
    // Map verified Cognito JWT claims into normalized request identity
    const claims = event.requestContext?.authorizer?.jwt?.claims;
    if (claims?.sub && !headers['x-demo-user']) {
      headers['x-demo-user'] = claims.sub;
    }

    let parsedBody: unknown = undefined;
    if (event.body) {
      const decoded = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
      try {
        parsedBody = JSON.parse(decoded);
      } catch {
        parsedBody = undefined;
      }
    }

    const res = await app.handle({ method, path, query, headers, body: parsedBody });
    const contentType = res.contentType ?? 'application/json; charset=utf-8';
    logJson('INFO', 'lambda.journey-api', 'Handled HTTP API request', { method, path, status: res.status });
    return {
      statusCode: res.status,
      headers: { 'Content-Type': contentType },
      body: res.status === 204 ? '' : contentType.startsWith('application/json') ? JSON.stringify(res.body) : String(res.body),
    };
  };
}

export const handler = buildJourneyApiLambda();
