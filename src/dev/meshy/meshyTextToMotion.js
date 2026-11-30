/**
 * Meshy Text-to-Motion + Animate (retarget onto a SUCCEEDED rig).
 * Paid create requires confirmSpend via session (same gate as Image-to-3D / Auto-rig).
 */

export const MESHY_TTM_MODES = Object.freeze([
  Object.freeze({ id: 'swift', label: 'Swift (faster, BVH → retarget)', credits: 3 }),
  Object.freeze({ id: 'prime', label: 'Prime (higher quality, FBX → retarget)', credits: 10 }),
]);

export const MESHY_TTM_CREDITS_SWIFT = 3;
export const MESHY_TTM_CREDITS_PRIME = 10;
/** Animate API charge when applying motion_task_id to a biped rig. */
export const MESHY_ANIMATE_RETARGET_CREDITS = 3;

export const MESHY_TTM_DURATION_MIN = 2;
export const MESHY_TTM_DURATION_MAX = 10;
export const MESHY_TTM_PROMPT_MAX = 400;

/**
 * @typedef {{
 *   prompt: string,
 *   mode: 'prime'|'swift',
 *   duration: number,
 *   rig_task_id: string,
 * }} MeshyTextToMotionSettings
 */

function normalizeDuration(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  // Snap to 0.5s steps.
  const snapped = Math.round(n * 2) / 2;
  if (snapped < MESHY_TTM_DURATION_MIN || snapped > MESHY_TTM_DURATION_MAX) return null;
  return snapped;
}

/**
 * @param {object} input
 * @returns {{ ok: true, settings: MeshyTextToMotionSettings } | { ok: false, code: string, error: string }}
 */
export function validateTextToMotionSettings(input = {}) {
  const prompt = String(input.prompt || '').trim();
  if (!prompt) {
    return { ok: false, code: 'PROMPT_REQUIRED', error: 'Describe the motion (prompt required)' };
  }
  if (prompt.length > MESHY_TTM_PROMPT_MAX) {
    return {
      ok: false,
      code: 'PROMPT_TOO_LONG',
      error: `Prompt must be ≤ ${MESHY_TTM_PROMPT_MAX} characters`,
    };
  }

  const mode = String(input.mode || 'swift').toLowerCase();
  if (mode !== 'prime' && mode !== 'swift') {
    return { ok: false, code: 'INVALID_MODE', error: 'mode must be prime or swift' };
  }

  const duration = normalizeDuration(input.duration ?? 3);
  if (duration == null) {
    return {
      ok: false,
      code: 'INVALID_DURATION',
      error: `duration must be ${MESHY_TTM_DURATION_MIN}–${MESHY_TTM_DURATION_MAX} s in 0.5 steps`,
    };
  }

  const rigTaskId = String(input.rig_task_id || input.rigTaskId || '').trim();
  if (!rigTaskId) {
    return {
      ok: false,
      code: 'RIG_TASK_REQUIRED',
      error: 'Character needs a Meshy rig task id (Auto-rig first)',
    };
  }
  if (!/^[A-Za-z0-9_.:-]{6,128}$/.test(rigTaskId)) {
    return { ok: false, code: 'INVALID_RIG_TASK_ID', error: `Invalid rig task id “${rigTaskId}”` };
  }

  return {
    ok: true,
    settings: {
      prompt,
      mode,
      duration,
      rig_task_id: rigTaskId,
    },
  };
}

export function textToMotionCreditsForMode(mode) {
  return mode === 'prime' ? MESHY_TTM_CREDITS_PRIME : MESHY_TTM_CREDITS_SWIFT;
}

export function estimateTextToMotionCredits(input = {}) {
  const validated = validateTextToMotionSettings(input);
  if (!validated.ok) {
    return { ok: false, code: validated.code, error: validated.error, credits: null };
  }
  const motion = textToMotionCreditsForMode(validated.settings.mode);
  const animate = MESHY_ANIMATE_RETARGET_CREDITS;
  return {
    ok: true,
    credits: motion + animate,
    settings: validated.settings,
    breakdown: {
      'text-to-motion': motion,
      animate: animate,
    },
  };
}

/** Human-readable lines for the spend confirmation dialog. */
export function summarizeTextToMotionSettings(settings = {}) {
  const validated = validateTextToMotionSettings(settings);
  const s = validated.ok ? validated.settings : settings;
  const quote = validated.ok ? estimateTextToMotionCredits(s) : null;
  const lines = [
    'Meshy Text-to-Motion → retarget onto character',
    `Prompt: ${String(s.prompt || '').slice(0, 120)}${(s.prompt || '').length > 120 ? '…' : ''}`,
    `Mode: ${s.mode || 'swift'}`,
    `Duration: ${s.duration ?? '—'} s`,
    `Rig task: ${s.rig_task_id || '—'}`,
  ];
  if (quote?.ok) {
    lines.push(
      `Estimated credits: ${quote.credits}`
      + ` (motion ${quote.breakdown['text-to-motion']} + retarget ${quote.breakdown.animate})`,
    );
  }
  return lines.join('\n');
}

/**
 * Build `meshy text-to-motion create` argv.
 */
export function buildTextToMotionCreateArgv({
  settings = {},
  async: asyncMode = false,
  operationId = null,
} = {}) {
  const validated = validateTextToMotionSettings(settings);
  if (!validated.ok) {
    const err = new Error(validated.error);
    err.code = validated.code;
    throw err;
  }
  const s = validated.settings;
  const argv = [
    'text-to-motion', 'create',
    '--prompt', s.prompt,
    '--mode', s.mode,
    '--duration', String(s.duration),
  ];
  if (asyncMode) argv.push('--async');
  if (operationId) {
    if (typeof operationId !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(operationId)) {
      const err = new Error(`Invalid operation id: ${operationId}`);
      err.code = 'INVALID_OPERATION_ID';
      throw err;
    }
    argv.push('--operation-id', operationId);
  }
  return argv;
}

/**
 * Build `meshy animate create` argv (retarget motion onto biped rig).
 */
export function buildAnimateRetargetArgv({
  rigTaskId,
  motionTaskId,
  async: asyncMode = false,
  operationId = null,
} = {}) {
  const rig = String(rigTaskId || '').trim();
  const motion = String(motionTaskId || '').trim();
  if (!rig || !motion) {
    const err = new Error('rig_task_id and motion_task_id are required');
    err.code = 'ANIMATE_SOURCE_REQUIRED';
    throw err;
  }
  const argv = [
    'animate', 'create',
    '--rig-task-id', rig,
    '--motion-task-id', motion,
  ];
  if (asyncMode) argv.push('--async');
  if (operationId) {
    if (typeof operationId !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(operationId)) {
      const err = new Error(`Invalid operation id: ${operationId}`);
      err.code = 'INVALID_OPERATION_ID';
      throw err;
    }
    argv.push('--operation-id', operationId);
  }
  return argv;
}
