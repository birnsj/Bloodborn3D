import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createParticleEmitterActor } from '../editor/particleEmitterFactory.js';
import { ParticleEmitterComponent } from '../components/ParticleEmitterComponent.js';
import { createComponentFromJSON, getRegisteredComponentTypes } from '../components/componentRegistry.js';
import { ASSET_DRAG_MIME_PARTICLE } from '../assets/assetCatalog.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('ParticleEmitter actor', () => {
  it('registers ParticleEmitter and round-trips JSON', () => {
    expect(getRegisteredComponentTypes()).toContain('ParticleEmitter');
    const actor = createParticleEmitterActor({
      particleAssetId: 'fx_sparks',
      position: { x: 100, y: 0, z: 50 },
    });
    const comp = actor.getComponent('ParticleEmitter');
    expect(comp).toBeInstanceOf(ParticleEmitterComponent);
    expect(comp.particleAssetId).toBe('fx_sparks');
    const again = createComponentFromJSON(comp.toJSON());
    expect(again.particleAssetId).toBe('fx_sparks');
    expect(again.type).toBe('ParticleEmitter');
  });

  it('wires toolbar place, Asset Viewer drag MIME, and viewport drop', () => {
    expect(read('editor/creation/creationTools.js')).toContain("placeKind: 'particleEmitter'");
    expect(read('editor/creation/CreationToolbar.jsx')).toContain('IconParticles');
    expect(ASSET_DRAG_MIME_PARTICLE).toContain('particle');
    expect(read('editor/assets/browser/assetDrag.js')).toContain('ASSET_DRAG_MIME_PARTICLE');
    expect(read('editor/viewport/canvasDropHandlers.js')).toContain("kind === 'particle'");
    expect(read('editor/creation/commitCreatePlacement.js')).toContain("placeKind === 'particleEmitter'");
    expect(read('runtime/sceneView/actorSync.js')).toContain("comp.type === 'ParticleEmitter'");
  });
});
