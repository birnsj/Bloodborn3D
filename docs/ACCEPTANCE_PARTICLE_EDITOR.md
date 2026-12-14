# Acceptance — Particle Editor + Emitter (V2)

Floating **Particle Editor** for engine-neutral particle system assets under **Particles/**, plus placeable **Particle Emitter** actors in the level.

## Behaviour

- Top-bar **Particles** button (after Image Editor), Level menu **Open Particle Editor**, and clicking a particle asset in the Asset Viewer open a Level-dock floating panel (same chrome as Materials / Textures / Image Editor).
- Content Browser kind `particle` → folder `Project Content/Particles/` (JSON on disk). Category sample folders: Fire, Smoke and Gas, Combat, Magic, Environment.
- **Schema version 2:** effect-level `seed`, `category`, `description`, `tags`, and an `emitters[]` array. Flat V1 JSON migrates to one emitter on load; Save writes V2 without top-level V1 scalar mirrors.
- Editor: picker, New / Duplicate, draft Save / Cancel, draft-local Undo / Redo, multi-emitter list (add / duplicate / remove / enable), per-emitter shape / **Direction** dropdown (Float in place / Up / Down / Forward / Back / Left / Right) / ranges / curves / flipbook / simulation space. Control-level hover help only — no panel chrome hover cards.
- **Random generate / re-roll:** offline composer (`particleRandomGenerate.js`) builds multi-emitter V2 effects from Kenney `tex_particle_*` textures, shapes, and curves. Optional prompt hint biases category (fire / smoke / combat / magic / environment). No OpenAI key or spend required. OpenAI Ask generate remains available as a separate module (`particleAiGenerate.js`) for later wiring if wanted.
- Preview: own WebGL renderer + `guardWebGLContext`; shared runtime visual (`createParticleEmitterVisual`) with per-emitter Points, flipbook UVs, rotation; resources disposed on unmount. Display chrome matches other editors: Level-like navigation (RMB freelook, Ctrl+orbit, WASD) + corner ViewHelper by default; **Orbit** checkbox for classic LMB orbit; **Floor**; **Fog** / **PP** (current level World fog + Post Processing, like viewport chips); **Sky Box** picker + rotate over the preview.
- Engine Content → **Textures / Particles** ships Kenney Particle Pack 1.1 sprites (CC0; ids `tex_particle_*`). Re-import with `npm run assets:kenney-particles` (Rotated pack variants are skipped). Flipbook fields exist; Kenney sprites remain single-frame until atlas assets are supplied.
- Sample library: `npm run assets:particle-samples` writes 60 hand-authored effects (two batches of 30) referencing Kenney texture ids only.
- **Particle Emitter** actor: Creation toolbar → Environment → Particle Emitter; or drag a Particles thumbnail from the Asset Viewer onto the viewport. Details binds the particle asset. Orange marker in edit mode; spray runs in edit, Play, and `player.html`.
- **Quality budgets:** `particleMax` / `particleEmitterMax` on render quality presets clamp runtime draw cost without rewriting authored data.

## Out of scope (needs later approval)

- GPU compute particles / npm particle libraries
- Changing World Fog Mist (stays separate)
- New flipbook atlas texture packs (schema ready)

## Verify

- Automated: `particleSystemDefinition`, `particleAiPrompt`, `particleSamples`, `kenneyParticleTextures`, `particleEditorWindow`, `particleEmitterActor`, `renderQuality` (particle budgets); dock id in `dockLayout.test.js`.
- Manual: New particle → multi-emitter edit → Save → drag tile into viewport → Play → `player.html?level=…`. Open a sample (e.g. Campfire, Poison Gas). Click Generate / Re-roll in the editor (offline; no spend).
