import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  generateRandomParticleEffect,
  hueToHex,
  randomizeParticleEffect,
  refineRandomParticleEffect,
} from '../particles/particleRandomGenerate.js';
import { spriteSheetsById } from '../particles/particleSpriteSheet.js';
import { particleSheetNeedsAdditive } from '../particles/particleBlackMatte.js';
import { assetsFixtureDir } from './helpers/fixturePaths.js';

const TEXTURES = [
  'tex_particle_flame_01',
  'tex_particle_fire_01',
  'tex_particle_smoke_01',
  'tex_particle_spark_01',
  'tex_particle_magic_01',
  'tex_particle_circle_01',
  'tex_particle_star_01',
  'tex_particle_light_01',
  'tex_particle_window_01',
  'tex_particle_dirt_01',
  'tex_particle_slash_01',
  'tex_particle_muzzle_01',
  'tex_particle_twirl_01',
  'tex_particle_scratch_01',
];

function rgb(hex) {
  const n = Number.parseInt(String(hex).slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

describe('particleRandomGenerate', () => {
  it('maps a palette hue onto a bright hex colour', () => {
    expect(hueToHex(0)).toMatch(/^#[0-9a-f]{6}$/);
    const red = hueToHex(0);
    const green = hueToHex(120);
    const blue = hueToHex(240);
    expect(Number.parseInt(red.slice(1, 3), 16)).toBeGreaterThan(Number.parseInt(red.slice(3, 5), 16) + 40);
    expect(Number.parseInt(green.slice(3, 5), 16)).toBeGreaterThan(Number.parseInt(green.slice(1, 3), 16) + 40);
    expect(Number.parseInt(blue.slice(5, 7), 16)).toBeGreaterThan(Number.parseInt(blue.slice(1, 3), 16) + 40);
    expect(hueToHex(360)).toBe(hueToHex(0));
  });

  it('builds a seeded multi-emitter V2 effect from texture ids', () => {
    const a = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 42 });
    const b = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 42 });
    expect(a.schemaVersion).toBe(2);
    expect(a.emitters.length).toBeGreaterThanOrEqual(2);
    expect(a.seed).toBe(42);
    expect(a.name).toBe(b.name);
    expect(a.emitters.map((e) => e.textureAssetId)).toEqual(
      b.emitters.map((e) => e.textureAssetId),
    );
    for (const em of a.emitters) {
      expect(TEXTURES).toContain(em.textureAssetId);
      expect(em.maxParticles).toBeGreaterThan(0);
    }
  });

  it('biases family from an optional prompt hint', () => {
    const fire = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'big roaring fire',
      seed: 7,
    });
    expect(fire.category).toBe('Fire');
    expect(fire.emitters.every((em) => /fire|flame/.test(em.textureAssetId))).toBe(true);
    const smoke = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'poison gas cloud',
      seed: 7,
    });
    expect(smoke.category).toBe('Smoke and Gas');
    expect(smoke.emitters.every((em) => /smoke|circle/.test(em.textureAssetId))).toBe(true);
    const poison = rgb(smoke.emitters[0].colorOverLife[1].value);
    expect(poison.g).toBeGreaterThan(poison.r + 20);
  });

  it('a smoke hint uses smoke textures, and a colour word tints the effect', () => {
    const ids = [
      ...TEXTURES,
      'tex_particle_window_04',
      'tex_particle_dirt_01',
      'tex_particle_smoke_04',
    ];
    const def = generateRandomParticleEffect({
      textureIds: ids,
      prompt: 'red smoke',
      seed: 11,
    });
    expect(def.category).toBe('Smoke and Gas');
    expect(def.emitters.every((em) => String(em.textureAssetId).includes('smoke'))).toBe(true);
    for (const em of def.emitters) {
      const mid = em.colorOverLife[1]?.value || em.colorOverLife[0].value;
      const { r, g, b } = rgb(mid);
      expect(r).toBeGreaterThan(g + 40);
      expect(r).toBeGreaterThan(b + 40);
    }
  });

  it('reads texture names, sample-style words, and look or motion words', () => {
    const rain = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'blue rain',
      seed: 5,
    });
    expect(rain.category).toBe('Environment');
    expect(rain.emitters.every((em) => em.textureAssetId === 'tex_particle_circle_01')).toBe(true);
    expect(rain.emitters.every((em) => em.direction.y < 0)).toBe(true);
    const rainTint = rgb(rain.emitters[0].colorOverLife[1].value);
    expect(rainTint.b).toBeGreaterThan(rainTint.r + 40);

    const sand = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'sandstorm', seed: 5 });
    expect(sand.emitters.every((em) => em.textureAssetId.includes('dirt'))).toBe(true);

    const stars = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'yellow stars', seed: 5 });
    expect(stars.emitters.every((em) => em.textureAssetId.includes('star'))).toBe(true);

    const sparks = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'sparks', seed: 5 });
    expect(sparks.emitters.every((em) => em.textureAssetId.includes('spark'))).toBe(true);

    const bubbles = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'rising bubbles', seed: 5 });
    expect(bubbles.emitters.every((em) => em.textureAssetId.includes('window'))).toBe(true);
    expect(bubbles.emitters.every((em) => em.direction.y > 0)).toBe(true);

    const slash = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'sword slash', seed: 5 });
    expect(slash.emitters.every((em) => em.textureAssetId.includes('slash') || em.textureAssetId.includes('spark'))).toBe(true);

    const plain = generateRandomParticleEffect({ textureIds: TEXTURES, prompt: 'red smoke', seed: 8 });
    const bigSlow = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'big slow red smoke',
      seed: 8,
    });
    expect(bigSlow.emitters[0].sizeMax).toBeGreaterThan(plain.emitters[0].sizeMax);
    expect(bigSlow.emitters[0].speedMax).toBeLessThan(plain.emitters[0].speedMax);
  });

  it('uses the sample texture for rain, a named sprite, and puff smoke rather than ring smoke', () => {
    const ids = [
      ...TEXTURES,
      'tex_particle_circle_02',
      'tex_particle_smoke_04',
      'tex_particle_smoke_10',
    ];
    const rain = generateRandomParticleEffect({ textureIds: ids, prompt: 'rain', seed: 4 });
    expect(rain.emitters.every((em) => em.textureAssetId === 'tex_particle_circle_01')).toBe(true);

    const named = generateRandomParticleEffect({ textureIds: ids, prompt: 'smoke 04', seed: 4 });
    expect(named.emitters.every((em) => em.textureAssetId === 'tex_particle_smoke_04')).toBe(true);

    const smoke = generateRandomParticleEffect({ textureIds: ids, prompt: 'red smoke', seed: 4 });
    expect(smoke.emitters.every((em) => em.textureAssetId !== 'tex_particle_smoke_10')).toBe(true);
    expect(smoke.emitters.every((em) => /smoke_0[1-8]/.test(em.textureAssetId))).toBe(true);
  });

  it('re-roll keeps id when randomizing an existing draft', () => {
    const base = generateRandomParticleEffect({ textureIds: TEXTURES, seed: 3 });
    const next = randomizeParticleEffect(base, { textureIds: TEXTURES, seed: 99 });
    expect(next.id).toBe(base.id);
    expect(next.emitters.length).toBeGreaterThan(0);
  });

  it('refine keeps the current effect and applies the hint', () => {
    const base = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'campfire',
      seed: 11,
    });
    const kept = refineRandomParticleEffect(base, {
      textureIds: TEXTURES,
      prompt: '',
      seed: 12,
    });
    expect(kept.id).toBe(base.id);
    expect(kept.name).toBe(base.name);
    expect(kept.emitters.map((em) => em.id)).toEqual(base.emitters.map((em) => em.id));
    expect(kept.emitters.map((em) => em.textureAssetId)).toEqual(base.emitters.map((em) => em.textureAssetId));

    const red = refineRandomParticleEffect(base, {
      textureIds: TEXTURES,
      prompt: 'red',
      seed: 13,
    });
    expect(red.emitters.map((em) => em.textureAssetId)).toEqual(base.emitters.map((em) => em.textureAssetId));
    const redKey = rgb(red.emitters[0].colorOverLife[1].value);
    expect(redKey.r).toBeGreaterThan(redKey.b + 40);

    const bigger = refineRandomParticleEffect(base, {
      textureIds: TEXTURES,
      prompt: 'big',
      seed: 14,
    });
    expect(bigger.emitters[0].sizeMax).toBeGreaterThan(base.emitters[0].sizeMax);

    const named = refineRandomParticleEffect(base, {
      textureIds: [...TEXTURES, 'tex_particle_smoke_04'],
      prompt: 'smoke 04',
      seed: 15,
    });
    expect(named.emitters.every((em) => em.textureAssetId === 'tex_particle_smoke_04')).toBe(true);
    expect(named.name).toBe(base.name);

    const looping = refineRandomParticleEffect({
      ...base,
      emitters: base.emitters.map((em) => ({
        ...em,
        duration: 0,
        flipbook: { ...(em.flipbook || {}), loop: true },
      })),
    }, {
      textureIds: TEXTURES,
      prompt: 'red',
      emitterLoop: false,
      flipbookLoop: false,
      seed: 16,
    });
    expect(looping.emitters.every((em) => em.duration === 0)).toBe(true);
  });

  it('works with an empty texture list via fallbacks', () => {
    const def = generateRandomParticleEffect({ textureIds: [], seed: 1 });
    expect(def.emitters.length).toBeGreaterThan(0);
    expect(def.emitters[0].textureAssetId.startsWith('tex_particle_')).toBe(true);
  });

  it('puts Unity Labs sheets in the Flipbook pool and prefers the matching family', () => {
    const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
    const textures = registry.assets.filter((a) => a.kind === 'texture' && String(a.id).startsWith('tex_particle_'));
    const textureIds = textures.map((a) => a.id);
    const spriteSheets = spriteSheetsById(textures);
    const unityIds = textureIds.filter((id) => id.startsWith('tex_particle_unity_'));
    expect(unityIds).toHaveLength(28);
    expect(unityIds.every((id) => spriteSheets[id])).toBe(true);

    const explosion = generateRandomParticleEffect({
      textureIds,
      spriteSheets,
      includeFlipbooks: true,
      prompt: 'explosion',
      seed: 11,
    });
    const explosionSheets = explosion.emitters.filter((em) => spriteSheets[em.textureAssetId]);
    expect(explosionSheets.length).toBeGreaterThan(0);
    expect(explosionSheets.every((em) => em.textureAssetId.includes('explosion'))).toBe(true);
    expect(explosion.emitters.filter((em) => !spriteSheets[em.textureAssetId])
      .every((em) => /fire|spark|light/.test(em.textureAssetId))).toBe(true);

    const named = generateRandomParticleEffect({
      textureIds,
      spriteSheets,
      includeFlipbooks: true,
      includeEmitters: false,
      prompt: 'explosion 00',
      seed: 3,
    });
    expect(named.emitters.every((em) => em.textureAssetId === 'tex_particle_unity_explosion_00')).toBe(true);

    let sawUnity = false;
    for (let seed = 1; seed <= 40; seed += 1) {
      const def = generateRandomParticleEffect({
        textureIds,
        spriteSheets,
        includeFlipbooks: true,
        includeEmitters: false,
        seed,
      });
      if (def.emitters.some((em) => em.textureAssetId.startsWith('tex_particle_unity_'))) {
        sawUnity = true;
        break;
      }
    }
    expect(sawUnity).toBe(true);
  });

  it('keeps black-matte flipbook sheets on additive so their square does not draw', () => {
    const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
    const textures = registry.assets.filter((a) => a.kind === 'texture' && String(a.id).startsWith('tex_particle_'));
    const textureIds = textures.map((a) => a.id);
    const spriteSheets = spriteSheetsById(textures);
    const plume = generateRandomParticleEffect({
      textureIds,
      spriteSheets,
      includeFlipbooks: true,
      includeEmitters: true,
      emitterLoop: true,
      flipbookLoop: true,
      seed: 180094726,
    });
    const plumeBook = plume.emitters.find((em) => em.name === 'Flipbook 2');
    expect(plumeBook.textureAssetId).toBe('tex_particle_unity_fire_ball_04');
    expect(plumeBook.blending).toBe('additive');

    const hinted = generateRandomParticleEffect({
      textureIds,
      spriteSheets,
      includeFlipbooks: true,
      includeEmitters: false,
      prompt: 'fire ball 04 normal blend',
      seed: 3,
    });
    expect(hinted.emitters.length).toBeGreaterThan(0);
    expect(hinted.emitters.every((em) => em.textureAssetId === 'tex_particle_unity_fire_ball_04')).toBe(true);
    expect(hinted.emitters.every((em) => em.blending === 'additive')).toBe(true);

    let sawMatte = false;
    let sawNormalSheet = false;
    for (let seed = 1; seed <= 80; seed += 1) {
      const def = generateRandomParticleEffect({
        textureIds,
        spriteSheets,
        includeFlipbooks: true,
        includeEmitters: false,
        seed,
      });
      for (const em of def.emitters) {
        if (particleSheetNeedsAdditive(em.textureAssetId)) {
          sawMatte = true;
          expect(em.blending).toBe('additive');
        } else if (em.blending === 'normal') {
          sawNormalSheet = true;
        }
      }
    }
    expect(sawMatte && sawNormalSheet).toBe(true);
  });

  it('puts lensflare Magic copies in the Emitter spray pool, not the Flipbook pool', () => {
    const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
    const textures = registry.assets.filter((a) => a.kind === 'texture' && String(a.id).startsWith('tex_particle_'));
    const textureIds = textures.map((a) => a.id);
    const spriteSheets = spriteSheetsById(textures);
    const copyIds = textureIds.filter((id) => id.startsWith('tex_particle_flare_') && id !== 'tex_particle_flare_01');
    expect(copyIds).toHaveLength(15);
    expect(copyIds.every((id) => !spriteSheets[id])).toBe(true);

    const spray = generateRandomParticleEffect({
      textureIds: copyIds,
      spriteSheets,
      includeEmitters: true,
      includeFlipbooks: false,
      seed: 2,
    });
    expect(spray.emitters.every((em) => copyIds.includes(em.textureAssetId))).toBe(true);

    expect(() => generateRandomParticleEffect({
      textureIds: copyIds,
      spriteSheets,
      includeEmitters: false,
      includeFlipbooks: true,
      seed: 2,
    })).toThrow(/sprite sheets/i);

    const hinted = generateRandomParticleEffect({
      textureIds,
      spriteSheets,
      includeEmitters: true,
      includeFlipbooks: false,
      prompt: 'lensflare',
      seed: 4,
    });
    expect(hinted.category).toBe('Magic');
    expect(hinted.emitters.every((em) => /flare/.test(em.textureAssetId))).toBe(true);

    let sawCopy = false;
    for (let seed = 1; seed <= 40; seed += 1) {
      const def = generateRandomParticleEffect({
        textureIds,
        spriteSheets,
        includeEmitters: true,
        includeFlipbooks: false,
        prompt: 'lensflare',
        seed,
      });
      if (def.emitters.some((em) => copyIds.includes(em.textureAssetId))) {
        sawCopy = true;
        break;
      }
    }
    expect(sawCopy).toBe(true);
  });

  it('a multicolored hint paints emitter colour keys with several hues', () => {
    const dominant = (hex) => {
      const { r, g, b } = rgb(hex);
      if (r >= g && r >= b) return 'r';
      if (g >= r && g >= b) return 'g';
      return 'b';
    };
    const hues = (def) => new Set(
      def.emitters.flatMap((em) => em.colorOverLife.map((key) => dominant(key.value))),
    );

    const plain = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'multicolored',
      seed: 6,
    });
    expect(hues(plain).size).toBeGreaterThanOrEqual(3);
    expect(plain.emitters.some((em) => {
      const keys = em.colorOverLife.map((key) => dominant(key.value));
      return new Set(keys).size >= 2;
    })).toBe(true);

    const smoke = generateRandomParticleEffect({
      textureIds: [...TEXTURES, 'tex_particle_smoke_04'],
      prompt: 'multicoloured smoke',
      seed: 6,
    });
    expect(smoke.category).toBe('Smoke and Gas');
    expect(smoke.emitters.every((em) => String(em.textureAssetId).includes('smoke'))).toBe(true);
    expect(hues(smoke).size).toBeGreaterThanOrEqual(3);

    const rainbow = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'rainbow sparks',
      seed: 9,
    });
    expect(hues(rainbow).size).toBeGreaterThanOrEqual(3);

    const red = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'red smoke',
      seed: 11,
    });
    expect(hues(red).size).toBe(1);
    expect([...hues(red)][0]).toBe('r');
  });

  it('uses the Emitter and Flipbook palette colours when Random is off', () => {
    const green = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'red smoke',
      seed: 11,
      emitterColorRandom: false,
      emitterColor: '#20c040',
    });
    for (const em of green.emitters) {
      const mid = em.colorOverLife[1]?.value || em.colorOverLife[0].value;
      const { r, g, b } = rgb(mid);
      expect(g).toBeGreaterThan(r + 40);
      expect(g).toBeGreaterThan(b + 40);
    }

    const stillRandom = generateRandomParticleEffect({
      textureIds: TEXTURES,
      prompt: 'red smoke',
      seed: 11,
      emitterColorRandom: true,
      emitterColor: '#20c040',
    });
    const mid = stillRandom.emitters[0].colorOverLife[1].value;
    expect(rgb(mid).r).toBeGreaterThan(rgb(mid).g + 40);

    const sheets = {
      tex_particle_rp_floaty_128: { columns: 7, rows: 7, frameCount: 48, fps: null },
    };
    const book = generateRandomParticleEffect({
      textureIds: ['tex_particle_star_01', 'tex_particle_rp_floaty_128'],
      spriteSheets: sheets,
      includeEmitters: true,
      includeFlipbooks: true,
      seed: 5,
      emitterColorRandom: false,
      emitterColor: '#d03030',
      flipbookColorRandom: false,
      flipbookColor: '#3050e0',
    });
    const spray = book.emitters.filter((em) => !sheets[em.textureAssetId]);
    const flips = book.emitters.filter((em) => sheets[em.textureAssetId]);
    expect(spray.length).toBeGreaterThan(0);
    expect(flips.length).toBeGreaterThan(0);
    for (const em of spray) {
      const key = em.colorOverLife[1].value;
      expect(rgb(key).r).toBeGreaterThan(rgb(key).b + 40);
    }
    for (const em of flips) {
      const key = em.colorOverLife[1].value;
      expect(rgb(key).b).toBeGreaterThan(rgb(key).r + 40);
    }
  });
});
