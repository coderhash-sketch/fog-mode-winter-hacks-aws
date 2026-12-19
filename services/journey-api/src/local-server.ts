import http from 'node:http';
import { URL } from 'node:url';
import { FogModeApp } from './app';

const PORT = Number(process.env.PORT ?? 4000);
const app = new FogModeApp(true);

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
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Demo-User');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const query: Record<string, string> = {};
  url.searchParams.forEach((v, k) => {
    query[k] = v;
  });

  const body = await readBody(req);
  const response = await app.handle({
    method: req.method ?? 'GET',
    path: url.pathname,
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
  if (contentType.startsWith('application/json')) {
    res.end(JSON.stringify(response.body));
  } else {
    res.end(String(response.body));
  }
});

server.listen(PORT, () => {
  console.log(`Fog Mode API server running at http://localhost:${PORT} (mode=${app.runtime.mode})`);
});
