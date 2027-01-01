#!/usr/bin/env node
/**
 * Serves a packaged game folder as the site root.
 * Play.bat runs this file. The listener is localhost only.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 8080;
const PORT_TRIES = 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.hdr': 'image/vnd.radiance',
  '.exr': 'image/x-exr',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

export function contentType(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

/** Resolve a request path to a file inside the package. Traversal and missing files return null. */
export function resolveRequestFile(root, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(String(urlPath || '/').split('?')[0]);
  } catch {
    return null;
  }
  if (!rel || rel.includes('\0')) return null;
  if (rel.endsWith('/')) rel += 'index.html';
  const rootAbs = path.resolve(root);
  const abs = path.resolve(rootAbs, rel.replace(/^\/+/, ''));
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return null;
  try {
    if (!fs.statSync(abs).isFile()) return null;
  } catch {
    return null;
  }
  return abs;
}

export function openGameBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return;
  }
  const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
  spawn(cmd, [url], { detached: true, stdio: 'ignore' }).unref();
}

function listen(server, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

/**
 * @param {{ root: string, host?: string, port?: number, open?: boolean }} opts
 * @returns {Promise<{ server: import('node:http').Server, origin: string, port: number, host: string }>}
 */
export async function startPlayServer({
  root,
  host = DEFAULT_HOST,
  port = DEFAULT_PORT,
  open = false,
} = {}) {
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end('method not allowed');
      return;
    }
    const file = resolveRequestFile(base, req.url || '/');
    if (!file) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    res.setHeader('Content-Type', contentType(file));
    res.setHeader('Cache-Control', 'no-cache');
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });

  let lastErr = null;
  const lastPort = port === 0 ? 0 : port + PORT_TRIES - 1;
  for (let candidate = port; candidate <= lastPort; candidate += 1) {
    try {
      await listen(server, host, candidate);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (err?.code !== 'EADDRINUSE' || port === 0) throw err;
    }
  }
  if (lastErr) throw lastErr;

  const bound = server.address().port;
  const origin = `http://${host}:${bound}/`;
  if (open) openGameBrowser(origin);
  return { server, origin, port: bound, host };
}

function parseArgs(argv) {
  let port = DEFAULT_PORT;
  let open = true;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--port' && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--no-open') {
      open = false;
    }
  }
  return { port, open };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const root = path.dirname(fileURLToPath(import.meta.url));
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    console.error('index.html is missing. Run Play.bat from the packaged game folder.');
    process.exit(1);
  }
  const { port, open } = parseArgs(process.argv.slice(2));
  startPlayServer({ root, port, open })
    .then(({ origin }) => {
      console.log(`Playing at ${origin}`);
      console.log('Close this window to stop the game.');
    })
    .catch((err) => {
      console.error(err?.message || err);
      process.exit(1);
    });
}
