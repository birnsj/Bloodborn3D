/**
 * Connect Google Account must return as soon as the browser opens, not after the
 * user finishes OAuth — otherwise the editor button looks dead for minutes.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-gdrive-auth-'));

vi.mock('node:child_process', () => ({
  spawn: vi.fn(() => ({ unref() {} })),
}));

const {
  beginGoogleDriveLogin,
  cancelGoogleDriveLogin,
  getGoogleDriveAuthStatus,
} = await import('../dev/googleDrive/googleDriveAuth.js');

beforeEach(async () => {
  cancelGoogleDriveLogin('test reset');
  await fs.writeFile(
    path.join(tmpRoot, '.google-drive-oauth.json'),
    JSON.stringify({
      clientId: 'test-client.apps.googleusercontent.com',
      clientSecret: 'test-secret',
    }),
    'utf8',
  );
  try { await fs.unlink(path.join(tmpRoot, '.google-drive-tokens.json')); } catch { /* ignore */ }
  try { await fs.unlink(path.join(tmpRoot, '.google-drive-oauth-pending-url.txt')); } catch { /* ignore */ }
});

afterEach(() => {
  cancelGoogleDriveLogin('test cleanup');
});

describe('Google Drive Connect login', () => {
  it('builds an OAuth URL that still includes response_type after Windows-safe open args', async () => {
    // Regression: cmd `start` splits on `&` and Google then says response_type is missing.
    const res = await beginGoogleDriveLogin(tmpRoot, { wait: false, timeoutMs: 8_000 });
    const href = new URL(res.authUrl);
    expect(href.searchParams.get('response_type')).toBe('code');
    expect(href.searchParams.get('client_id')).toBeTruthy();
    expect(href.searchParams.get('redirect_uri')).toContain('127.0.0.1');
    expect(href.searchParams.get('code_challenge')).toBeTruthy();
  });

  it('returns pending as soon as the loopback is listening (does not wait for Google)', async () => {
    const t0 = Date.now();
    const res = await beginGoogleDriveLogin(tmpRoot, { wait: false, timeoutMs: 8_000 });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(res).toMatchObject({ ok: true, pending: true });
    expect(res.authUrl).toContain('accounts.google.com');
    expect(res.authUrl).toContain('drive.readonly');
    const status = await getGoogleDriveAuthStatus(tmpRoot);
    expect(status.loginPending).toBe(true);
    expect(status.authenticated).toBe(false);
  });

  it('a second Connect reuses the same pending URL instead of hanging', async () => {
    const first = await beginGoogleDriveLogin(tmpRoot, { wait: false, timeoutMs: 8_000 });
    const second = await beginGoogleDriveLogin(tmpRoot, { wait: false, timeoutMs: 8_000 });
    expect(second.pending).toBe(true);
    expect(second.authUrl).toBe(first.authUrl);
  });
});
