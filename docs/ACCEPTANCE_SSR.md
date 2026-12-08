# SSR for Reflective materials — acceptance

Screen-space reflections as a World Settings post-processing effect. Floors (and other meshes) with **Reflective** on and roughness at or below **Max Roughness** receive SSR so characters and nearby on-screen geometry appear in the reflection — no Mirror actor required.

## What shipped

- PP effect id **`ssr`** (Lighting category): Opacity, Max distance, Thickness, Max roughness, Bouncing. Custom pass (not a pmndrs export); adapted from Three `SSRPass` / `SSRShader` into [`src/runtime/postprocessing/SSRPass.js`](../src/runtime/postprocessing/SSRPass.js).
- Controller wires the pass after `RenderPass` (and sky backdrop if any), before the combined `EffectPass`. Selects = scene meshes with `userData.bbReflective !== false`, finite `roughness ≤ maxRoughness`, skipping `editorOnly` / probe proxies / `pickable === false`.
- Mirror / Reflection Probe unchanged. Planar Mirror remains for true flat mirrors; probes remain for local IBL chrome.

## Automated

| Check | Where |
| --- | --- |
| Registry order/category, custom skips libraryClass, normalize defaults | `postProcessing.test.js` |
| `needsComposerPipeline` engages for SSR | `postProcessing.test.js` |
| Controller inserts `SSRPass`; selects gate on `bbReflective` | `postProcessing.test.js` source contract |

## Manual

| Step | Expect |
| --- | --- |
| World Settings → Post Processing → enable master + **SSR** | Composer path active; effect under Lighting |
| Floor material: Reflective on, roughness low (≤ Max Roughness, default 0.45) | Floor is an SSR receiver |
| Character (or prop) in view above the floor; viewport PP chip on | Character appears in floor reflection |
| Reflective off or roughness above Max Roughness | That mesh stops receiving SSR |
| Objects off-screen / behind camera | Not reflected (inherent SSR limit) |

## Related

- Reflective flag + Reflection Probe IBL: [`ACCEPTANCE_REFLECTION_PROBE.md`](./ACCEPTANCE_REFLECTION_PROBE.md)
- Environment actors (Mirror, Water, …): [`ACCEPTANCE_ENVIRONMENT.md`](./ACCEPTANCE_ENVIRONMENT.md)

## Out of scope

Planar mirror-from-material; changes to Mirror / Reflection Probe actors; off-screen / behind-camera reflections.
