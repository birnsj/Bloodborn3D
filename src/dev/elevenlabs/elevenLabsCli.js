/**
 * ElevenLabs CLI adapter (Node only) — mirrors OpenArt / Meshy process management.
 *
 * Invokes the official `elevenlabs` binary with fixed argv arrays (never a shell
 * string). Credentials stay in the CLI keyring / env; this module never stores keys.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Shell-free: a Windows `.cmd` shim is resolved to its Node entry (see ../cli/resolveSpawn.js).
import { resolveCliSpawn as resolveSpawn } from '../cli/resolveSpawn.js';
import {
  ELEVENLABS_MODES,
  MAX_DIALOGUE_VOICES,
  estimateProxyCredits,
  extensionForOutputFormat,
  isFileSourceMode,
} from '../../providers/elevenlabs/elevenLabsModels.js';

export {
  ELEVENLABS_MODES,
  MAX_DIALOGUE_VOICES,
  estimateProxyCredits,
  extensionForOutputFormat,
  isFileSourceMode,
};

const WINDOWS = process.platform === 'win32';

export class ElevenLabsCliError extends Error {
  constructor(code, message, details = null) {
    super(message || code);
    this.name = 'ElevenLabsCliError';
    this.code = code;
    this.details = details;
    this.exitCode = details?.exitCode ?? null;
  }
}

export function defaultStagingRoot(
  projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'),
) {
  return path.join(projectRoot, '.elevenlabs-staging');
}

export async function detectElevenLabsCli({ runner = runElevenLabs } = {}) {
  const candidates = await listExecutableCandidates();
  if (!candidates.length) {
    return {
      ok: false,
      executable: null,
      version: null,
      error: 'ElevenLabs CLI not found on PATH (install: scoop install elevenlabs, or see https://elevenlabs.io/docs)',
      code: 'CLI_MISSING',
    };
  }
  let lastErr = null;
  for (const exe of candidates) {
    try {
      const version = await runner(['--version'], {
        executable: exe,
        timeoutMs: 8000,
        parseJson: false,
      });
      return {
        ok: true,
        executable: exe,
        version: typeof version === 'string' ? { raw: version.trim() } : version,
        code: null,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  return {
    ok: false,
    executable: candidates[0],
    version: null,
    error: lastErr?.message || 'ElevenLabs CLI found but failed to run',
    code: lastErr?.code || 'CLI_FAILED',
  };
}

async function listExecutableCandidates() {
  const found = [];
  const whichCmd = WINDOWS ? 'where' : 'which';
  try {
    const out = await spawnCapture(whichCmd, ['elevenlabs'], { timeoutMs: 5000 });
    for (const line of out.stdout.split(/\r?\n/)) {
      const p = line.trim();
      if (p) found.push(p);
    }
  } catch {
    /* fall through */
  }
  if (WINDOWS) {
    const home = process.env.USERPROFILE || '';
    const roaming = process.env.APPDATA || '';
    if (roaming) {
      // Prefer the Node entry over extensionless / .cmd npm shims (shell-less spawn).
      found.push(path.join(roaming, 'npm', 'node_modules', '@elevenlabs', 'cli', 'bin', 'cli.js'));
      found.push(path.join(roaming, 'npm', 'elevenlabs.cmd'));
    }
    if (home) {
      found.push(path.join(home, 'scoop', 'shims', 'elevenlabs.exe'));
      found.push(path.join(home, 'scoop', 'apps', 'elevenlabs', 'current', 'elevenlabs.exe'));
    }
  } else {
    found.push(
      '/usr/local/bin/elevenlabs',
      path.join(process.env.HOME || '', '.local', 'bin', 'elevenlabs'),
    );
  }
  const uniq = [];
  const seen = new Set();
  for (const p of found) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      await fs.access(p);
      uniq.push(p);
    } catch {
      /* skip */
    }
  }
  // Prefer .js / .exe over Windows .cmd or extensionless npm shims.
  uniq.sort((a, b) => {
    const score = (p) => {
      if (p.endsWith('.js') || /\.exe$/i.test(p)) return 0;
      if (/\.cmd$/i.test(p)) return 2;
      return 1;
    };
    return score(a) - score(b);
  });
  return uniq;
}

/**
 * Run `elevenlabs <argv…>`. Prefer `--format json` for machine-readable output.
 */
export async function runElevenLabs(argv, {
  executable = null,
  timeoutMs = 180_000,
  cwd = undefined,
  parseJson = true,
  env = undefined,
} = {}) {
  if (!Array.isArray(argv) || argv.some((a) => typeof a !== 'string')) {
    throw new ElevenLabsCliError('INVALID_ARGV', 'ElevenLabs argv must be an array of strings');
  }
  const exe = executable || (await detectElevenLabsCli()).executable;
  if (!exe) {
    throw new ElevenLabsCliError('CLI_MISSING', 'ElevenLabs CLI not found');
  }
  const result = await spawnCapture(exe, argv, { timeoutMs, cwd, env });
  if (result.exitCode !== 0) {
    const msg = (result.stderr || result.stdout || '').trim() || `exit ${result.exitCode}`;
    throw new ElevenLabsCliError(classifyElevenLabsCliFailure(result.exitCode, msg), msg.slice(0, 800), {
      exitCode: result.exitCode,
      stderr: result.stderr,
      stdout: result.stdout,
    });
  }
  const text = (result.stdout || '').trim();
  if (!parseJson) return text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export async function getElevenLabsUser({ executable = null } = {}) {
  return runElevenLabs(['user', 'get', '--format', 'json'], {
    executable,
    timeoutMs: 20_000,
  });
}

export async function startElevenLabsLogin({ executable = null } = {}) {
  // Browser OAuth; may block until the user finishes.
  return runElevenLabs(['auth', 'login'], {
    executable,
    timeoutMs: 300_000,
    parseJson: false,
  });
}

export async function listElevenLabsVoices({ executable = null } = {}) {
  const raw = await runElevenLabs(['voices', 'search', '--format', 'json'], {
    executable,
    timeoutMs: 30_000,
  });
  const list = Array.isArray(raw)
    ? raw
    : (Array.isArray(raw?.voices) ? raw.voices : (Array.isArray(raw?.data) ? raw.data : []));
  return list.map((v) => ({
    id: String(v.voice_id || v.voiceId || v.id || ''),
    name: String(v.name || v.voice_id || v.id || 'Voice'),
  })).filter((v) => v.id);
}

/**
 * Build argv for a generation mode. Always writes `--output` (no live playback).
 * Speech uses `text-to-speech convert` when a voice is set (full settings);
 * otherwise falls back to `say` for a quick default-voice run.
 * @returns {{ argv: string[], outputPath: string, fingerprint: object }}
 */
export function buildGenerateArgv({
  mode = 'speech',
  text = '',
  prompt = '',
  voiceId = '',
  model = '',
  outputFormat = '',
  outputPath,
  durationSeconds = null,
  forceInstrumental = false,
  loop = false,
  promptInfluence = null,
  seed = null,
  languageCode = '',
  stability = null,
  similarityBoost = null,
  style = null,
  speed = null,
  dialogueLines = null,
  sourceAudioPath = '',
  removeBackgroundNoise = false,
}) {
  if (!outputPath || typeof outputPath !== 'string') {
    throw new ElevenLabsCliError('INVALID_OUTPUT', 'outputPath is required');
  }
  const m = ELEVENLABS_MODES.includes(mode) ? mode : 'speech';
  if (m === 'dialogue') {
    return buildDialogueArgv({
      dialogueLines,
      model,
      outputFormat,
      outputPath,
      seed,
      languageCode,
    });
  }
  if (m === 'sts') {
    return buildStsArgv({
      voiceId,
      sourceAudioPath,
      model,
      outputFormat,
      outputPath,
      seed,
      removeBackgroundNoise,
    });
  }
  if (m === 'isolation') {
    return buildIsolationArgv({ sourceAudioPath, outputPath });
  }
  if (m === 'speech') {
    const body = String(text || '').trim();
    if (!body) throw new ElevenLabsCliError('INVALID_PROMPT', 'Speech text is required');
    if (body.length > 5000) {
      throw new ElevenLabsCliError('INVALID_PROMPT', 'Speech text must be 5000 characters or fewer');
    }
    const vid = String(voiceId || '').trim();
    if (vid) {
      const argv = [
        'text-to-speech',
        'convert',
        '--text',
        body,
        '--voice-id',
        vid,
        '--output',
        outputPath,
      ];
      if (model) argv.push('--model-id', String(model));
      if (outputFormat) argv.push('--output-format', String(outputFormat));
      if (languageCode) argv.push('--language-code', String(languageCode));
      if (seed != null && seed !== '' && Number.isFinite(Number(seed))) {
        argv.push('--seed', String(Number(seed)));
      }
      pushVoiceSetting(argv, 'stability', stability);
      pushVoiceSetting(argv, 'similarity-boost', similarityBoost);
      pushVoiceSetting(argv, 'style', style);
      pushVoiceSetting(argv, 'speed', speed);
      return {
        argv,
        outputPath,
        fingerprint: {
          mode: m,
          engine: 'text-to-speech',
          text: body,
          voiceId: vid,
          model: model || null,
          outputFormat: outputFormat || null,
          languageCode: languageCode || null,
          seed: seed === '' || seed == null ? null : Number(seed),
          stability: numOrNull(stability),
          similarityBoost: numOrNull(similarityBoost),
          style: numOrNull(style),
          speed: numOrNull(speed),
        },
      };
    }
    const argv = ['say', body, '--output', outputPath];
    if (model) argv.push('--model', String(model));
    if (outputFormat) argv.push('--output-format', String(outputFormat));
    return {
      argv,
      outputPath,
      fingerprint: {
        mode: m,
        engine: 'say',
        text: body,
        voiceId: null,
        model: model || null,
        outputFormat: outputFormat || null,
      },
    };
  }
  if (m === 'music') {
    const body = String(prompt || text || '').trim();
    if (!body) throw new ElevenLabsCliError('INVALID_PROMPT', 'Music prompt is required');
    // CLI 1.17 marks deprecated music_prompt fields required when flags are used.
    // --json with prompt is the request the compose API accepts.
    const request = { prompt: body };
    if (durationSeconds != null && Number.isFinite(Number(durationSeconds))) {
      request.music_length_ms = Math.round(Number(durationSeconds) * 1000);
    }
    if (model) request.model_id = String(model);
    if (forceInstrumental) request.force_instrumental = true;
    const argv = ['music', 'compose', '--json', JSON.stringify(request), '--output', outputPath];
    if (outputFormat) argv.push('--output-format', String(outputFormat));
    return {
      argv,
      outputPath,
      fingerprint: {
        mode: m,
        prompt: body,
        durationSeconds: durationSeconds ?? null,
        model: model || null,
        outputFormat: outputFormat || null,
        forceInstrumental: Boolean(forceInstrumental),
        seed: null,
      },
    };
  }
  if (m !== 'sfx') {
    throw new ElevenLabsCliError('INVALID_MODE', `Unsupported ElevenLabs mode: ${m}`);
  }
  // sfx
  const body = String(prompt || text || '').trim();
  if (!body) throw new ElevenLabsCliError('INVALID_PROMPT', 'Sound-effect prompt is required');
  const argv = [
    'text-to-sound-effects',
    'convert',
    '--text',
    body,
    '--output',
    outputPath,
  ];
  if (durationSeconds != null && Number.isFinite(Number(durationSeconds))) {
    argv.push('--duration-seconds', String(Number(durationSeconds)));
  }
  if (model) argv.push('--model-id', String(model));
  if (outputFormat) argv.push('--output-format', String(outputFormat));
  if (loop) argv.push('--loop', 'true');
  if (promptInfluence != null && promptInfluence !== '' && Number.isFinite(Number(promptInfluence))) {
    argv.push('--prompt-influence', String(Number(promptInfluence)));
  }
  return {
    argv,
    outputPath,
    fingerprint: {
      mode: m,
      prompt: body,
      durationSeconds: durationSeconds ?? null,
      model: model || null,
      outputFormat: outputFormat || null,
      loop: Boolean(loop),
      promptInfluence: numOrNull(promptInfluence),
    },
  };
}

function normalizeDialogueInputs(dialogueLines) {
  const lines = Array.isArray(dialogueLines) ? dialogueLines : [];
  const inputs = [];
  for (const line of lines) {
    const text = String(line?.text || '').trim();
    const voiceId = String(line?.voiceId || line?.voice_id || '').trim();
    if (!text && !voiceId) continue;
    if (!text || !voiceId) {
      throw new ElevenLabsCliError(
        'INVALID_DIALOGUE',
        'Each dialogue line needs both text and a voice',
      );
    }
    inputs.push({ text, voice_id: voiceId });
  }
  if (!inputs.length) {
    throw new ElevenLabsCliError('INVALID_DIALOGUE', 'At least one dialogue line is required');
  }
  const uniqueVoices = new Set(inputs.map((i) => i.voice_id));
  if (uniqueVoices.size > MAX_DIALOGUE_VOICES) {
    throw new ElevenLabsCliError(
      'INVALID_DIALOGUE',
      `Dialogue supports at most ${MAX_DIALOGUE_VOICES} unique voices`,
    );
  }
  const totalChars = inputs.reduce((sum, i) => sum + i.text.length, 0);
  if (totalChars > 5000) {
    throw new ElevenLabsCliError(
      'INVALID_DIALOGUE',
      'Dialogue text must be 5000 characters or fewer across all lines',
    );
  }
  return inputs;
}

function buildDialogueArgv({
  dialogueLines,
  model,
  outputFormat,
  outputPath,
  seed,
  languageCode,
}) {
  const inputs = normalizeDialogueInputs(dialogueLines);
  const argv = [
    'text-to-dialogue',
    'convert',
    '--inputs',
    JSON.stringify(inputs),
    '--output',
    outputPath,
  ];
  if (model) argv.push('--model-id', String(model));
  if (outputFormat) argv.push('--output-format', String(outputFormat));
  if (languageCode) argv.push('--language-code', String(languageCode));
  if (seed != null && seed !== '' && Number.isFinite(Number(seed))) {
    argv.push('--seed', String(Number(seed)));
  }
  return {
    argv,
    outputPath,
    fingerprint: {
      mode: 'dialogue',
      inputs,
      lineCount: inputs.length,
      voiceCount: new Set(inputs.map((i) => i.voice_id)).size,
      model: model || null,
      outputFormat: outputFormat || null,
      languageCode: languageCode || null,
      seed: seed === '' || seed == null ? null : Number(seed),
      text: inputs.map((i) => i.text).join('\n'),
    },
  };
}

function requireSourceAudioPath(sourceAudioPath) {
  const audio = String(sourceAudioPath || '').trim();
  if (!audio) {
    throw new ElevenLabsCliError(
      'INVALID_SOURCE',
      'Source audio is required (upload a file or pick a Sounds/ asset)',
    );
  }
  return audio;
}

function buildStsArgv({
  voiceId,
  sourceAudioPath,
  model,
  outputFormat,
  outputPath,
  seed,
  removeBackgroundNoise,
}) {
  const vid = String(voiceId || '').trim();
  if (!vid) {
    throw new ElevenLabsCliError('INVALID_VOICE', 'Speech-to-speech requires a target voice');
  }
  const audio = requireSourceAudioPath(sourceAudioPath);
  const argv = [
    'speech-to-speech',
    'convert',
    '--voice-id',
    vid,
    '--audio',
    audio,
    '--output',
    outputPath,
  ];
  if (model) argv.push('--model-id', String(model));
  if (outputFormat) argv.push('--output-format', String(outputFormat));
  if (removeBackgroundNoise) argv.push('--remove-background-noise', 'true');
  if (seed != null && seed !== '' && Number.isFinite(Number(seed))) {
    argv.push('--seed', String(Number(seed)));
  }
  return {
    argv,
    outputPath,
    fingerprint: {
      mode: 'sts',
      voiceId: vid,
      sourceAudioPath: audio,
      model: model || null,
      outputFormat: outputFormat || null,
      removeBackgroundNoise: Boolean(removeBackgroundNoise),
      seed: seed === '' || seed == null ? null : Number(seed),
    },
  };
}

function buildIsolationArgv({ sourceAudioPath, outputPath }) {
  const audio = requireSourceAudioPath(sourceAudioPath);
  const argv = [
    'audio-isolation',
    'convert',
    '--audio',
    audio,
    '--output',
    outputPath,
  ];
  return {
    argv,
    outputPath,
    fingerprint: {
      mode: 'isolation',
      sourceAudioPath: audio,
    },
  };
}

export const DEFAULT_STT_MODEL = 'scribe_v2';

/**
 * Speech-to-text on a staging audio file (JSON result, no audio output).
 * @returns {{ argv: string[], fingerprint: object }}
 */
export function buildSttArgv({
  sourceAudioPath = '',
  modelId = DEFAULT_STT_MODEL,
} = {}) {
  const audio = requireSourceAudioPath(sourceAudioPath);
  const model = String(modelId || DEFAULT_STT_MODEL).trim() || DEFAULT_STT_MODEL;
  return {
    argv: [
      'speech-to-text',
      'convert',
      '--file',
      audio,
      '--model-id',
      model,
      '--format',
      'json',
    ],
    fingerprint: {
      tool: 'stt',
      sourceAudioPath: audio,
      modelId: model,
    },
  };
}

/**
 * Forced alignment of staging audio to text (JSON result).
 * @returns {{ argv: string[], fingerprint: object }}
 */
export function buildAlignArgv({
  sourceAudioPath = '',
  text = '',
} = {}) {
  const audio = requireSourceAudioPath(sourceAudioPath);
  const body = String(text || '').trim();
  if (!body) {
    throw new ElevenLabsCliError('INVALID_ALIGN_TEXT', 'Alignment text is required');
  }
  return {
    argv: [
      'forced-alignment',
      'create',
      '--file',
      audio,
      '--text',
      body,
      '--format',
      'json',
    ],
    fingerprint: {
      tool: 'align',
      sourceAudioPath: audio,
      text: body,
    },
  };
}

/** Proxy credits for STT / align tools. */
export function estimateToolProxyCredits(tool = 'stt') {
  if (tool === 'align') return 3;
  return 5;
}

function numOrNull(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * CLI 1.17 exits 3 for both sign-in failures and local request validation.
 * A 400 / validationError never reached a paid generate.
 */
export function classifyElevenLabsCliFailure(exitCode, message) {
  const text = String(message || '');
  if (
    /validationError/i.test(text)
    || /required inputs are missing/i.test(text)
    || /"code"\s*:\s*400/.test(text)
  ) {
    return 'INVALID_ARGV';
  }
  if (exitCode === 3) return 'AUTH_FAILED';
  return 'CLI_FAILED';
}

function pushVoiceSetting(argv, key, value) {
  const n = numOrNull(value);
  if (n == null) return;
  argv.push(`--voice-settings.${key}`, String(n));
}

function spawnCapture(command, args, { timeoutMs = 30_000, cwd, env } = {}) {
  const { spawnExe, spawnArgs, shell } = resolveSpawn(command, args);
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const child = spawn(spawnExe, spawnArgs, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env,
      windowsHide: true,
      shell,
    });
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* ignore */ }
      if (settled) return;
      settled = true;
      reject(new ElevenLabsCliError('TIMEOUT', `Timed out after ${timeoutMs}ms`, {
        command: spawnExe,
        args: spawnArgs,
      }));
    }, timeoutMs);
    child.stdout?.on('data', (buf) => { stdout += String(buf); });
    child.stderr?.on('data', (buf) => { stderr += String(buf); });
    child.on('error', (err) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(new ElevenLabsCliError('SPAWN_FAILED', err.message, {
        command: spawnExe,
        args: spawnArgs,
      }));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      resolve({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}
