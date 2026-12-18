/**
 * Meshy connection status (CLI install + auth + balance). Split out of meshySession.js.
 */
import {
  detectMeshyCli,
  extractBalance,
  getMeshyAuthStatus,
  getMeshyBalance,
} from './meshyCli.js';

/**
 * Connection status: CLI install + auth + balance. Never reads credential files.
 */
export async function getMeshyStatus(projectRoot) {
  void projectRoot;
  const cli = await detectMeshyCli();
  if (!cli.ok) {
    return {
      ok: false,
      configured: false,
      authenticated: false,
      cli,
      account: null,
      balance: null,
      code: cli.code || 'CLI_MISSING',
      error: cli.error,
      installHint: cli.installHint || 'npm install -g meshy-cli',
    };
  }

  let authEnvelope;
  try {
    authEnvelope = await getMeshyAuthStatus({ executable: cli.executable });
  } catch (err) {
    return {
      ok: false,
      configured: true,
      authenticated: false,
      cli,
      account: null,
      balance: null,
      code: err.code || 'AUTH_FAILED',
      error: err.message || String(err),
      installHint: null,
    };
  }

  const authResult = authEnvelope?.result || {};
  const authenticated = Boolean(authResult.authenticated);
  const account = authenticated
    ? {
      profile: authResult.active_profile || authResult.profile || 'default',
      profiles: authResult.profiles || [],
      credentialsFile: authResult.credentials_file || null,
    }
    : null;

  if (!authenticated) {
    return {
      ok: false,
      configured: true,
      authenticated: false,
      cli,
      account: null,
      balance: null,
      code: 'AUTH_FAILED',
      error: authResult.hint || 'Not signed in — use Log in to open browser sign-in',
      installHint: null,
    };
  }

  // auth status often already includes balance after verify — prefer it to
  // avoid an extra CLI spawn (and a Windows teardown crash on balance).
  let balance = extractBalance({ result: authResult.balance })
    || (authResult.balance && typeof authResult.balance === 'object'
      ? {
        balance: Number(authResult.balance.balance) || 0,
        monthlyCredits: Number(authResult.balance.monthly_credits) || 0,
        permanentCredits: Number(authResult.balance.permanent_credits) || 0,
        monthlyResetsAt: authResult.balance.monthly_resets_at ?? null,
      }
      : null);

  if (!balance) {
    try {
      const balEnvelope = await getMeshyBalance({ executable: cli.executable });
      balance = extractBalance(balEnvelope);
    } catch {
      balance = null;
    }
  }

  return {
    ok: true,
    configured: true,
    authenticated: true,
    cli,
    account,
    balance,
    code: null,
    error: null,
    installHint: null,
  };
}
