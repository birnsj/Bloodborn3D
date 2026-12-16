/**
 * Google Drive OAuth (installed / loopback) — tokens stay on the Node side.
 *
 * Credentials (client id/secret):
 * 1. GOOGLE_DRIVE_CLIENT_ID + GOOGLE_DRIVE_CLIENT_SECRET
 * 2. .google-drive-oauth.json { "clientId", "clientSecret" } (gitignored)
 *
 * Optional public access: GOOGLE_API_KEY / apiKey in the same file.
 *
 * Tokens: .google-drive-tokens.json (gitignored) — never read by the browser.
 */
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { atomicWriteJson } from '../fsAtomicWrite.js';

const SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/drive.readonly',
]);

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const AUTH_URI = 'https://accounts.google.com/o/oauth2/v2/auth';

export class GoogleDriveAuthError extends Error {
  constructor(code, message, details = null) {
    super(message || code);
    this.name = 'GoogleDriveAuthError';
    this.code = code;
    this.details = details;
  }
}

export function defaultOAuthPath(projectRoot) {
  return path.join(projectRoot, '.google-drive-oauth.json');
}

export function defaultTokensPath(projectRoot) {
  return path.join(projectRoot, '.google-drive-tokens.json');
}

export async function loadOAuthClientConfig(projectRoot) {
  const envId = String(process.env.GOOGLE_DRIVE_CLIENT_ID || '').trim();
  const envSecret = String(process.env.GOOGLE_DRIVE_CLIENT_SECRET || '').trim();
  const envKey = String(process.env.GOOGLE_API_KEY || '').trim();
  if (envId && envSecret) {
    return {
      ok: true,
      clientId: envId,
      clientSecret: envSecret,
      apiKey: envKey || null,
      source: 'env',
    };
  }
  try {
    const raw = await fs.readFile(defaultOAuthPath(projectRoot), 'utf8');
    const parsed = JSON.parse(raw);
    const clientId = String(parsed.clientId || parsed.client_id || '').trim();
    const clientSecret = String(parsed.clientSecret || parsed.client_secret || '').trim();
    const apiKey = String(parsed.apiKey || parsed.api_key || envKey || '').trim() || null;
    if (!clientId || !clientSecret) {
      return {
        ok: false,
        code: 'OAUTH_CONFIG_MISSING',
        error: 'Set GOOGLE_DRIVE_CLIENT_ID/SECRET or .google-drive-oauth.json with clientId + clientSecret',
        apiKey,
      };
    }
    return {
      ok: true,
      clientId,
      clientSecret,
      apiKey,
      source: 'file',
    };
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return {
        ok: false,
        code: 'OAUTH_CONFIG_MISSING',
        error: 'Google OAuth client not configured. Create a Desktop OAuth client in Google Cloud Console, then set .google-drive-oauth.json { "clientId", "clientSecret" } (or env vars). Scope: drive.readonly.',
        apiKey: envKey || null,
      };
    }
    return {
      ok: false,
      code: 'OAUTH_CONFIG_READ_FAILED',
      error: err.message || String(err),
      apiKey: envKey || null,
    };
  }
}

async function readTokens(projectRoot) {
  try {
    const raw = await fs.readFile(defaultTokensPath(projectRoot), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeTokens(projectRoot, tokens) {
  const file = defaultTokensPath(projectRoot);
  await atomicWriteJson(file, tokens);
}

export async function clearGoogleDriveTokens(projectRoot) {
  try {
    await fs.unlink(defaultTokensPath(projectRoot));
  } catch {
    // ignore
  }
}

/** In-flight loopback login for this Node process (one at a time). */
let activeLogin = null;

export function isGoogleDriveLoginPending(projectRoot = null) {
  if (!activeLogin) return false;
  if (projectRoot != null && activeLogin.projectRoot !== projectRoot) return false;
  return true;
}

/** Drop an in-flight loopback (tests / Connect superseded). */
export function cancelGoogleDriveLogin(reason = 'Cancelled') {
  if (!activeLogin) return false;
  try {
    activeLogin.cancel(new GoogleDriveAuthError('AUTH_CANCELLED', reason));
  } catch { /* ignore */ }
  activeLogin = null;
  return true;
}

export async function getGoogleDriveAuthStatus(projectRoot) {
  const config = await loadOAuthClientConfig(projectRoot);
  const tokens = await readTokens(projectRoot);
  const hasRefresh = Boolean(tokens?.refresh_token || tokens?.refreshToken);
  const hasAccess = Boolean(tokens?.access_token || tokens?.accessToken);
  return {
    ok: Boolean(config.ok && (hasRefresh || hasAccess)),
    configured: Boolean(config.ok),
    authenticated: Boolean(hasRefresh || hasAccess),
    loginPending: isGoogleDriveLoginPending(projectRoot),
    hasApiKey: Boolean(config.apiKey),
    configError: config.ok ? null : config.error,
    configCode: config.ok ? null : config.code,
    scopes: SCOPES.slice(),
    setupHint: config.ok
      ? null
      : 'Google Cloud Console → APIs & Services → Credentials → Create OAuth client (Desktop). Enable Google Drive API. Save clientId/clientSecret to .google-drive-oauth.json.',
  };
}

/**
 * Return a usable access token, refreshing when needed.
 */
export async function getAccessToken(projectRoot) {
  const config = await loadOAuthClientConfig(projectRoot);
  if (!config.ok) {
    throw new GoogleDriveAuthError(config.code || 'OAUTH_CONFIG_MISSING', config.error);
  }
  let tokens = await readTokens(projectRoot);
  if (!tokens) {
    throw new GoogleDriveAuthError('AUTH_FAILED', 'Not signed in to Google — use Connect Google Account');
  }

  const access = tokens.access_token || tokens.accessToken;
  const expiry = Number(tokens.expiry_date || tokens.expiresAt || 0);
  if (access && expiry > Date.now() + 60_000) {
    return { accessToken: access, apiKey: config.apiKey };
  }

  const refresh = tokens.refresh_token || tokens.refreshToken;
  if (!refresh) {
    throw new GoogleDriveAuthError('AUTH_FAILED', 'Google session expired — Connect Google Account again');
  }

  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refresh,
    grant_type: 'refresh_token',
  });
  const res = await fetch(TOKEN_URI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new GoogleDriveAuthError(
      'TOKEN_REFRESH_FAILED',
      json.error_description || json.error || `Token refresh failed (${res.status})`,
      json,
    );
  }
  tokens = {
    ...tokens,
    access_token: json.access_token,
    expiry_date: Date.now() + (Number(json.expires_in) || 3600) * 1000,
    token_type: json.token_type || tokens.token_type,
    scope: json.scope || tokens.scope,
  };
  await writeTokens(projectRoot, tokens);
  return { accessToken: tokens.access_token, apiKey: config.apiKey };
}

function base64Url(buf) {
  return Buffer.from(buf).toString('base64url');
}

/**
 * Open a URL in the default browser. On Windows, never use `cmd /c start` — `&` in
 * OAuth query strings is treated as a command separator and Google then returns
 * "Required parameter is missing: response_type".
 */
function openBrowser(url) {
  const href = String(url || '');
  if (!href) return;
  const platform = process.platform;
  if (platform === 'win32') {
    // rundll32 keeps the full URL (including &) as one argument.
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', href], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    if (typeof child?.on === 'function') {
      child.on('error', () => {
        spawn(
          'powershell.exe',
          ['-NoProfile', '-Command', `Start-Process -LiteralPath '${href.replace(/'/g, "''")}'`],
          { detached: true, stdio: 'ignore', windowsHide: true },
        ).unref();
      });
    }
    child?.unref?.();
    return;
  }
  if (platform === 'darwin') {
    spawn('open', [href], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  spawn('xdg-open', [href], { detached: true, stdio: 'ignore' }).unref();
}

/**
 * Start loopback OAuth.
 *
 * Default (`wait: false`): returns as soon as the system browser is opened so the
 * editor button is not stuck for minutes. Tokens appear when the user finishes;
 * poll `getGoogleDriveAuthStatus` / `loginPending`. A second call while pending
 * re-opens the same Google URL instead of starting a second loopback.
 *
 * `wait: true` keeps the old behaviour (resolve when the user finishes or times out).
 */
export async function beginGoogleDriveLogin(
  projectRoot,
  { timeoutMs = 5 * 60_000, wait = false } = {},
) {
  const config = await loadOAuthClientConfig(projectRoot);
  if (!config.ok) {
    throw new GoogleDriveAuthError(config.code || 'OAUTH_CONFIG_MISSING', config.error);
  }

  if (activeLogin && activeLogin.projectRoot === projectRoot && activeLogin.authUrl) {
    openBrowser(activeLogin.authUrl);
    const pending = {
      ok: true,
      pending: true,
      message: 'Finish Google sign-in in the browser that just opened, then return here.',
      authUrl: activeLogin.authUrl,
    };
    if (!wait) return pending;
    return activeLogin.done;
  }

  // Drop a stuck earlier attempt so a new Connect always gets a fresh loopback.
  if (activeLogin) {
    try { activeLogin.cancel(new GoogleDriveAuthError('AUTH_CANCELLED', 'Superseded by a new Connect')); } catch { /* ignore */ }
    activeLogin = null;
  }

  const verifier = base64Url(randomBytes(32));
  const challenge = base64Url(createHash('sha256').update(verifier).digest());
  const state = base64Url(randomBytes(16));

  let resolveStarted;
  const started = new Promise((resolve) => { resolveStarted = resolve; });

  // `done` is assigned after the Promise is constructed — do not read it inside the executor
  // (that is a temporal-dead-zone ReferenceError and leaves Connect hanging forever).
  let doneReject;
  let doneResolve;
  const done = new Promise((resolve, reject) => {
    doneResolve = resolve;
    doneReject = reject;
  });

  {
    let settled = false;
    let address;
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const err = reqUrl.searchParams.get('error');
        if (err) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<html><body><h1>Google sign-in cancelled</h1><p>${err}</p></body></html>`);
          finish(new GoogleDriveAuthError('AUTH_CANCELLED', err));
          return;
        }
        const code = reqUrl.searchParams.get('code');
        const returnedState = reqUrl.searchParams.get('state');
        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body><h1>Invalid OAuth response</h1></body></html>');
          finish(new GoogleDriveAuthError('AUTH_FAILED', 'Invalid OAuth callback'));
          return;
        }

        const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
        const body = new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        });
        const tokenRes = await fetch(TOKEN_URI, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        });
        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<html><body><h1>Token exchange failed</h1><p>${tokenJson.error || tokenRes.status}</p></body></html>`);
          finish(new GoogleDriveAuthError(
            'TOKEN_EXCHANGE_FAILED',
            tokenJson.error_description || tokenJson.error || 'Token exchange failed',
            tokenJson,
          ));
          return;
        }

        const tokens = {
          access_token: tokenJson.access_token,
          refresh_token: tokenJson.refresh_token,
          expiry_date: Date.now() + (Number(tokenJson.expires_in) || 3600) * 1000,
          token_type: tokenJson.token_type,
          scope: tokenJson.scope,
          obtained_at: Date.now(),
        };
        // Preserve prior refresh token if Google omits it on re-consent.
        if (!tokens.refresh_token) {
          const prior = await readTokens(projectRoot);
          if (prior?.refresh_token) tokens.refresh_token = prior.refresh_token;
        }
        await writeTokens(projectRoot, tokens);

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><body><h1>BloodBound connected to Google Drive</h1><p>You can close this tab and return to the editor.</p></body></html>');
        finish(null, {
          ok: true,
          message: 'Google Drive connected. You can close the browser tab.',
        });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(String(err.message || err));
        finish(err instanceof GoogleDriveAuthError
          ? err
          : new GoogleDriveAuthError('AUTH_FAILED', err.message || String(err)));
      }
    });

    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeLogin?.server === server) activeLogin = null;
      try { server.close(); } catch { /* ignore */ }
      void fs.unlink(path.join(projectRoot, '.google-drive-oauth-pending-url.txt')).catch(() => {});
      if (err) doneReject(err);
      else doneResolve(value);
    };

    const timer = setTimeout(() => {
      finish(new GoogleDriveAuthError('AUTH_TIMEOUT', 'Google sign-in timed out'));
    }, timeoutMs);

    activeLogin = {
      projectRoot,
      server,
      done,
      authUrl: null,
      cancel: (err) => finish(err || new GoogleDriveAuthError('AUTH_CANCELLED', 'Cancelled')),
    };

    server.listen(0, '127.0.0.1', () => {
      address = server.address();
      const redirectUri = `http://127.0.0.1:${address.port}/oauth2callback`;
      const authUrl = new URL(AUTH_URI);
      authUrl.searchParams.set('client_id', config.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPES.join(' '));
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      const href = authUrl.toString();
      if (activeLogin?.server === server) activeLogin.authUrl = href;
      // Resolve before disk / browser work so Connect never hangs if those stall.
      resolveStarted({
        ok: true,
        pending: true,
        message: 'Finish Google sign-in in the browser that just opened, then return here.',
        authUrl: href,
      });
      // Persist auth URL for tooling / recovery if the OS browser launch fails.
      // Never includes client_secret.
      void fs.writeFile(
        path.join(projectRoot, '.google-drive-oauth-pending-url.txt'),
        href,
        'utf8',
      ).catch(() => {});
      openBrowser(href);
    });

    server.on('error', (err) => {
      finish(new GoogleDriveAuthError('AUTH_SERVER_FAILED', err.message || String(err)));
      resolveStarted(null);
    });
  }

  // Swallow background failures when the editor is only polling for tokens.
  done.catch(() => {});

  const opened = await started;
  if (!opened) {
    // Listen failed; surface the same error the waiter would see.
    await done;
  }
  if (wait) return done;
  return opened;
}
