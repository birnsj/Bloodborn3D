/**
 * Tripo Studio MCP OAuth provider — state + redirect normalization.
 */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createTripoMcpOAuthProvider,
  dualLoopbackRedirectUris,
  ensureTripoMcpAuthorizationScopes,
  normalizeTripoMcpRedirectUrl,
  TRIPO_MCP_AUTH_SCOPES,
} from '../dev/tripoMcp/tripoMcpAuth.js';
import {
  TRIPO_MCP_OAUTH_CHANNEL,
  TRIPO_MCP_OAUTH_STORAGE_KEY,
} from '../providers/tripoMcp/tripoMcpOAuthEvents.js';

describe('Tripo Studio MCP OAuth auth helpers', () => {
  let authDir;

  beforeEach(async () => {
    authDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tripo-mcp-auth-'));
  });

  afterEach(async () => {
    await fs.rm(authDir, { recursive: true, force: true });
  });

  it('keeps localhost and 127.0.0.1 distinct; rewrites only IPv6 loopback', () => {
    expect(normalizeTripoMcpRedirectUrl(
      'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
    )).toBe('http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback');
    expect(normalizeTripoMcpRedirectUrl(
      'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
    )).toBe('http://localhost:5173/api/tripo-mcp?action=oauth-callback');
    expect(normalizeTripoMcpRedirectUrl(
      'http://[::1]:5173/api/tripo-mcp?action=oauth-callback',
    )).toBe('http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback');
  });

  it('registers both loopback Host spellings for DCR', () => {
    const uris = dualLoopbackRedirectUris(
      'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
    );
    expect(uris).toEqual(expect.arrayContaining([
      'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
      'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
    ]));
  });

  it('merges offline_access onto authorize URLs (PRM scopes omit it)', () => {
    const fixed = ensureTripoMcpAuthorizationScopes(
      'https://oauth.tripo3d.ai/oauth2/auth?scope=asset%3Aread+task%3Aread&state=abc',
    );
    const scope = fixed.searchParams.get('scope') || '';
    expect(scope).toMatch(/offline_access/);
    expect(scope).toMatch(/openid/);
    expect(scope).toMatch(/asset:read/);
    expect(fixed.searchParams.getAll('prompt')).toContain('consent');
    expect(TRIPO_MCP_AUTH_SCOPES).toContain('offline_access');
  });

  it('exposes stable OAuth cross-window event ids', () => {
    expect(TRIPO_MCP_OAUTH_CHANNEL).toBe('bloodbound-tripo-mcp-oauth');
    expect(TRIPO_MCP_OAUTH_STORAGE_KEY).toBe('bb.tripoMcp.oauth');
  });

  it('requests offline_access so Tripo can issue refresh tokens', () => {
    const provider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl: 'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
    });
    expect(provider.clientMetadata.scope).toMatch(/offline_access/);
    expect(provider.clientMetadata.redirect_uris).toEqual(expect.arrayContaining([
      'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
      'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
    ]));
  });

  it('rewrites authorize redirect through ensureTripoMcpAuthorizationScopes', () => {
    let seen = null;
    const provider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl: 'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
      onRedirect: (url) => { seen = url; },
    });
    provider.redirectToAuthorization(
      new URL('https://oauth.tripo3d.ai/oauth2/auth?scope=asset%3Aread&state=x'),
    );
    expect(String(seen.searchParams.get('scope'))).toMatch(/offline_access/);
  });

  it('issues a fresh OAuth state on each rotate and exposes it via state()', async () => {
    const provider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl: 'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
    });
    expect(provider.redirectUrl).toContain('127.0.0.1');
    const first = await provider.rotateOAuthState();
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await provider.state()).toBe(first);
    const second = await provider.rotateOAuthState();
    expect(second).not.toBe(first);
    expect(await provider.state()).toBe(second);
  });

  it('drops registered client when redirect URI changes away from registered list', async () => {
    const provider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl: 'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
    });
    await provider.saveClientInformation({
      client_id: 'dcr_test',
      redirect_uris: ['http://localhost:5173/api/tripo-mcp?action=oauth-callback'],
      issuer: 'https://oauth.tripo3d.ai',
    });
    const result = await provider.setRedirectUrl(
      'http://localhost:4173/api/tripo-mcp?action=oauth-callback',
    );
    expect(result.reregister).toBe(true);
    expect(await provider.clientInformation()).toBeUndefined();
  });

  it('re-registers when stored client lacks the loopback twin URI', async () => {
    const provider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl: 'http://localhost:5173/api/tripo-mcp?action=oauth-callback',
    });
    await provider.saveClientInformation({
      client_id: 'dcr_test',
      redirect_uris: ['http://localhost:5173/api/tripo-mcp?action=oauth-callback'],
      issuer: 'https://oauth.tripo3d.ai',
    });
    const result = await provider.setRedirectUrl(
      'http://127.0.0.1:5173/api/tripo-mcp?action=oauth-callback',
    );
    expect(result.reregister).toBe(true);
    expect(await provider.clientInformation()).toBeUndefined();
  });
});
