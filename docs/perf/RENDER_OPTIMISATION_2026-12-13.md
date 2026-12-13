# Render optimisation (Phase 5), 2026-12-13

Phase 5 of the rendering stabilization plan: change only what the baseline
([`RENDER_BASELINE_2026-12-13.md`](./RENDER_BASELINE_2026-12-13.md)) shows costing time. Same
machine, same harness (`src/dev/renderBaselineRunner.js`, player at 1080p, device pixel ratio 1, 3 runs
per row). The display is 181 Hz, so the frame median sits near 5.5 ms whenever the work fits; **CPU render
ms is the primary number**, GPU ms is indicative.

## What was found

Three.js re-renders the shadow maps inside every `renderer.render` call while `shadowMap.autoUpdate` is
on. A frame with the composer, SSR and planar reflectors makes about 16 render calls, and in
`test-room` 10 of them redrew every shadow map. Shadow maps do not depend on the camera, so one update
per frame is enough, and none at all when nothing that casts a shadow has changed.

## What changed

1. **Shadow frame gate** (`src/runtime/sceneView/shadowFrameGate.js`). Inside a frame bracket
   (`render` / `renderViewports`) only the first real shadow update runs; the rest are skipped. Outside a
   frame bracket it is pass-through, so thumbnails, captures and tests behave as before.
2. **Static shadow cache** (`shadowSignature.js`). A signature of the lights and the visible
   shadow-casting objects (transforms, geometry and material versions, instance counts, light shadow
   settings) is compared with the last frame. Equal means the shadow maps are still valid and are not
   redrawn. Skinned, batched and morphing casters make the scene dynamic, so it redraws every frame
   (no stale shadows on moving characters). A forced `shadowMap.needsUpdate` always draws.
3. **`needsUpdate` no longer forced on every draw** (`sceneSettings._drawScene`). It used to set
   `shadowMap.needsUpdate = true` unconditionally and restore the previous value, which left it
   permanently true and would have defeated the cache.
4. **Quality-driven planar redraw interval.** New preset budget `planarMinInterval`: Low 4, Medium 2,
   High 1, Ultra 1. A reflector redraws at most as often as `max(actor interval, preset interval)`; High
   and Ultra are unchanged. The actor's own `Update interval` still only raises it.

## Results (before = gate off, after = gate + cache)

| Level | Metric | Before | After |
| --- | --- | --- | --- |
| `test-room` | CPU render ms | 4.00 | 2.20 |
| `test-room` | GPU ms | 4.29 | 2.95 |
| `test-room` | Draw calls / triangles | 2361 / 874,880 | 420 / 178,816 |
| `acceptance-integrated-editor` | CPU render ms | 4.9 | 3.1 |
| `acceptance-integrated-editor` | GPU ms | 3.97 | 0.77 |
| `acceptance-integrated-editor` | Draw calls / triangles | 3128 / 102,844 | 476 / 17,253 |
| `blank-hall` | CPU / GPU ms | 10.7 / 6.21 | 10.3 / 4.74 |
| `blank-hall` | Draw calls | 1775 | 1055 |

`blank-hall` is planar-bound (3 reflectors, about 5 ms of the CPU time is the planar passes), so shadow
work helps it little. The planar interval, measured by forcing it on all three reflectors:

| Planar redraw every | CPU render ms | GPU ms | Draw calls |
| --- | --- | --- | --- |
| 1 frame (High, Ultra) | 10.2 | 4.87 | 1055 |
| 2 frames (Medium) | 6.4 | 2.94 | 799 |
| 4 frames (Low) | 3.8 | 1.17 | 543 |

## Correctness checks

- Idle: 0 shadow redraws over 30 frames. Moving one caster: exactly 1 redraw, then idle again
  (`acceptance-integrated-editor`).
- `acceptance-gothic-mansion` (Play, 1080p): the frame with the gate on is **byte-identical** to a frame
  rendered with the gate off and a forced shadow redraw (0 of 8,294,400 bytes differ).
- Editor, four panes: no shadow redraws while idle (62 total since load, unchanged over 1 s); the gate
  skips about 17 shadow updates per frame.
- Unit tests: `src/tests/shadowFrameGate.test.js` (gate, signature, cache invalidation, dynamic
  casters, forced updates) and the planar and quality tests.

## Measured and not changed

| Candidate in the plan | Finding | Decision |
| --- | --- | --- |
| SSR reuse of composer colour | After the shadow work the whole post-processing stack (SSR included) costs about 1.1 ms CPU and 1.8 ms GPU in `test-room`. | Not done: small gain, real risk to SSR correctness. |
| Granular resync instead of `resyncWorld` | A full `syncFromWorld` is about 1.4 ms and incremental about 0.4 to 0.7 ms on `test-room`. It is editor latency, not frame cost. | Not done. |
| Shadow caster enforcement | The static cache removes the per-frame caster cost when nothing moves. The Low and Medium shadow map size caps already exist. | Not done. |
| Material cache | No measured frame cost; probe `envMap` mutation makes sharing unsafe. | Not done. |

## Still open

- Reference minimum hardware (open decision); repeat this run there.
- Moving skinned characters keep the scene in redraw mode by design; if a character-heavy level shows
  shadow cost, the next step is a per-caster cache, not a looser signature.
- Low and Medium numbers (including `planarMinInterval`) are estimates until measured on the reference
  hardware. Reflections on Medium lag the camera by one frame at most.
