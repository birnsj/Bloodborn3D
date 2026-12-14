import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizeParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';

const REQUIRED = [
  // Batch 1
  ['Fire', 'fx_sample_candle_flame', 'Candle Flame'],
  ['Fire', 'fx_sample_torch_flame', 'Torch Flame'],
  ['Fire', 'fx_sample_campfire', 'Campfire'],
  ['Fire', 'fx_sample_floating_embers', 'Floating Embers'],
  ['Fire', 'fx_sample_magical_blue_flame', 'Magical Blue Flame'],
  ['Smoke and Gas', 'fx_sample_thin_smoke', 'Thin Smoke'],
  ['Smoke and Gas', 'fx_sample_heavy_smoke', 'Heavy Smoke'],
  ['Smoke and Gas', 'fx_sample_poison_gas', 'Looping Green Poisonous Gas'],
  ['Smoke and Gas', 'fx_sample_ground_mist', 'Ground Mist'],
  ['Smoke and Gas', 'fx_sample_steam', 'Steam'],
  ['Combat', 'fx_sample_blood_spray', 'Blood Spray'],
  ['Combat', 'fx_sample_blood_mist', 'Blood Mist'],
  ['Combat', 'fx_sample_bullet_impact', 'Bullet Impact'],
  ['Combat', 'fx_sample_metal_sparks', 'Metal Sparks'],
  ['Combat', 'fx_sample_muzzle_flash', 'Muzzle Flash'],
  ['Combat', 'fx_sample_explosion', 'Explosion'],
  ['Combat', 'fx_sample_dust_impact', 'Dust Impact'],
  ['Magic', 'fx_sample_healing_aura', 'Healing Aura'],
  ['Magic', 'fx_sample_arcane_energy', 'Arcane Energy'],
  ['Magic', 'fx_sample_dark_magic', 'Dark Magic'],
  ['Magic', 'fx_sample_projectile_trail', 'Magical Projectile Trail'],
  ['Magic', 'fx_sample_portal', 'Portal'],
  ['Magic', 'fx_sample_electrical_burst', 'Electrical Burst'],
  ['Environment', 'fx_sample_rain', 'Rain'],
  ['Environment', 'fx_sample_snow', 'Snow'],
  ['Environment', 'fx_sample_falling_ash', 'Falling Ash'],
  ['Environment', 'fx_sample_floating_dust', 'Floating Dust'],
  ['Environment', 'fx_sample_fireflies', 'Fireflies'],
  ['Environment', 'fx_sample_water_spray', 'Water Spray'],
  ['Environment', 'fx_sample_rising_bubbles', 'Rising Bubbles'],
  // Batch 2
  ['Fire', 'fx_sample_oil_lamp', 'Oil Lamp'],
  ['Fire', 'fx_sample_bonfire', 'Bonfire'],
  ['Fire', 'fx_sample_molten_lava', 'Molten Lava'],
  ['Fire', 'fx_sample_phoenix_flame', 'Phoenix Flame'],
  ['Fire', 'fx_sample_forge_fire', 'Forge Fire'],
  ['Fire', 'fx_sample_match_strike', 'Match Strike'],
  ['Smoke and Gas', 'fx_sample_chimney_smoke', 'Chimney Smoke'],
  ['Smoke and Gas', 'fx_sample_incense_smoke', 'Incense Smoke'],
  ['Smoke and Gas', 'fx_sample_black_exhaust', 'Black Exhaust'],
  ['Smoke and Gas', 'fx_sample_acid_vapor', 'Acid Vapor'],
  ['Smoke and Gas', 'fx_sample_tear_gas', 'Tear Gas'],
  ['Smoke and Gas', 'fx_sample_cigarette_smoke', 'Cigarette Smoke'],
  ['Combat', 'fx_sample_sword_slash', 'Sword Slash'],
  ['Combat', 'fx_sample_shield_block', 'Shield Block'],
  ['Combat', 'fx_sample_rocket_trail', 'Rocket Trail'],
  ['Combat', 'fx_sample_grenade_pop', 'Grenade Pop'],
  ['Combat', 'fx_sample_critical_hit', 'Critical Hit'],
  ['Combat', 'fx_sample_arrow_impact', 'Arrow Impact'],
  ['Magic', 'fx_sample_holy_light', 'Holy Light'],
  ['Magic', 'fx_sample_ice_burst', 'Ice Burst'],
  ['Magic', 'fx_sample_fireball_cast', 'Fireball Cast'],
  ['Magic', 'fx_sample_necrotic_aura', 'Necrotic Aura'],
  ['Magic', 'fx_sample_teleport_vanish', 'Teleport Vanish'],
  ['Magic', 'fx_sample_enchant_sparkles', 'Enchant Sparkles'],
  ['Environment', 'fx_sample_falling_leaves', 'Falling Leaves'],
  ['Environment', 'fx_sample_sandstorm', 'Sandstorm'],
  ['Environment', 'fx_sample_fountain_mist', 'Fountain Mist'],
  ['Environment', 'fx_sample_confetti', 'Confetti Burst'],
  ['Environment', 'fx_sample_cherry_blossoms', 'Cherry Blossoms'],
  ['Environment', 'fx_sample_lightning_strike', 'Lightning Strike'],
];

describe('particle sample library', () => {
  const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

  it('gives looping fire samples a rising smoke emitter (embers stay spark-only)', () => {
    const fireIds = REQUIRED.filter(([category, id]) => (
      category === 'Fire' && id !== 'fx_sample_floating_embers'
    )).map(([, id]) => id);
    expect(fireIds.length).toBeGreaterThan(8);
    for (const id of fireIds) {
      const entry = registry.assets.find((a) => a.id === id);
      const file = path.join(assetsFixtureDir, entry.path);
      const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(file, 'utf8')));
      expect(def.emitters.some((e) => e.id === 'em_smoke'), id).toBe(true);
    }
  });

  it('ships at least 60 categorized sample effects', () => {
    expect(REQUIRED).toHaveLength(60);
    for (const [category, id, name] of REQUIRED) {
      const folder = `Project Content/Particles/${category}`;
      const entry = registry.assets.find((a) => a.id === id && a.kind === 'particle');
      expect(entry, id).toBeTruthy();
      expect(entry.name).toBe(name);
      expect(entry.folder).toBe(folder);
      expect(registry.folders).toContain(folder);
      const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
      expect(existsSync(full), entry.path).toBe(true);
      const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(full, 'utf8')));
      expect(def.schemaVersion).toBe(2);
      expect(def.emitters.length).toBeGreaterThan(0);
      expect(def.category).toBe(category);
      expect(def.description).toBeTruthy();
      for (const em of def.emitters) {
        if (!em.textureAssetId) continue;
        expect(em.textureAssetId.startsWith('tex_particle_'), em.textureAssetId).toBe(true);
        const tex = registry.assets.find((a) => a.id === em.textureAssetId);
        expect(tex, em.textureAssetId).toBeTruthy();
      }
    }
  });
});
