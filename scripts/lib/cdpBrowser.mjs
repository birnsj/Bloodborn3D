/**
 * Minimal Chrome DevTools Protocol driver with no npm dependencies.
 *
 * Launches an installed Chromium-family browser (Chrome / Chromium / Edge) headless with a
 * throw-away profile, connects over the DevTools WebSocket (global `WebSocket`, Node >= 22),
 * and exposes just what the browser smokes need: navigate, evaluate, screenshot, console and
 * exception capture, and bounded waits.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';

/** Candidate browser binaries, most specific first. `CHROME_PATH` always wins. */
export function findBrowser() {
  const env = process.env.CHROME_PATH || process.env.CHROME_BIN;
  if (env && fs.existsSync(env)) return env;
  const candidates = WIN
    ? [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    ]
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
      : [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/snap/bin/chromium',
      ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/** Flags that give headless Chromium a software (CPU) WebGL implementation, no GPU needed. */
export const SOFTWARE_WEBGL_FLAGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--enable-webgl',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ browserPath?: string, flags?: string[], headless?: boolean, width?: number, height?: number, timeoutMs?: number }} [opts]
 */
export async function launchBrowser(opts = {}) {
  const exe = opts.browserPath || findBrowser();
  if (!exe) {
    throw new Error(
      'No Chromium-family browser found. Install Chrome/Chromium/Edge or set CHROME_PATH. '
      + '(The WebGL smoke never skips silently.)',
    );
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-cdp-'));
  const args = [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--disable-extensions',
    '--mute-audio',
    `--window-size=${opts.width || 1440},${opts.height || 900}`,
    ...(opts.headless === false ? [] : ['--headless=new']),
    ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    ...(opts.flags || SOFTWARE_WEBGL_FLAGS),
    'about:blank',
  ];
  const child = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d.toString(); });

  const portFile = path.join(profile, 'DevToolsActivePort');
  const deadline = Date.now() + (opts.timeoutMs || 30000);
  let port = null;
  let browserWs = null;
  while (Date.now() < deadline) {
    if (child.exitCode != null) throw new Error(`Browser exited early (${child.exitCode}): ${stderr.slice(-600)}`);
    if (fs.existsSync(portFile)) {
      const [p, wsPath] = fs.readFileSync(portFile, 'utf8').split('\n');
      if (p && wsPath) { port = Number(p); browserWs = `ws://127.0.0.1:${port}${wsPath}`; break; }
    }
    await sleep(100);
  }
  if (!browserWs) {
    child.kill();
    throw new Error(`Browser DevTools endpoint did not appear in time: ${stderr.slice(-600)}`);
  }

  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();

  async function close() {
    try { child.kill(); } catch { /* already gone */ }
    await sleep(150);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); } catch { /* best effort */ }
  }

  /** Open a fresh page target and return a connected session. */
  async function newPage() {
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    return connectPage(target.webSocketDebuggerUrl, target.id);
  }

  return { exe, version: version.Browser, port, newPage, close, stderrTail: () => stderr.slice(-1200) };
}

async function connectPage(wsUrl, targetId) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('DevTools socket error')), { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  const consoleLog = [];
  const exceptions = [];
  const failedRequests = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
      consoleLog.push({ type: msg.params.type, text, url: msg.params.stackTrace?.callFrames?.[0]?.url || '' });
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      exceptions.push({
        text: d.exception?.description || d.text,
        url: d.url || d.stackTrace?.callFrames?.[0]?.url || '',
      });
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      consoleLog.push({ type: e.level === 'error' ? 'error' : e.level, text: e.text, url: e.url || '' });
    } else if (msg.method === 'Network.responseReceived') {
      const r = msg.params.response;
      if (r.status >= 400) failedRequests.push({ status: r.status, url: r.url });
    }
    for (const l of listeners) l(msg);
  });

  function send(method, params = {}) {
    const id = nextId++;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (pending.has(id)) { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }
      }, 60000);
    });
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');

  async function evaluate(expression, { awaitPromise = true, timeoutMs = 30000 } = {}) {
    const res = await Promise.race([
      send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }),
      sleep(timeoutMs).then(() => { throw new Error(`evaluate timed out after ${timeoutMs}ms`); }),
    ]);
    if (res.exceptionDetails) {
      throw new Error(`evaluate failed: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    }
    return res.result.value;
  }

  /** Poll `expression` until truthy; returns its value. Bounded; throws with `label` on timeout. */
  async function waitFor(expression, { label = expression, timeoutMs = 30000, intervalMs = 200 } = {}) {
    const end = Date.now() + timeoutMs;
    let last;
    while (Date.now() < end) {
      try {
        last = await evaluate(expression, { timeoutMs: 10000 });
        if (last) return last;
      } catch (err) {
        last = err.message;
      }
      await sleep(intervalMs);
    }
    throw new Error(`Timed out (${timeoutMs}ms) waiting for: ${label}${last ? ` · last: ${String(last).slice(0, 200)}` : ''}`);
  }

  async function navigate(url, { timeoutMs = 45000 } = {}) {
    const loaded = new Promise((resolve) => {
      const l = (m) => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(l), 1); resolve(); } };
      listeners.push(l);
    });
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(timeoutMs).then(() => { throw new Error(`navigate timeout: ${url}`); })]);
  }

  /** Real browser input (not synthetic DOM events), so OrbitControls / pointer capture behave. */
  async function mouseDrag(from, to, { button = 'right', steps = 12 } = {}) {
    const mask = button === 'right' ? 2 : button === 'middle' ? 4 : 1;
    const base = { button, clickCount: 1, modifiers: 0 };
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, buttons: 0 });
    await send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed', x: from.x, y: from.y, buttons: mask });
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      await send('Input.dispatchMouseEvent', {
        ...base, type: 'mouseMoved', buttons: mask,
        x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
      });
      await sleep(16);
    }
    await send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased', x: to.x, y: to.y, buttons: 0 });
  }

  async function screenshot(file) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  }

  return {
    targetId,
    send,
    evaluate,
    waitFor,
    navigate,
    mouseDrag,
    screenshot,
    sleep,
    onEvaluateOnNewDocument: (source) => send('Page.addScriptToEvaluateOnNewDocument', { source }),
    consoleLog,
    exceptions,
    failedRequests,
    /** Clear captured diagnostics (e.g. between phases). */
    mark: () => ({ console: consoleLog.length, exceptions: exceptions.length, failed: failedRequests.length }),
    since: (m) => ({
      console: consoleLog.slice(m.console),
      exceptions: exceptions.slice(m.exceptions),
      failedRequests: failedRequests.slice(m.failed),
    }),
    close: () => { try { ws.close(); } catch { /* ignore */ } },
  };
}
