import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PARTICLE_FX_OPENART_PRESET_GROUPS,
  PARTICLE_FX_PROMPT_CATEGORIES,
  PARTICLE_FX_PROMPT_PRESETS,
  composeParticleFxPromptPreset,
  getParticleFxPromptPreset,
  parseParticleFxPromptPresetChoice,
  particleFxPromptPresetChoiceValue,
  particleFxPromptPresetChoices,
  particleFxPromptPresetsByCategory,
} from '../particles/particleFxPromptPresets.js';
import {
  OPENART_BLACK_AND_WHITE_CONSTRAINT,
  particleOpenArtLoopConstraint,
} from '../particles/particleOpenArtJobs.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('particle FX prompt presets', () => {
  it('ships 60 categorized effects with hint, prompt, type, and loop defaults', () => {
    expect(PARTICLE_FX_PROMPT_PRESETS).toHaveLength(60);
    expect(PARTICLE_FX_PROMPT_CATEGORIES).toEqual([
      'Fire',
      'Smoke and Gas',
      'Combat',
      'Magic',
      'Environment',
    ]);
    const ids = new Set();
    for (const category of PARTICLE_FX_PROMPT_CATEGORIES) {
      const rows = particleFxPromptPresetsByCategory(category);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.category).toBe(category);
        expect(row.id).toBeTruthy();
        expect(ids.has(row.id)).toBe(false);
        ids.add(row.id);
        expect(row.label).toBeTruthy();
        expect(row.hint).toBeTruthy();
        expect(row.prompt).toBeTruthy();
        expect(row.prompt).toContain('isolated on transparency');
        expect(row.prompt).not.toContain('isolated on black');
        expect(row.includeEmitters || row.includeFlipbooks).toBe(true);
        expect(typeof row.emitterLoop).toBe('boolean');
        expect(typeof row.flipbookLoop).toBe('boolean');
      }
    }
    expect(getParticleFxPromptPreset('fireball_cast')?.includeFlipbooks).toBe(true);
    expect(getParticleFxPromptPreset('healing_aura')?.includeFlipbooks).toBe(false);
    expect(getParticleFxPromptPreset('explosion')?.emitterLoop).toBe(false);
    expect(getParticleFxPromptPreset('explosion')?.flipbookLoop).toBe(false);
    expect(getParticleFxPromptPreset('missing')).toBeNull();
    expect(PARTICLE_FX_OPENART_PRESET_GROUPS.map((row) => row.label)).toEqual([
      'Emitter sprite sheets',
      'Flipbook prompts',
    ]);
    const choices = particleFxPromptPresetChoices();
    expect(choices[0].label).toBe('Emitter sprite sheets · Fire');
    expect(choices.some((row) => row.label === 'Flipbook prompts · Magic')).toBe(true);
    expect(parseParticleFxPromptPresetChoice(
      particleFxPromptPresetChoiceValue('emitter', 'healing_aura'),
    )?.kind).toBe('emitter');
    expect(parseParticleFxPromptPresetChoice(
      particleFxPromptPresetChoiceValue('flipbook', 'fireball_cast'),
    )?.preset.label).toBe('Fireball Cast');
    expect(parseParticleFxPromptPresetChoice('healing_aura')).toBeNull();
  });

  it('adds loop or one-shot wording from the current Loop boxes', () => {
    const fireball = getParticleFxPromptPreset('fireball_cast');
    const looping = composeParticleFxPromptPreset(fireball);
    expect(looping.hint).toContain('emitter looping');
    expect(looping.hint).toContain('flipbook looping');
    expect(fireball.openArtKind).toBe('flipbook');
    expect(looping.prompt).toContain(fireball.prompt);
    expect(looping.prompt).toContain(particleOpenArtLoopConstraint('flipbook', true));
    expect(looping.prompt).not.toContain(particleOpenArtLoopConstraint('sprite', true));

    const once = composeParticleFxPromptPreset(fireball, {
      includeEmitters: true,
      includeFlipbooks: true,
      emitterLoop: false,
      flipbookLoop: false,
    });
    expect(once.hint).toContain('emitter burst');
    expect(once.hint).toContain('flipbook one-shot');
    expect(once.prompt).toContain(particleOpenArtLoopConstraint('flipbook', false));
    expect(once.prompt).not.toContain(particleOpenArtLoopConstraint('flipbook', true));

    const emitterKind = composeParticleFxPromptPreset(fireball, {
      includeEmitters: true,
      includeFlipbooks: true,
      openArtKind: 'emitter',
      emitterLoop: true,
    });
    expect(emitterKind.prompt).toContain('Random variations of this sprite');
    expect(emitterKind.prompt).not.toContain(particleOpenArtLoopConstraint('sprite', true));
    expect(emitterKind.prompt).not.toContain(particleOpenArtLoopConstraint('flipbook', true));

    const spriteOnly = composeParticleFxPromptPreset(getParticleFxPromptPreset('rain'), {
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: true,
    });
    expect(getParticleFxPromptPreset('rain').openArtKind).toBe('emitter');
    expect(spriteOnly.prompt).toContain('Random variations of this sprite');
    expect(spriteOnly.prompt).not.toContain(particleOpenArtLoopConstraint('sprite', true));
    expect(spriteOnly.prompt).not.toContain('Seamless looping animation');

    const mono = composeParticleFxPromptPreset(getParticleFxPromptPreset('rain'), {
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: true,
      blackAndWhite: true,
    });
    expect(mono.prompt).toContain(OPENART_BLACK_AND_WHITE_CONSTRAINT);
    expect(spriteOnly.prompt).not.toContain(OPENART_BLACK_AND_WHITE_CONSTRAINT);

    const blue = getParticleFxPromptPreset('magical_blue_flame') || getParticleFxPromptPreset('blue_flame');
    const calmBlue = composeParticleFxPromptPreset(
      blue || getParticleFxPromptPreset('fireball_cast'),
      { openArtKind: 'flipbook', chaos: 10, size: 90 },
    );
    if (blue) {
      expect(calmBlue.prompt).toContain('calm flicker');
      expect(calmBlue.prompt).not.toContain('chaotic flicker');
      expect(calmBlue.prompt).not.toContain('wild flicker');
      expect(calmBlue.prompt).toContain('Draw the effect large in each cell');
    }

    const wildBlue = composeParticleFxPromptPreset(
      blue || getParticleFxPromptPreset('fireball_cast'),
      { openArtKind: 'flipbook', chaos: 200, size: 60 },
    );
    if (blue) {
      expect(wildBlue.prompt).toContain('wild flicker');
      expect(wildBlue.prompt).toContain('The motion is wild');
    }
  });

  it('wires an OpenArt dropdown that fills only the OpenArt prompt', () => {
    const strip = read('../editor/particles/ParticleAiGenerateStrip.jsx');
    expect(strip).toContain('particle.fxPromptPreset');
    expect(strip).toContain('FX preset');
    expect(strip).toContain('particleFxPromptPresetChoices');
    expect(strip).toContain('composeParticleFxPromptPreset');
    expect(strip).not.toContain('setRandomPrompt(next.hint)');
    expect(strip).toContain('setOpenArtPrompt(next.prompt)');
    expect(strip).not.toContain('setOpenArtEmitterLoop');
    expect(strip).toContain('setOpenArtFlipbookLoop(choice.preset.flipbookLoop)');
    expect(strip).toContain('setOpenArtKind(choice.kind)');
    expect(strip).not.toContain('openArtEmitterLoop');
    expect(strip).toContain('openArtFlipbookLoop');
    const openArtAt = strip.indexOf('bb-particle-ai__group-label">OpenArt');
    const presetAt = strip.indexOf('particle.fxPromptPreset');
    const randomAt = strip.indexOf('bb-particle-ai__group-label">Random generate');
    expect(openArtAt).toBeGreaterThan(randomAt);
    expect(presetAt).toBeGreaterThan(openArtAt);
    const catalog = read('../particles/particleFxPromptPresets.js');
    expect(catalog).toContain("category: 'Magic'");
    expect(catalog).toContain('Fireball Cast');
    expect(catalog).toContain('Emitter sprite sheets');
    expect(catalog).toContain('Flipbook prompts');
  });
});
