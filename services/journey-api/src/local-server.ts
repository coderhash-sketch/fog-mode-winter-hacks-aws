import http from 'node:http';
import { URL } from 'node:url';
import { createProblemDetails } from '@fog-mode/api-types';
import { FogModeRuntime, logJson } from '@fog-mode/shared';
import { FogModeApp } from './app';

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';

// Explicit runtime selection via RUNTIME_MODE (LOCAL_DEMO default; AWS_PRODUCTION fails fast if misconfigured)
const runtime = FogModeRuntime.fromEnv({
  ...process.env,
  RUNTIME_MODE: process.env.RUNTIME_MODE ?? 'LOCAL_DEMO',
});
const app = new FogModeApp(runtime.adapters.mode === 'LOCAL_DEMO', runtime);

// Configurable CORS allow-list (comma-separated origins, e.g. "https://your-app.vercel.app,http://localhost:5173")
function parseAllowedOrigins(): string[] {
  const raw = process.env.CORS_ALLOWED_ORIGINS ?? process.env.CORS_ALLOWED_ORIGIN ?? '';
  const list = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (list.length > 0) return list;
  // In LOCAL_DEMO without explicit override, allow local Vite dev server by default
  return runtime.adapters.mode === 'LOCAL_DEMO' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [];
}

const allowedOrigins = parseAllowedOrigins();

function applyCors(req: http.IncomingMessage, res: http.ServerResponse): void {
  const origin = req.headers.origin?.replace(/\/+$/, '');
  if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin && allowedOrigins.length === 1 && allowedOrigins[0] === '*') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Demo-User');
  res.setHeader('X-Fog-Mode-Execution', runtime.adapters.mode);
}

function readBody(req: http.IncomingMessage): Promise<unknown> {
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
    req.on('error', () => resolve(undefined));
  });
}

const server = http.createServer(async (req, res) => {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? `${HOST}:${PORT}`}`);
    // Accept both /health and /api/health transparently so VITE_API_BASE_URL works with or without /api suffix
    const normalizedPath = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';

    const query: Record<string, string> = {};
    url.searchParams.forEach((v, k) => {
      query[k] = v;
    });

    const body = await readBody(req);
    const response = await app.handle({
      method: req.method ?? 'GET',
      path: normalizedPath,
      query,
      headers: req.headers as Record<string, string | undefined>,
      body,
    });

    if (response.status === 204) {
      res.writeHead(204);
      res.end();
      return;
    }

    const contentType = response.contentType ?? 'application/json; charset=utf-8';
    res.writeHead(response.status, { 'Content-Type': contentType });
    res.end(contentType.startsWith('application/json') ? JSON.stringify(response.body) : String(response.body));
  } catch (err) {
    logJson('ERROR', 'journey-api.server', 'Unhandled request error', {
      method: req.method,
      url: req.url,
      error: err instanceof Error ? err.message : String(err),
    });
    const problem = createProblemDetails(
      500,
      'Internal Server Error',
      'An unexpected error occurred while processing the request.'
    );
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/problem+json; charset=utf-8' });
      res.end(JSON.stringify(problem));
    } else {
      res.end();
    }
  }
});

server.listen(PORT, HOST, () => {
  logJson('INFO', 'journey-api.server', 'Fog Mode API server started', {
    host: HOST,
    port: PORT,
    executionMode: runtime.adapters.mode,
    dataMode: app.runtime.mode,
    corsAllowedOrigins: allowedOrigins,
  });
});

// Graceful shutdown for Render / Docker / systemd
function shutdown(signal: string) {
  logJson('INFO', 'journey-api.server', 'Shutdown signal received', { signal });
  server.close(() => {
    logJson('INFO', 'journey-api.server', 'HTTP server closed cleanly', { signal });
    process.exit(0);
  });
  setTimeout(() => {
    logJson('WARN', 'journey-api.server', 'Forcing shutdown after timeout', { signal });
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
