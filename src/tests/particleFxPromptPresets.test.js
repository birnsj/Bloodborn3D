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
      'Emitters',
      'Flipbook',
    ]);
    const emitterChoices = particleFxPromptPresetChoices('emitter');
    const flipbookChoices = particleFxPromptPresetChoices('flipbook');
    expect(emitterChoices[0].label).toBe('Fire');
    expect(emitterChoices.every((row) => row.kind === 'emitter')).toBe(true);
    expect(flipbookChoices.some((row) => row.label === 'Magic' && row.kind === 'flipbook')).toBe(true);
    expect(getParticleFxPromptPreset('campfire')?.emitterPrompt).toContain(
      'Make a lot of variations of this particle sprite on one sheet',
    );
    expect(getParticleFxPromptPreset('campfire')?.emitterPrompt).toContain(
      'Draw stills, not animation frames',
    );
    expect(getParticleFxPromptPreset('campfire')?.flipbookPrompt).toContain(
      'Animate this as one continuous game particle flipbook',
    );
    expect(getParticleFxPromptPreset('floating_embers')?.prompt).toContain('no flame');
    expect(getParticleFxPromptPreset('floating_embers')?.prompt).toContain('no campfire');
    expect(getParticleFxPromptPreset('floating_embers')?.emitterPrompt).toContain('One tiny glowing orange ember speck');
    expect(getParticleFxPromptPreset('floating_embers')?.emitterPrompt).toContain('no flame');
    expect(getParticleFxPromptPreset('floating_embers')?.flipbookPrompt).toContain('no flame');
    expect(getParticleFxPromptPreset('floating_embers')?.flipbookPrompt).toContain('no fire pit');
    expect(getParticleFxPromptPreset('floating_embers')?.flipbookPrompt).not.toContain('base');
    expect(getParticleFxPromptPreset('metal_sparks')?.prompt).toContain('no flame');
    expect(getParticleFxPromptPreset('falling_ash')?.prompt).toContain('no campfire');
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
    expect(emitterKind.prompt).toContain('Make a lot of variations of this particle sprite on one sheet');
    expect(emitterKind.prompt).toContain('Draw stills, not animation frames');
    expect(emitterKind.prompt).not.toContain(particleOpenArtLoopConstraint('sprite', true));
    expect(emitterKind.prompt).not.toContain(particleOpenArtLoopConstraint('flipbook', true));

    const spriteOnly = composeParticleFxPromptPreset(getParticleFxPromptPreset('rain'), {
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: true,
    });
    expect(getParticleFxPromptPreset('rain').openArtKind).toBe('emitter');
    expect(spriteOnly.prompt).toContain('Make a lot of variations of this particle sprite on one sheet');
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
    expect(spriteOnly.prompt).not.toContain('Pixel art style');

    const pixelRain = composeParticleFxPromptPreset(getParticleFxPromptPreset('rain'), {
      includeEmitters: true,
      includeFlipbooks: false,
      emitterLoop: true,
      style: 'pixel',
    });
    expect(pixelRain.prompt).toContain('Pixel art style.');
    expect(pixelRain.hint).toBe(spriteOnly.hint);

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

    const emberStills = composeParticleFxPromptPreset(getParticleFxPromptPreset('floating_embers'), {
      openArtKind: 'emitter',
      includeEmitters: true,
      includeFlipbooks: false,
    });
    expect(emberStills.prompt).toContain('One tiny glowing orange ember speck');
    expect(emberStills.prompt).toContain('no flame');
    expect(emberStills.prompt).not.toContain('tongues');

    const emberSheet = composeParticleFxPromptPreset(getParticleFxPromptPreset('floating_embers'), {
      openArtKind: 'flipbook',
      includeEmitters: false,
      includeFlipbooks: true,
    });
    expect(emberSheet.prompt).toContain('Many tiny glowing orange embers');
    expect(emberSheet.prompt).toContain('no flame');
    expect(emberSheet.prompt).toContain('no campfire');
    expect(emberSheet.prompt).toContain('Same subject and placement in every cell');
    expect(emberSheet.prompt).not.toContain('Same subject and base');
    expect(emberSheet.prompt).not.toContain('tongues');
    expect(emberSheet.prompt.split('Many tiny glowing orange embers').length - 1).toBe(1);
    expect(emberStills.hint).toContain('floating embers orange slow');
    expect(emberStills.hint).toContain('emitter looping');
    expect(emberSheet.hint).toContain('flipbook looping');
  });

  it('wires Emitters and Flipbook dropdowns that fill Random generate and OpenArt', () => {
    const strip = read('../editor/particles/ParticleAiGenerateStrip.jsx');
    expect(strip).toContain('particle.fxPromptPreset');
    expect(strip).toContain('particle.fxFlipbookPreset');
    expect(strip).toContain('<span>Emitters</span>');
    expect(strip).toContain('<span>Flipbook</span>');
    expect(strip).not.toContain('FX preset');
    expect(strip).toContain("particleFxPromptPresetChoices('emitter')");
    expect(strip).toContain("particleFxPromptPresetChoices('flipbook')");
    expect(strip).toContain('composeParticleFxPromptPreset');
    expect(strip).toContain('setRandomPrompt(next.hint)');
    expect(strip).toContain('applyFxPresetKind(kind, choice.preset, { fillRandom: true })');
    expect(strip).toContain('setOpenArtPrompt(next.prompt)');
    expect(strip).toContain('setIncludeEmitters(!isFlipbook)');
    expect(strip).toContain('setIncludeFlipbooks(isFlipbook)');
    expect(strip).not.toContain('setOpenArtEmitterLoop');
    expect(strip).toContain('setOpenArtFlipbookLoop(preset.flipbookLoop)');
    expect(strip).toContain('setOpenArtKind(kind)');
    expect(strip).not.toContain('openArtEmitterLoop');
    expect(strip).toContain('openArtFlipbookLoop');
    const generateAt = strip.indexOf('title="Generate"');
    const presetAt = strip.indexOf('particle.fxPromptPreset');
    const flipbookAt = strip.indexOf('particle.fxFlipbookPreset');
    const randomAt = strip.indexOf('bb-particle-ai__group-label">Random generate');
    const openArtAt = strip.indexOf('bb-particle-ai__group-label">OpenArt');
    expect(generateAt).toBeGreaterThan(-1);
    expect(presetAt).toBeGreaterThan(generateAt);
    expect(flipbookAt).toBeGreaterThan(presetAt);
    expect(randomAt).toBeGreaterThan(flipbookAt);
    expect(openArtAt).toBeGreaterThan(randomAt);
    const catalog = read('../particles/particleFxPromptPresets.js');
    expect(catalog).toContain("category: 'Magic'");
    expect(catalog).toContain('Fireball Cast');
    expect(catalog).toContain("label: 'Emitters'");
    expect(catalog).toContain("label: 'Flipbook'");
    expect(catalog).toContain('Make a lot of variations of this particle sprite on one sheet');
    expect(catalog).toContain('Animate this as one continuous game particle flipbook');
  });
});
