import type { IncomingMessage, ServerResponse } from 'node:http';
import { FogModeRuntime } from '../services/shared/src/index';
import { FogModeApp } from '../services/journey-api/src/app';

/**
 * Vercel Serverless Function Handler for /api/* routes.
 *
 * IMPORTANT:
 * - On Vercel without external AWS environment configuration, Fog Mode runs in
 *   explicit LOCAL_DEMO mode (deterministic simulation & ephemeral serverless memory).
 * - Never run Docker/LocalStack or CDK deploys inside Vercel.
 * - Persistent production storage requires deploying FogModeWinterHacksStack to AWS
 *   and configuring RUNTIME_MODE=AWS_PRODUCTION with external AWS endpoints.
 */
let cachedApp: FogModeApp | undefined;

function getApp(): FogModeApp {
  if (!cachedApp) {
    const runtime = FogModeRuntime.fromEnv({
      ...process.env,
      RUNTIME_MODE: process.env.RUNTIME_MODE ?? 'LOCAL_DEMO',
    });
    cachedApp = new FogModeApp(runtime.adapters.mode === 'LOCAL_DEMO', runtime);
  }
  return cachedApp;
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  if ((req as any).body !== undefined) return (req as any).body;
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(undefined);
      }
    });
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const allowedOrigin = process.env.CORS_ALLOWED_ORIGIN ?? '';
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Demo-User');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const rawUrl = req.url ?? '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const apiPath = parsed.pathname.replace(/^\/api/, '') || '/';
  const query: Record<string, string> = {};
  parsed.searchParams.forEach((v, k) => {
    query[k] = v;
  });

  const body = await readBody(req);
  const app = getApp();
  const response = await app.handle({
    method: req.method ?? 'GET',
    path: apiPath,
    query,
    headers: req.headers as Record<string, string | undefined>,
    body,
  });

  res.setHeader('X-Fog-Mode-Execution', app.runtime.adapters.mode);
  if (response.status === 204) {
    res.writeHead(204);
    res.end();
    return;
  }

  const contentType = response.contentType ?? 'application/json; charset=utf-8';
  res.writeHead(response.status, { 'Content-Type': contentType });
  res.end(contentType.startsWith('application/json') ? JSON.stringify(response.body) : String(response.body));
}
