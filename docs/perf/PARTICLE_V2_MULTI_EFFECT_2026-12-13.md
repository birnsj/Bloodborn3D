# Particle Editor V2 — multi-effect cost note (2026-12-13)

## What was measured

Automated CPU sim only (no GPU): spawn + integrate for three simultaneous sample effects (`Campfire`, `Looping Green Poisonous Gas`, `Rain`) for 120 frames at 1/60 s.

```
node -e "
import { readFileSync } from 'fs';
import { createParticleSim } from './src/particles/particleSim.js';
import { normalizeParticleSystemDefinition } from './src/particles/ParticleSystemDefinition.js';
const load = (p) => normalizeParticleSystemDefinition(JSON.parse(readFileSync(p,'utf8')));
const sims = [
  'public/assets/Project Content/Particles/Fire/fx_sample_campfire.json',
  'public/assets/Project Content/Particles/Smoke and Gas/fx_sample_poison_gas.json',
  'public/assets/Project Content/Particles/Environment/fx_sample_rain.json',
].map((p) => createParticleSim(load(p), { particleMax: 2048, emitterMax: 8 }));
const t0 = performance.now();
for (let i = 0; i < 120; i++) for (const s of sims) s.update(1/60);
const ms = performance.now() - t0;
console.log({ ms, perFrame: ms/120, active: sims.map((s) => s.getActiveCount()) });
"
```

Development machine result: **44.9 ms** for 120 frames across the three sims (~**0.37 ms/frame** CPU for the three pools together; active counts about 102 / 75 / 180). GPU Points cost and quality clamps (`particleMax` / `particleEmitterMax`) should be checked in a browser with several placed emitters; not run as a paid or CI gate here.

## Budgets

| Preset | particleMax | particleEmitterMax |
| --- | ---: | ---: |
| Low | 256 | 2 |
| Medium | 768 | 4 |
| High | 2048 | 8 |
| Ultra | 4096 | 16 |
