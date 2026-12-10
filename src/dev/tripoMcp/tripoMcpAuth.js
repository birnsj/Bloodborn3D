/**
 * Persistent OAuth client provider for Tripo Studio MCP.
 * Tokens stay on disk under `.tripo-mcp/` — never sent to the browser as secrets
 * beyond the authorization URL / success HTML.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Scopes Tripo needs for MCP tools + refreshable Studio sessions. */
export const TRIPO_MCP_AUTH_SCOPES = Object.freeze([
  'openid',
  'offline_access',
  'offline',
  'asset:read',
  'asset:download',
  'asset:upload',
  'asset:create',
  'asset:edit',
  'task:read',
  'task:cancel',
]);

export function defaultTripoMcpAuthDir(
  projectRoot = path.resolve(__dirname, '../../..'),
) {
  return path.join(projectRoot, '.tripo-mcp');
}

export async function ensureTripoMcpAuthDir(authDir) {
  await fs.mkdir(authDir, { recursive: true });
  return authDir;
}

/**
 * Keep the editor Host as-is (`localhost` vs `127.0.0.1`) so the OAuth callback
 * lands on the same origin as the editor (BroadcastChannel / localStorage).
 * Only rewrite IPv6 loopback to `127.0.0.1`.
 */
export function normalizeTripoMcpRedirectUrl(redirectUrl) {
  const raw = String(redirectUrl || '').trim();
  if (!raw) {
    return 'http://localhost:5173/api/tripo-mcp?action=oauth-callback';
  }
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (host === '[::1]' || host === '::1') {
      url.hostname = '127.0.0.1';
    }
    return url.toString();
  } catch {
    return raw;
  }
}

/**
 * Register both loopback host spellings so DCR accepts whichever Host the
 * editor is using.
 */
export function dualLoopbackRedirectUris(redirectUrl) {
  const primary = normalizeTripoMcpRedirectUrl(redirectUrl);
  const uris = new Set([primary]);
  try {
    const url = new URL(primary);
    const host = url.hostname.toLowerCase();
    if (host === 'localhost') {
      url.hostname = '127.0.0.1';
      uris.add(url.toString());
    } else if (host === '127.0.0.1') {
      url.hostname = 'localhost';
      uris.add(url.toString());
    }
  } catch {
    // keep primary only
  }
  return [...uris];
}

/**
 * MCP SDK prefers PRM `scopes_supported` (Tripo lists only asset/task scopes)
 * over clientMetadata.scope, so authorize URLs omit `offline_access` and Tripo
 * never issues a refresh token (~15m access-only sessions). Merge offline
 * scopes onto the authorize URL and force consent for OIDC offline access.
 */
export function ensureTripoMcpAuthorizationScopes(authorizationUrl) {
  const url = authorizationUrl instanceof URL
    ? new URL(authorizationUrl.href)
    : new URL(String(authorizationUrl));
  const existing = String(url.searchParams.get('scope') || '')
    .split(/[\s+]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const merged = new Set([...existing, ...TRIPO_MCP_AUTH_SCOPES]);
  const ordered = [
    ...TRIPO_MCP_AUTH_SCOPES.filter((s) => merged.has(s)),
    ...[...merged].filter((s) => !TRIPO_MCP_AUTH_SCOPES.includes(s)),
  ];
  url.searchParams.set('scope', ordered.join(' '));
  if (!url.searchParams.getAll('prompt').includes('consent')) {
    url.searchParams.append('prompt', 'consent');
  }
  return url;
}

async function readJsonSafe(filePath, fallback = null) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(filePath, value) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, filePath);
}

/**
 * @param {object} opts
 * @param {string} opts.authDir
 * @param {string|URL} opts.redirectUrl
 * @param {(url: URL) => void} [opts.onRedirect]
 */
export function createTripoMcpOAuthProvider({
  authDir,
  redirectUrl,
  onRedirect = null,
}) {
  const tokensPath = path.join(authDir, 'tokens.json');
  const clientPath = path.join(authDir, 'client.json');
  const verifierPath = path.join(authDir, 'code-verifier.json');
  const statePath = path.join(authDir, 'oauth-state.json');

  let tokensCache = null;
  let clientCache = null;
  let verifierCache = null;
  let stateCache = null;
  let redirectHandler = onRedirect;
  let redirectUrlRef = normalizeTripoMcpRedirectUrl(redirectUrl);

  return {
    get redirectUrl() {
      return redirectUrlRef;
    },
    get clientMetadata() {
      return {
        client_name: 'BloodBound3D Tripo Studio MCP',
        redirect_uris: dualLoopbackRedirectUris(redirectUrlRef),
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        // Request refresh tokens (Tripo returns ~15m access tokens without offline_access).
        scope: TRIPO_MCP_AUTH_SCOPES.join(' '),
      };
    },
    setRedirectHandler(handler) {
      redirectHandler = handler;
    },
    /**
     * Keep redirect URI in sync with the current editor Host. If the registered
     * client does not list this URI (and its loopback twin), drop client.json so
     * DCR re-registers with both.
     */
    async setRedirectUrl(nextUrl) {
      const normalized = normalizeTripoMcpRedirectUrl(nextUrl);
      const needed = dualLoopbackRedirectUris(normalized);
      const info = await this.clientInformation();
      const uris = Array.isArray(info?.redirect_uris) ? info.redirect_uris.map(String) : [];
      const missing = needed.some((u) => !uris.includes(u));
      const hostChanged = normalized !== redirectUrlRef;
      redirectUrlRef = normalized;
      if (info && missing) {
        clientCache = null;
        await fs.unlink(clientPath).catch(() => {});
        return { changed: hostChanged || true, reregister: true };
      }
      return { changed: hostChanged, reregister: false };
    },
    /**
     * Fresh OAuth `state` for each login. Tripo rejects authorize without a valid state.
     */
    async rotateOAuthState() {
      stateCache = crypto.randomBytes(24).toString('base64url');
      await writeJsonAtomic(statePath, { state: stateCache, createdAt: Date.now() });
      return stateCache;
    },
    async state() {
      if (stateCache) return stateCache;
      const stored = await readJsonSafe(statePath, null);
      if (stored?.state) {
        stateCache = String(stored.state);
        return stateCache;
      }
      return this.rotateOAuthState();
    },
    async clientInformation() {
      if (clientCache) return clientCache;
      const stored = await readJsonSafe(clientPath, null);
      clientCache = stored || undefined;
      return clientCache;
    },
    async saveClientInformation(info) {
      clientCache = info;
      await writeJsonAtomic(clientPath, info);
    },
    async tokens() {
      if (tokensCache) return tokensCache;
      tokensCache = await readJsonSafe(tokensPath, undefined);
      return tokensCache;
    },
    async saveTokens(tokens) {
      tokensCache = tokens;
      if (tokens == null) {
        await fs.unlink(tokensPath).catch(() => {});
        return;
      }
      await writeJsonAtomic(tokensPath, tokens);
    },
    /** Drop access-only / expired sessions without wiping DCR client registration. */
    async clearTokens() {
      tokensCache = null;
      await fs.unlink(tokensPath).catch(() => {});
    },
    redirectToAuthorization(authorizationUrl) {
      const url = ensureTripoMcpAuthorizationScopes(authorizationUrl);
      if (typeof redirectHandler === 'function') {
        redirectHandler(url);
      }
    },
    async saveCodeVerifier(codeVerifier) {
      verifierCache = codeVerifier;
      await writeJsonAtomic(verifierPath, { code_verifier: codeVerifier });
    },
    async codeVerifier() {
      if (verifierCache) return verifierCache;
      const stored = await readJsonSafe(verifierPath, null);
      const value = stored?.code_verifier;
      if (!value) throw new Error('No OAuth code verifier saved for Tripo Studio MCP');
      verifierCache = value;
      return value;
    },
    async clear() {
      tokensCache = null;
      clientCache = null;
      verifierCache = null;
      stateCache = null;
      await Promise.allSettled([
        fs.unlink(tokensPath),
        fs.unlink(clientPath),
        fs.unlink(verifierPath),
        fs.unlink(statePath),
      ]);
    },
  };
}
