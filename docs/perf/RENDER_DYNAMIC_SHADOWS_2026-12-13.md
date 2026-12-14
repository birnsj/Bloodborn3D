# Dynamic casters, lights and shadow-cache invalidation (audit pass), 2026-12-13

Follow-up to [`RENDER_OPTIMISATION_2026-12-13.md`](./RENDER_OPTIMISATION_2026-12-13.md), which left one item open:
"moving skinned characters keep the scene in redraw mode by design; if a character-heavy level shows shadow cost,
measure it." This page measures it. Same machine and harness as the earlier runs (player, 1080p, device pixel ratio 1,
`src/dev/renderBaselineRunner.js`, 3 runs of 300 frames after 120 warm-up frames). GPU: RTX 5070 Ti Laptop, 181 Hz
display, so the frame median sits near 5.5 ms whenever the work fits. **CPU render ms is the primary number.**

## What was measured

A scene with any skinned, batched or morphing shadow caster cannot be proven static, so the static shadow cache
returns "changed" every frame. That is exactly the "Gate, cache off" row below (the frame gate still limits it to one
shadow update per frame). "Gate off" is the state before the optimisation phase. "Shadows off" is the floor.

| Level | Scenario | Frame median ms | CPU render ms | GPU ms | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- |
| `test-room` (3 shadow lights, 10 casters) | Gate + cache (static scene, shipping) | 5.60 | 2.50 | 3.05 | 413 | 178,784 |
| `test-room` | Gate, cache off (any dynamic caster) | 5.50 | 3.10 | 5.26 | 1,017 | 352,800 |
| `test-room` | Gate off (before the optimisation phase) | 5.50 | 4.40 | 5.18 | 2,354 | 874,848 |
| `test-room` | Shadows off | 5.50 | 2.40 | 2.76 | 413 | 178,784 |
| `acceptance-rendering` (3 shadow lights, 23 casters) | Gate + cache | 5.50 | 3.80 | 1.72 | 482 | 96,374 |
| `acceptance-rendering` | Gate, cache off | 5.50 | 4.10 | 1.78 | 779 | 135,994 |
| `acceptance-rendering` | Gate off | 6.00 | 5.20 | 2.17 | 1,435 | 254,854 |
| `acceptance-rendering` | Shadows off | 5.50 | 3.60 | 1.63 | 482 | 96,374 |

## Findings

1. **The shadow check itself is free.** The signature costs 0.016 ms for 100 casters and 2 lights, 0.022 ms for 400
   casters and 4 lights, and 0.110 ms for 1,500 casters and 8 lights (Node, 300 samples each, plain Three.js scene).
   Moving one caster invalidates once, then the next sample is idle again. With one skinned caster in the scene it
   never reports "unchanged".
2. **The dynamic case costs 0.3 to 0.6 ms CPU and 0.06 to 2.2 ms GPU** on top of the static case, on this GPU, in
   levels with three shadow lights. The frame stays inside the vsync interval, so there is no measured frame loss here.
   The gate alone (cache off) already removes 46 to 57 percent of the draw calls of the old behaviour.
3. **A real skinned character exposed a different bottleneck, now fixed.** No shipped level has a character
   (`PlayerSpawn.characterId` is null everywhere), so the test bound a character with a rig (24 bones, about 88,000
   triangles) to the `test-room` spawn and forced third person. The frame median went from 5.5 ms to **22.9 ms** while
   CPU render time stayed at 4.5 ms, so the time was outside the renderer. A CPU profile of 8.6 s showed 23 % in
   `Matrix4.multiplyMatrices`, 19 % in `applyBoneTransform` and 8 % in `getVertexPosition`: a Three.js raycast against
   the skinned mesh, which transforms every vertex by its bones on the CPU. The caller is lens flare occlusion
   (`applyLensflareWallOcclusion`), which casts one ray per flare per frame against every mesh, and in third person the
   camera ray to a flare often passes through the character's bounding sphere.

## Fix

`collectLensflareOccluders` now skips skinned meshes (`src/runtime/lensflareOcclusion.js`). Walls and props still hide a
flare; a character no longer does. No shipped level has a skinned mesh, so the accepted visuals do not change. Covered
by `lensflareOcclusion.test.js` ("never uses a skinned mesh as an occluder").

| `test-room` with a skinned character, third person | Frame median ms | Frame p95 ms | CPU render ms | GPU ms | Draw calls |
| --- | --- | --- | --- | --- | --- |
| Before the fix (gate + cache; a skinned caster is always "changed") | 22.90 | 29.60 | 4.50 | 6.63 | 1,011 |
| After the fix | **5.60** | 8.50 | 3.90 | 5.45 | 1,051 |
| After the fix, gate off (before the optimisation phase) | 7.80 | 10.80 | 6.00 | 7.09 | 2,400 |
| After the fix, shadows off | 5.50 | 7.30 | 2.80 | 3.60 | 443 |

With a real character the shadow work still costs about 1.1 ms CPU and 1.85 ms GPU over shadows off, inside the vsync
interval.

## Decision on the shadow cache

No change. A per-light cache would cut that remaining 1.85 ms GPU when a character moves, but it adds invalidation risk
(a stale shadow is a visible bug) for a gain not measured on target hardware. Revisit when the reference minimum
hardware is decided or a character-heavy level exists. The design then is a per-light update (skip lights whose
frustum does not contain the moving caster), not a looser signature.
## Reproduce

Player at `/player.html?level=<name>`, then in the console:

```js
const m = await import('/src/dev/renderBaselineRunner.js');
const g = await import('/src/runtime/sceneView/shadowFrameGate.js');
const gate = g.getShadowFrameGate(window.__bbPlayer.sceneView.renderer);
await m.runRenderBaseline({ label: 'x', scenarios: [
  { id: 'a', label: 'Gate + cache', setup: () => () => {} },
  { id: 'b', label: 'Gate, cache off', setup: () => { gate.cacheEnabled = false; return () => { gate.cacheEnabled = true; }; } },
  { id: 'c', label: 'Gate off', setup: () => { gate.enabled = false; return () => { gate.enabled = true; }; } },
] });
```
