# SSR for Reflective materials — acceptance

Screen-space reflections as an **optional** World Settings post-processing effect. Flat Reflective floors get character reflections from a **planar floor reflector** in the normal scene pass (no PP required) — see below. SSR remains available for other Reflective meshes when master PP + the viewport PP chip are on.

## Planar floors (no PP)

- Runtime [`planarFloorReflector.js`](../src/runtime/planarFloorReflector.js): **Reflective** faces at **any angle** — floors, walls, ceilings, ramps — get a transparent Three `Reflector` blended over the authored material (**per surfaceId** when the mesh has face groups). **Planar Mix** dials blend strength (0 = off; low Mix keeps walls quiet, Mix 1 restores full wall strength); Roughness softens it (PBR assets with `roughness=1` + roughnessMap still qualify). Reflectors draw above Surface face-fill. Up to **6** largest Reflective faces by area (not a character cap).
- Wired from `SceneView` each frame (editor + Play + `player.html`). Does not use the PP composer.
- Reflection pass hides Game View (G) chrome (`editorOnly`, grid, viewport edge overlays) so gizmos / light icons / selection tints do not appear in the reflection.
- SSR selects skip those meshes so PP + planar do not double-up.

## What shipped (SSR)

- PP effect id **`ssr`** (Lighting category): Opacity, Max distance, Thickness, Max roughness, Bouncing. Custom pass (not a pmndrs export); adapted from Three `SSRPass` / `SSRShader` into [`src/runtime/postprocessing/SSRPass.js`](../src/runtime/postprocessing/SSRPass.js).
- **2026-12-11 runtime units:** Max distance / Thickness are **meters** (scene converts editor units at the Three boundary). Defaults `100` / `0.2`, opacity `0.85`, **Fresnel off**, **Infinite thickness on**. Mistaken `18000` / `1.8` pairs soft-migrate back.
- Controller wires the pass after `RenderPass` (and sky backdrop if any), before the combined `EffectPass`. Selects = meshes with `userData.bbReflective === true` and `roughness ≤ maxRoughness`, skipping `editorOnly` / probe proxies / `pickable === false` / planar floor sources.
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
| Floor / wall / ramp: Reflective on, mesh is a slab | Albedo visible; characters appear in a blended planar reflection **with PP chip off** |
| World Settings → Post Processing → enable master + **SSR** (optional) | Composer path active; effect under Lighting; planar slabs still planar (not double SSR) |
| Reflective off | That mesh stops receiving planar reflections; SSR still uses Max Roughness |
| Objects off-screen / behind camera | Not in SSR; planar Reflector still sees them if in the mirrored view |
| `test-room.json` | `mat_hall_floor` Reflective / rough 0.18; **hard refresh or Reload Level**; zombies visible in floor **without** needing the PP chip |

## Related

- Reflective flag + Reflection Probe IBL: [`ACCEPTANCE_REFLECTION_PROBE.md`](./ACCEPTANCE_REFLECTION_PROBE.md)
- Environment actors (Mirror, Water, …): [`ACCEPTANCE_ENVIRONMENT.md`](./ACCEPTANCE_ENVIRONMENT.md)

## Out of scope

Planar mirror-from-material as a saved Mirror actor; baking planar reflections; more than six concurrent planar RTs; non-slab (chunky) Reflective meshes.
