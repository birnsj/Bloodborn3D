# SSR for Reflective materials — acceptance

Screen-space reflections as an **optional** World Settings post-processing effect. Flat Reflective floors get character reflections from a **planar floor reflector** in the normal scene pass (no PP required) — see below. SSR remains available for other Reflective meshes when master PP + Show → Post Processing are on.

## Planar floors (no PP)

- Runtime [`planarFloorReflector.js`](../src/runtime/planarFloorReflector.js): **Reflective** floors / ceilings / ramps (`|normal·up| ≥ 0.4`) get a transparent Three `Reflector` blended over the authored material (**per surfaceId** when the mesh has face groups). **Vertical walls are skipped** (planar on walls produced stretch smear; use Env Map / probes / SSR). **Planar Mix** dials blend strength (0 = off). Roughness softens it (PBR assets with `roughness=1` + roughnessMap still qualify). Reflectors draw above Surface face-fill. Edit budget: up to **6**. **Play / player:** up to **3**, RT ≤ **512**.
- Wired from `SceneView` each frame (editor + Play + `player.html`). Does not use the PP composer.
- Reflection pass hides Game View (G) chrome, **lensflares**, and **atmosphere** so gizmos / flares / mist do not appear in (or slow) planar reflections.
- SSR selects skip those meshes so PP + planar do not double-up.

## What shipped (SSR)

- PP effect id **`ssr`** (Lighting category): Opacity, Max distance, Thickness, Max roughness, Bouncing. Custom pass (not a pmndrs export); adapted from Three `SSRPass` / `SSRShader` into [`src/runtime/postprocessing/SSRPass.js`](../src/runtime/postprocessing/SSRPass.js).
- **2026-12-11 runtime units:** Max distance / Thickness are **meters** (scene converts editor units at the Three boundary). Mistaken `18000` / `1.8` pairs soft-migrate back.
- **2026-12-12 calm defaults:** opacity `0.35`, maxDistance `40`, thickness `0.18`, maxRoughness `0.3`, **Fresnel on**, **Infinite thickness off** (high opacity + infiniteThick caused wall fireflies).
- Controller wires the pass after `RenderPass` (and sky backdrop if any), before the combined `EffectPass`. Selects = meshes with at least one `bbReflective` slot whose roughness ≤ maxRoughness; **whole-mesh**: multi-material meshes are skipped unless every Reflective slot is glossy (one mirror face must not SSR the whole wall). Skips `editorOnly` / probe proxies / `pickable === false` / planar floor sources.
- Mirror / Reflection Probe unchanged. Planar Mirror remains for true opaque mirrors; probes remain for local IBL chrome.

## Automated

| Check | Where |
| --- | --- |
| Registry order/category, custom skips libraryClass, normalize defaults | `postProcessing.test.js` |
| `needsComposerPipeline` engages for SSR | `postProcessing.test.js` |
| Controller inserts `SSRPass`; selects gate on `bbReflective` | `postProcessing.test.js` source contract |
| Planar floor pick / transparent blend / SceneView wire / hide G chrome | `planarFloorReflector.test.js` |
## Manual

| Step | Expect |
| --- | --- |
| Floor / ceiling / ramp: Reflective on | Albedo visible; characters appear in a blended planar reflection **with Show → Post Processing off** (walls: no planar — use Env / SSR) |
| World Settings → Post Processing → enable master + **SSR** (optional) | Composer path active; effect under Lighting; planar floors still planar (not double SSR) |
| Reflective off | That mesh stops receiving planar reflections; SSR still uses Max Roughness |
| Objects off-screen / behind camera | Not in SSR; planar Reflector still sees them if in the mirrored view |
| `test-room.json` | Fog/mist/soft flares/SSR **on** (calm); **Reload Level** after JSON edits; zombies visible in floor **without** needing Show → Post Processing |

## Related

- Reflective flag + Reflection Probe IBL: [`ACCEPTANCE_REFLECTION_PROBE.md`](./ACCEPTANCE_REFLECTION_PROBE.md)
- Environment actors (Mirror, Water, …): [`ACCEPTANCE_ENVIRONMENT.md`](./ACCEPTANCE_ENVIRONMENT.md)

## Out of scope

Planar mirror-from-material as a saved Mirror actor; baking planar reflections; more than six concurrent planar RTs; non-slab (chunky) Reflective meshes.
