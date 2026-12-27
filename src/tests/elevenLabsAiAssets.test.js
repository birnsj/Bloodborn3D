/**
 * ElevenLabs Sound Generation — argv builders, spend gate, catalog, Sounds/.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_CATEGORIES,
  AI_PROVIDERS,
  getAiProvider,
} from '../editor/aiAssets/providers.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { CANONICAL_KIND_ROOTS } from '../assets/assetDiskLayout.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import {
  clearElevenLabsSessionState,
  createElevenLabsEstimate,
  approveAndGenerateElevenLabs,
} from '../dev/elevenlabs/elevenLabsSession.js';
import {
  ElevenLabsCliError,
  buildAlignArgv,
  buildGenerateArgv,
  buildSttArgv,
  classifyElevenLabsCliFailure,
  estimateToolProxyCredits,
} from '../dev/elevenlabs/elevenLabsCli.js';
import {
  createElevenLabsToolEstimate,
  approveAndRunElevenLabsTool,
} from '../dev/elevenlabs/elevenLabsSession.js';
import {
  ELEVENLABS_MODES,
  ELEVENLABS_MODE_OPTIONS,
  estimateProxyCredits,
} from '../providers/elevenlabs/elevenLabsModels.js';
import { validateTrimRegion } from '../ui/audioWav.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

afterEach(() => {
  clearElevenLabsSessionState();
});

describe('ElevenLabs provider catalog', () => {
  it('registers Sound Generation / ElevenLabs as available', () => {
    expect(AI_PROVIDER_CATEGORIES.map((c) => c.id)).toEqual(['wizards', 'image', 'mesh', 'sound']);
    expect(getAiProvider('elevenlabs')?.status).toBe('available');
    expect(getAiProvider('elevenlabs')?.category).toBe('sound');
    expect(AI_PROVIDERS.some((p) => p.id === 'elevenlabs')).toBe(true);
  });

  it('maps audio kind to Sounds/ and lists Sounds in sample folders', () => {
    expect(folderForKind(ASSET_KINDS.audio)).toBe('Project Content/Sounds');
    expect(CANONICAL_KIND_ROOTS.audio).toBe('Sounds');
    expect(CANONICAL_KIND_ROOTS.sounds).toBe('Sounds');
    expect(ASSET_FOLDERS).toContain('Project Content/Sounds');
    expect(ASSET_FOLDERS).not.toContain('Audio');
  });

  it('exposes six generation modes including dialogue, sts, isolation', () => {
    expect(ELEVENLABS_MODES).toEqual([
      'speech', 'music', 'sfx', 'dialogue', 'sts', 'isolation',
    ]);
    expect(ELEVENLABS_MODE_OPTIONS).toHaveLength(6);
    expect(ELEVENLABS_MODE_OPTIONS.map((m) => m.id)).toEqual([...ELEVENLABS_MODES]);
  });
});

describe('ElevenLabs argv builders', () => {
  const out = path.join(os.tmpdir(), 'bb-el-test.mp3');
  const src = path.join(os.tmpdir(), 'bb-el-source.wav');

  it('builds speech text-to-speech argv when a voice is set', () => {
    const built = buildGenerateArgv({
      mode: 'speech',
      text: 'Hello world',
      voiceId: 'voice_1',
      model: 'eleven_turbo_v2_5',
      outputFormat: 'mp3_44100_128',
      stability: 0.4,
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['text-to-speech', 'convert']);
    expect(built.argv).toContain('--text');
    expect(built.argv).toContain('Hello world');
    expect(built.argv).toContain('--voice-id');
    expect(built.argv).toContain('voice_1');
    expect(built.argv).toContain('--model-id');
    expect(built.argv).toContain('--output-format');
    expect(built.argv).toContain('--voice-settings.stability');
    expect(built.argv).toContain('--output');
    expect(built.argv).toContain(out);
  });

  it('sends numeric optional settings from the scrub fields, including a real 0, and leaves blank ones out', () => {
    const sent = buildGenerateArgv({
      mode: 'speech',
      text: 'Hello world',
      voiceId: 'voice_1',
      style: 0,
      seed: 0,
      speed: 1,
      stability: '',
      similarityBoost: '',
      outputPath: out,
    });
    const at = (flag) => sent.argv[sent.argv.indexOf(flag) + 1];
    expect(at('--voice-settings.style')).toBe('0');
    expect(at('--voice-settings.speed')).toBe('1');
    expect(at('--seed')).toBe('0');
    expect(sent.argv).not.toContain('--voice-settings.stability');
    expect(sent.argv).not.toContain('--voice-settings.similarity-boost');
    expect(sent.fingerprint).toMatchObject({ style: 0, speed: 1, seed: 0, stability: null, similarityBoost: null });
  });

  it('falls back to say when no voice is set', () => {
    const built = buildGenerateArgv({
      mode: 'speech',
      text: 'Hello world',
      outputPath: out,
    });
    expect(built.argv[0]).toBe('say');
    expect(built.argv).toContain('Hello world');
    expect(built.argv).toContain('--output');
  });

  it('builds music compose argv as a JSON prompt body', () => {
    const built = buildGenerateArgv({
      mode: 'music',
      prompt: 'soft piano',
      durationSeconds: 20,
      model: 'music_v2',
      forceInstrumental: true,
      seed: 7,
      outputFormat: 'mp3_44100_128',
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['music', 'compose']);
    expect(built.argv).toContain('--json');
    expect(built.argv).not.toContain('--prompt');
    expect(built.argv).not.toContain('--seed');
    const body = JSON.parse(built.argv[built.argv.indexOf('--json') + 1]);
    expect(body).toEqual({
      prompt: 'soft piano',
      music_length_ms: 20000,
      model_id: 'music_v2',
      force_instrumental: true,
    });
    expect(built.argv).toContain('--output-format');
    expect(built.argv).toContain('mp3_44100_128');
    expect(built.fingerprint.seed).toBeNull();
  });

  it('treats ElevenLabs CLI validation errors as bad argv, not a missing login', () => {
    const message = `{
  "error": {
    "code": 400,
    "message": "3 required inputs are missing:\\n  - Required parameter 'music_prompt.negative_global_styles' is missing.",
    "reason": "validationError"
  }
}`;
    expect(classifyElevenLabsCliFailure(3, message)).toBe('INVALID_ARGV');
    expect(classifyElevenLabsCliFailure(3, 'Not authenticated')).toBe('AUTH_FAILED');
    expect(classifyElevenLabsCliFailure(1, 'spawn failed')).toBe('CLI_FAILED');
  });

  it('builds sfx convert argv', () => {
    const built = buildGenerateArgv({
      mode: 'sfx',
      prompt: 'door slam',
      durationSeconds: 3,
      loop: true,
      promptInfluence: 0.5,
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['text-to-sound-effects', 'convert']);
    expect(built.argv).toContain('--text');
    expect(built.argv).toContain('door slam');
    expect(built.argv).toContain('--duration-seconds');
    expect(built.argv).toContain('3');
    expect(built.argv).toContain('--loop');
    expect(built.argv).toContain('--prompt-influence');
  });

  it('builds dialogue argv from lines with voice_id inputs JSON', () => {
    const built = buildGenerateArgv({
      mode: 'dialogue',
      dialogueLines: [
        { text: 'Hello', voiceId: 'v1' },
        { text: 'World', voiceId: 'v2' },
      ],
      model: 'eleven_v3',
      outputFormat: 'mp3_44100_128',
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['text-to-dialogue', 'convert']);
    expect(built.argv).toContain('--inputs');
    const inputsIdx = built.argv.indexOf('--inputs');
    const parsed = JSON.parse(built.argv[inputsIdx + 1]);
    expect(parsed).toEqual([
      { text: 'Hello', voice_id: 'v1' },
      { text: 'World', voice_id: 'v2' },
    ]);
    expect(built.argv).toContain('--model-id');
    expect(built.argv).toContain('--output');
    expect(built.fingerprint.lineCount).toBe(2);
    expect(built.fingerprint.voiceCount).toBe(2);
  });

  it('rejects dialogue without lines or with incomplete lines', () => {
    expect(() => buildGenerateArgv({
      mode: 'dialogue',
      dialogueLines: [],
      outputPath: out,
    })).toThrow(ElevenLabsCliError);

    expect(() => buildGenerateArgv({
      mode: 'dialogue',
      dialogueLines: [{ text: 'hi', voiceId: '' }],
      outputPath: out,
    })).toThrow(/both text and a voice/i);
  });

  it('rejects dialogue with more than 10 unique voices', () => {
    const lines = Array.from({ length: 11 }, (_, i) => ({
      text: `line ${i}`,
      voiceId: `voice_${i}`,
    }));
    expect(() => buildGenerateArgv({
      mode: 'dialogue',
      dialogueLines: lines,
      outputPath: out,
    })).toThrow(/at most 10/i);
  });

  it('builds speech-to-speech argv with source audio and optional noise flag', () => {
    const built = buildGenerateArgv({
      mode: 'sts',
      voiceId: 'target_voice',
      sourceAudioPath: src,
      model: 'eleven_multilingual_v2',
      outputFormat: 'mp3_44100_128',
      removeBackgroundNoise: true,
      seed: 42,
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['speech-to-speech', 'convert']);
    expect(built.argv).toContain('--voice-id');
    expect(built.argv).toContain('target_voice');
    expect(built.argv).toContain('--audio');
    expect(built.argv).toContain(src);
    expect(built.argv).toContain('--remove-background-noise');
    expect(built.argv).toContain('--seed');
    expect(built.argv).toContain('42');
  });

  it('builds audio-isolation argv', () => {
    const built = buildGenerateArgv({
      mode: 'isolation',
      sourceAudioPath: src,
      outputPath: out,
    });
    expect(built.argv.slice(0, 2)).toEqual(['audio-isolation', 'convert']);
    expect(built.argv).toContain('--audio');
    expect(built.argv).toContain(src);
    expect(built.argv).toContain('--output');
  });

  it('rejects STS/isolation without source audio', () => {
    expect(() => buildGenerateArgv({
      mode: 'sts',
      voiceId: 'v1',
      outputPath: out,
    })).toThrow(/source audio/i);

    expect(() => buildGenerateArgv({
      mode: 'isolation',
      outputPath: out,
    })).toThrow(/source audio/i);
  });

  it('rejects empty speech text', () => {
    expect(() => buildGenerateArgv({ mode: 'speech', text: '  ', outputPath: out }))
      .toThrow(ElevenLabsCliError);
  });
});

describe('ElevenLabs estimate proxy + spend gate', () => {
  it('proxy credits scale with speech length', () => {
    expect(estimateProxyCredits({ mode: 'speech', text: 'hi' })).toBe(1);
    expect(estimateProxyCredits({ mode: 'speech', text: 'x'.repeat(250) })).toBe(3);
  });

  it('proxy credits for dialogue, sts, isolation', () => {
    expect(estimateProxyCredits({
      mode: 'dialogue',
      dialogueLines: [{ text: 'x'.repeat(250), voiceId: 'v1' }],
    })).toBe(3);
    expect(estimateProxyCredits({ mode: 'sts' })).toBe(8);
    expect(estimateProxyCredits({ mode: 'isolation' })).toBe(4);
  });

  it('creates an estimate that binds argv', async () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-el-est-'));
    const est = await createElevenLabsEstimate({
      mode: 'speech',
      text: 'Bound estimate',
    }, { stagingRoot: staging });
    expect(est.ok).toBe(true);
    expect(est.estimateId).toMatch(/^est_/);
    expect(est.totalCredits).toBeGreaterThan(0);
    expect(est.proxy).toBe(true);
    expect(est.fingerprint.mode).toBe('speech');
  });

  it('creates dialogue estimate from lines', async () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-el-dlg-'));
    const est = await createElevenLabsEstimate({
      mode: 'dialogue',
      dialogueLines: [
        { text: 'One', voiceId: 'v1' },
        { text: 'Two', voiceId: 'v2' },
      ],
    }, { stagingRoot: staging });
    expect(est.ok).toBe(true);
    expect(est.fingerprint.mode).toBe('dialogue');
    expect(est.fingerprint.lineCount).toBe(2);
  });

  it('requires staged source for sts and isolation estimates', async () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-el-src-'));
    await expect(createElevenLabsEstimate({
      mode: 'sts',
      voiceId: 'v1',
    }, { stagingRoot: staging })).rejects.toMatchObject({ code: 'INVALID_SOURCE' });

    await expect(createElevenLabsEstimate({
      mode: 'isolation',
    }, { stagingRoot: staging })).rejects.toMatchObject({ code: 'INVALID_SOURCE' });
  });

  it('binds sts estimate when source exists in staging', async () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-el-sts-'));
    const rel = 'src_testsource.wav';
    fs.writeFileSync(path.join(staging, rel), Buffer.from('RIFF'));
    const est = await createElevenLabsEstimate({
      mode: 'sts',
      voiceId: 'target',
      sourceStagingRel: rel,
      removeBackgroundNoise: true,
    }, { stagingRoot: staging });
    expect(est.ok).toBe(true);
    expect(est.fingerprint.mode).toBe('sts');
    expect(est.fingerprint.sourceAudioPath).toContain(rel);
    expect(est.fingerprint.removeBackgroundNoise).toBe(true);
  });

  it('requires confirmSpend before generate', async () => {
    await expect(
      approveAndGenerateElevenLabs({ estimateId: 'missing', confirmSpend: false }),
    ).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
  });

  it('rejects unknown estimate even with confirmSpend', async () => {
    await expect(
      approveAndGenerateElevenLabs({ estimateId: 'est_missing', confirmSpend: true }),
    ).rejects.toMatchObject({ code: 'ESTIMATE_NOT_FOUND' });
  });
});

describe('ElevenLabs Result Preview tools', () => {
  const srcAudio = path.join(os.tmpdir(), 'bb-el-tool-source.wav');

  it('validates trim regions', () => {
    expect(validateTrimRegion(0, 1, 2).ok).toBe(true);
    expect(validateTrimRegion(1, 1.01, 2).ok).toBe(false);
    expect(validateTrimRegion(-1, 1, 2).ok).toBe(false);
    expect(validateTrimRegion(0, 3, 2).ok).toBe(false);
  });

  it('builds speech-to-text argv', () => {
    const built = buildSttArgv({ sourceAudioPath: srcAudio, modelId: 'scribe_v2' });
    expect(built.argv.slice(0, 2)).toEqual(['speech-to-text', 'convert']);
    expect(built.argv).toContain('--file');
    expect(built.argv).toContain(srcAudio);
    expect(built.argv).toContain('--model-id');
    expect(built.argv).toContain('scribe_v2');
    expect(built.fingerprint.tool).toBe('stt');
  });

  it('builds forced-alignment argv', () => {
    const built = buildAlignArgv({
      sourceAudioPath: srcAudio,
      text: 'Hello homestead',
    });
    expect(built.argv.slice(0, 2)).toEqual(['forced-alignment', 'create']);
    expect(built.argv).toContain('--file');
    expect(built.argv).toContain('--text');
    expect(built.argv).toContain('Hello homestead');
    expect(built.fingerprint.tool).toBe('align');
  });

  it('rejects align without text', () => {
    expect(() => buildAlignArgv({ sourceAudioPath: srcAudio, text: '  ' }))
      .toThrow(/Alignment text/i);
  });

  it('tool proxy credits and estimate require staging', async () => {
    expect(estimateToolProxyCredits('stt')).toBe(5);
    expect(estimateToolProxyCredits('align')).toBe(3);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-el-tool-'));
    await expect(createElevenLabsToolEstimate({
      tool: 'stt',
    }, { stagingRoot: staging })).rejects.toMatchObject({ code: 'INVALID_SOURCE' });

    const rel = 'src_tool.wav';
    fs.writeFileSync(path.join(staging, rel), Buffer.from('RIFF'));
    const est = await createElevenLabsToolEstimate({
      tool: 'stt',
      sourceStagingRel: rel,
    }, { stagingRoot: staging });
    expect(est.ok).toBe(true);
    expect(est.tool).toBe('stt');
    expect(est.estimateId).toMatch(/^est_/);
  });

  it('tool run requires confirmSpend', async () => {
    await expect(
      approveAndRunElevenLabsTool({ estimateId: 'missing', confirmSpend: false }),
    ).rejects.toMatchObject({ code: 'APPROVAL_REQUIRED' });
  });
});

describe('ElevenLabs localhost API gate', () => {
  it('plugin source includes isLocalDevHost gate and source actions', () => {
    const pluginPath = path.resolve(HERE, '../../vite-plugins/elevenLabsApi.js');
    const src = fs.readFileSync(pluginPath, 'utf8');
    expect(src).toMatch(/isLocalDevHost\(req\)/);
    expect(src).toMatch(/LOCALHOST_ONLY/);
    expect(src).toMatch(/confirmSpend/);
    expect(src).toMatch(/upload-source/);
    expect(src).toMatch(/stage-from-asset/);
    expect(src).toMatch(/replace-staging/);
    expect(src).toMatch(/tool-estimate/);
    expect(src).toMatch(/tool-run/);
    expect(src).toMatch(/Project Content\/Sounds/);
  });

  it('client exposes upload and stage-from-asset helpers', () => {
    const clientPath = path.resolve(HERE, '../io/elevenLabsClient.js');
    const src = fs.readFileSync(clientPath, 'utf8');
    expect(src).toMatch(/uploadElevenLabsSource/);
    expect(src).toMatch(/stageElevenLabsSourceFromAsset/);
    expect(src).toMatch(/replaceElevenLabsStaging/);
    expect(src).toMatch(/estimateElevenLabsTool/);
    expect(src).toMatch(/upload-source/);
    expect(src).toMatch(/stage-from-asset/);
    expect(src).toMatch(/replace-staging/);
  });

  it('controls bind Sounds/ audio assets as STS/Isolation source options', () => {
    const controlsPath = path.resolve(HERE, '../editor/elevenlabs/ElevenLabsControls.jsx');
    const src = fs.readFileSync(controlsPath, 'utf8');
    expect(src).toMatch(/kind === 'audio'/);
    expect(src).toMatch(/From Sounds/);
    expect(src).toMatch(/elevenLabsStageFromAsset/);
    expect(src).toMatch(/elevenLabsUploadSourceFile/);
    expect(src).toMatch(/dialogue/);
    expect(src).toMatch(/isolation/);
  });

  it('results pane wires preview tools and STT/Align', () => {
    const resultsPath = path.resolve(HERE, '../editor/elevenlabs/ElevenLabsResults.jsx');
    const src = fs.readFileSync(resultsPath, 'utf8');
    expect(src).toMatch(/ElevenLabsAudioPreview/);
    expect(src).toMatch(/Apply Trim/);
    expect(src).toMatch(/Transcribe/);
    expect(src).toMatch(/Align/);
    expect(src).toMatch(/elevenLabsApplyTrim/);
    expect(src).toMatch(/elevenLabsTranscribe/);
    expect(src).toMatch(/elevenLabsAlign/);
  });
});
