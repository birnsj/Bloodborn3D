# Acceptance — Particle Editor + Emitter

Floating **Particle Editor** for engine-neutral particle system assets under **Particles/**, plus placeable **Particle Emitter** actors in the level.

## Behaviour

- Top-bar **Particles** button (after Image Editor), Level menu **Open Particle Editor**, and clicking a particle asset in the Asset Viewer open a Level-dock floating panel (same chrome as Materials / Textures / Image Editor).
- Content Browser kind `particle` → folder `Project Content/Particles/` (JSON on disk).
- Editor: picker, New / Duplicate, draft Save / Cancel, draft-local Undo / Redo, property form (emitter / particle / render). Control-level hover help only — no panel chrome hover cards.
- Preview: own WebGL renderer + `guardWebGLContext`; CPU sim drives `Points` with soft disc or optional texture; resources disposed on unmount.
- Saved JSON has no Three.js class names (`schemaVersion: 1`, `type: 'particleSystem'`).
- **Particle Emitter** actor: Creation toolbar → Environment → Particle Emitter; or drag a Particles thumbnail from the Asset Viewer onto the viewport. Details binds the particle asset. Orange marker in edit mode; spray runs in edit, Play, and `player.html`.

## Out of scope (needs later approval)

- GPU compute particles / npm particle libraries
- Changing World Fog Mist (stays separate)

## Verify

- Automated: `particleSystemDefinition.test.js`, `particleEditorWindow.test.js`, `particleEmitterActor.test.js`; dock id in `dockLayout.test.js`.
- Manual: New particle → Save → drag tile into viewport (or place from toolbar) → see spray → Play → `player.html?level=…`.
