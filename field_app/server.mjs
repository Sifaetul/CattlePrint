import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';
const UPSTREAM_BASE = (
  process.env.PRANISHEBA_API_BASE_URL ||
  process.env.VITE_PRANISHEBA_DIRECT_URL ||
  'https://api.central.pranisheba.com.bd'
).replace(/\/$/, '');
const DEFAULT_API_KEY = process.env.PRANISHEBA_API_KEY || '';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, Authorization');
  res.setHeader('Access-Control-Expose-Headers', 'x-sandbox, x-request-id');
}

function handleApiProxy(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const upstreamPath = req.url.replace(/^\/api\/pranisheba/, '') || '/';
  const targetUrl = new URL(`${UPSTREAM_BASE}${upstreamPath}`);
  const client = targetUrl.protocol === 'https:' ? https : http;

  const forwardHeaders = { ...req.headers };
  delete forwardHeaders.host;
  delete forwardHeaders.origin;
  delete forwardHeaders.referer;

  if (!forwardHeaders['x-api-key'] && DEFAULT_API_KEY) {
    forwardHeaders['x-api-key'] = DEFAULT_API_KEY;
  }

  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers: forwardHeaders,
    },
    (proxyRes) => {
      const responseHeaders = { ...proxyRes.headers };
      responseHeaders['access-control-allow-origin'] = '*';
      responseHeaders['access-control-expose-headers'] = 'x-sandbox, x-request-id';

      res.writeHead(proxyRes.statusCode || 502, responseHeaders);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    }
    res.end(
      JSON.stringify({
        is_success: false,
        message: `Proxy error reaching upstream API: ${err.message}`,
        data: null,
      })
    );
  });

  req.pipe(proxyReq);
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build output missing. Run "npm run build" first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const isImmutable = filePath.includes(`${path.sep}assets${path.sep}`);
  const cacheControl = isImmutable
    ? 'public, max-age=31536000, immutable'
    : 'no-cache, must-revalidate';

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
}

export function createAppServer() {
  return http.createServer((req, res) => {
    const reqUrl = req.url || '/';

    if (reqUrl === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          service: 'cattleprint-proxy',
          upstream: UPSTREAM_BASE,
        })
      );
      return;
    }

    if (reqUrl.startsWith('/api/pranisheba')) {
      handleApiProxy(req, res);
      return;
    }

    serveStatic(req, res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`CattlePrint production server running on http://${HOST}:${PORT}`);
    console.log(`Proxying /api/pranisheba -> ${UPSTREAM_BASE}`);
  });
}
