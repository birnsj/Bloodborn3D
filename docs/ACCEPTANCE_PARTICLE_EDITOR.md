# Acceptance — Particle Editor + Emitter (V2)

Floating **Particle Editor** for engine-neutral particle system assets under **Particles/**, plus placeable **Particle Emitter** actors in the level.

## Behaviour

- Top-bar **Particles** button (after Image Editor), Level menu **Open Particle Editor**, and clicking a particle asset in the Asset Viewer open a Level-dock floating panel (same chrome as Materials / Textures / Image Editor).
- Content Browser kind `particle` → folder `Project Content/Particles/` (JSON on disk). Category sample folders: Fire, Smoke and Gas, Combat, Magic, Environment.
- **Schema version 2:** effect-level `seed`, `category`, `description`, `tags`, and an `emitters[]` array. Flat V1 JSON migrates to one emitter on load; Save writes V2 without top-level V1 scalar mirrors.
- Editor: picker, New / Duplicate, draft Save / Cancel, draft-local Undo / Redo, multi-emitter list (add / duplicate / remove / enable), per-emitter shape / **Direction** dropdown (Float in place / Up / Down / Forward / Back / Left / Right) / ranges / curves / flipbook (cols / rows / fps, frames / first frame, loop; sprite-sheet textures fill it in — `ACCEPTANCE_SPRITE_SHEETS.md`) / simulation space. Control-level hover help only — no panel chrome hover cards.
- **Random generate / re-roll:** offline composer (`particleRandomGenerate.js`) builds multi-emitter V2 effects from Kenney `tex_particle_*` textures, shapes, and curves. Optional prompt hint biases category (fire / smoke / combat / magic / environment). No OpenAI key or spend required. OpenAI Ask generate remains available as a separate module (`particleAiGenerate.js`) for later wiring if wanted.
- Preview: own WebGL renderer + `guardWebGLContext`; shared runtime visual (`createParticleEmitterVisual`) with per-emitter Points, flipbook UVs, rotation; resources disposed on unmount. Display chrome matches other editors: Level-like navigation (RMB freelook, Ctrl+orbit, WASD) + corner ViewHelper by default; **Orbit** checkbox for classic LMB orbit; **Floor**; **Fog** / **PP** (current level World fog + Post Processing, like viewport chips); **Sky Box** picker + rotate over the preview.
- Engine Content → **Textures / Particles** ships Kenney Particle Pack 1.1 sprites (CC0; ids `tex_particle_*`). Re-import with `npm run assets:kenney-particles` (Rotated pack variants are skipped). Flipbook fields exist; Kenney sprites are single-frame.
- **RPicster VFX textures (2026-12-19, designer-requested):** ships 17 white-on-transparent sprites from [RPicster/Godot-particle-and-vfx-textures](https://github.com/RPicster/Godot-particle-and-vfx-textures) (CC0 1.0, pinned commit `9bb6fe7`; ids `tex_particle_rp_*`, tags `rpicster` / `cc0`): Effect 1–4 (ray bursts / swirl) and Spotlight 1–8 (glows and star flares) at 256 px, plus Offset Glow and two sheets — **Floaty 32 / 64 / 128** (7×7 flipbook, 48 frames; the last cell is empty) and **Random Selection** (3×1). Single-frame sprites sit in Engine Content → **Textures / Particles** beside the Kenney set; sheets sit in **Textures / Particles / Flipbooks**. Sheets carry a sprite-sheet record (`meta.spriteSheet`, see `ACCEPTANCE_SPRITE_SHEETS.md`). Re-import with `npm run assets:rpicster-vfx` (downloads the pinned commit). The pack's 64 / 1024 px and black-background variants are not imported.
- Sample library: `npm run assets:particle-samples` writes 60 hand-authored effects (two batches of 30) referencing Kenney texture ids only.
- **Particle Emitter** actor: Creation toolbar → Environment → Particle Emitter; or drag a Particles thumbnail from the Asset Viewer onto the viewport. Details binds the particle asset. Orange marker in edit mode; spray runs in edit, Play, and `player.html`.
- **Quality budgets:** `particleMax` / `particleEmitterMax` on render quality presets clamp runtime draw cost without rewriting authored data.

## Out of scope (needs later approval)

- GPU compute particles / npm particle libraries
- Changing World Fog Mist (stays separate)
- Further flipbook atlas texture packs beyond the RPicster set (schema ready)

## Verify

- Automated: `particleSystemDefinition`, `particleAiPrompt`, `particleSamples`, `kenneyParticleTextures`, `rpicsterVfxTextures`, `particleEditorWindow`, `particleEmitterActor`, `renderQuality` (particle budgets); dock id in `dockLayout.test.js`.
- Manual: New particle → multi-emitter edit → Save → drag tile into viewport → Play → `player.html?level=…`. Open a sample (e.g. Campfire, Poison Gas). Click Generate / Re-roll in the editor (offline; no spend).
