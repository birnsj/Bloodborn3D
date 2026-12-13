# Render baseline, 2026-12-13

Phase 0 of the rendering stabilization plan. This is the "before" number for every later phase.
It changes no behaviour. Method, tooling and results are here so the same run can be repeated.

## How it was measured

- **Tool:** `src/dev/renderBaselineRunner.js` (helpers in `src/runtime/renderStats.js`, tests in
  `src/tests/renderStats.test.js`).
- **Run path:** `/player.html?level=<name>` (the standalone player, not the editor), player at its
  spawn point with no input, so the camera is the same every run. Then in the page console or over CDP:

  ```js
  import('/src/dev/renderBaselineRunner.js').then(m => m.runRenderBaseline({}))
  ```

  The result has `rows` (JSON), `conditions` and `markdown` (the tables below).
- **Per scenario:** 120 warm-up frames discarded, 300 frames sampled, 3 runs. Reported: median of the
  three run medians, and the worst run's p95. Stalls over 250 ms are discarded and counted.
- **Scenarios (one feature changed at a time, always restored):** Baseline; shadows off; post-processing
  off (map-level master flag); planar reflectors off (zero budget); pixel ratio x0.5 (fill-rate
  sensitivity).
- **Metrics:** frame interval (rAF to rAF), CPU time inside `renderer.render` summed per frame,
  GPU time (`EXT_disjoint_timer_query_webgl2`, one query per frame), draw calls and triangles for one
  whole frame (`renderer.info.autoReset` off so shadow, planar and post passes are counted), shader
  program count, estimated render-target memory, material counts.

## Conditions

| Item | Value |
| --- | --- |
| GPU | NVIDIA GeForce RTX 5070 Ti Laptop (ANGLE / Direct3D 11) |
| CPU | 20 logical cores, 32 GB RAM reported |
| Browser | Cursor's built-in browser (Electron 43, Chromium 150) |
| Resolution | 1920 x 1080 canvas buffer, device pixel ratio 1 (emulated with `Emulation.setDeviceMetricsOverride`) |
| Frame pacing | The display paces at about 181 Hz, so the frame interval floors at 5.5 ms |
| Source state | Uncommitted working tree: includes the in-progress reflection and SSR changes (`planarFloorReflector.js`, `PostProcessingController.js`, `effectRegistry.js`, `test-room.json`). Commit `4c7d6e7` plus that work. Repeat on a clean checkout before comparing against a later commit. |

## Caveats read these before using the numbers

1. **Frame interval is display-bound here.** A frame cannot be shorter than 5.5 ms on this display, so
   anything at 5.5 ms means "at least 181 fps", not "equally cheap". **CPU render ms is the primary
   signal on this machine.**
2. **GPU ms is indicative only.** In several scenarios it shows plausible differences (blank-hall
   planar off 8.4 to 1.5 ms), but on `test-room` it stays near 5.3 ms in every scenario, which looks
   like swap-chain pacing rather than work. Treat it as a cross-check and confirm on another GPU.
3. **Counts depend on the view.** Draw calls and triangles come from the spawn camera. A reflector
   outside the view costs nothing, so `subractive-halls` shows no planar cost from this angle.
4. **60 FPS at 1080p** is an evaluation target. This machine is far above it everywhere except
   `blank-hall` (about 66 fps with planar reflectors on). The reference minimum hardware is still an
   open decision, so no pass/fail is claimed.
5. The "planar reflectors" count is the number allocated, not the number visible.

## Results

### test-room

Meshes 61, materials 88 (48 distinct looks), lights 9 (3 cast shadows, 10 caster meshes), planar
reflectors 3, probes 0, composer on, SSR on, geometries 17, textures 46.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 5.50 | 15.80 | 4.80 | 5.33 | 2726 | 1002775 | 23 | 238.25 |
| Shadows off | 5.60 | 9.10 | 3.10 | 5.01 | 785 | 306711 | 30 | 238.25 |
| Post-processing off | 5.60 | 6.30 | 2.30 | 5.37 | 963 | 296698 | 38 | 238.25 |
| Planar reflectors off | 5.60 | 6.50 | 2.70 | 5.46 | 2191 | 798270 | 35 | 230.34 |
| Pixel ratio 0.5 | 5.50 | 6.40 | 4.80 | 5.28 | 2726 | 1002775 | 37 | 122.83 |

The baseline p95 of 15.8 ms is warm-up noise in the first run.

### subractive-halls (Starting Map)

Meshes 74, materials 110 (30 distinct looks), lights 8 (1 cast shadows, 18 caster meshes), planar
reflectors 3, probes 0, composer off, SSR off, geometries 19, textures 7.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 5.60 | 6.40 | 0.50 | 0.45 | 573 | 1146 | 5 | 35.91 |
| Shadows off | 5.60 | 6.30 | 0.30 | 0.30 | 57 | 114 | 6 | 35.91 |
| Post-processing off | 5.60 | 6.30 | 0.60 | 0.45 | 573 | 1146 | 6 | 35.91 |
| Planar reflectors off | 5.60 | 6.40 | 0.50 | 0.45 | 573 | 1146 | 6 | 28 |
| Pixel ratio 0.5 | 5.60 | 6.20 | 0.50 | 0.18 | 573 | 1146 | 6 | 30.25 |

### blank-hall

Meshes 181, materials 599 (31 distinct looks), lights 18 (4 cast shadows, 101 caster meshes), planar
reflectors 3, probes 0, composer off, SSR off, geometries 105, textures 27.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 15.10 | 16.70 | 13.90 | 8.42 | 2703 | 5406 | 10 | 63.91 |
| Shadows off | 13.70 | 15.50 | 12.50 | 6.47 | 1983 | 3966 | 16 | 63.91 |
| Post-processing off | 15.15 | 17.40 | 13.90 | 8.43 | 2703 | 5406 | 16 | 63.91 |
| Planar reflectors off | 5.60 | 6.40 | 2.50 | 1.52 | 1260 | 2520 | 12 | 56 |
| Pixel ratio 0.5 | 15.10 | 17.00 | 13.80 | 8.48 | 2703 | 5406 | 14 | 58.25 |

### acceptance-gothic-mansion

Meshes 125, materials 221 (27 distinct looks), lights 6 (3 cast shadows, 86 caster meshes), planar
reflectors 3, probes 0, composer off, SSR off, geometries 88, textures 22.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 5.50 | 6.00 | 4.10 | 3.19 | 2378 | 9730 | 13 | 71.91 |
| Shadows off | 5.50 | 6.50 | 3.00 | 0.56 | 707 | 3246 | 21 | 71.91 |
| Post-processing off | 5.50 | 6.10 | 4.20 | 3.28 | 2378 | 9730 | 21 | 71.91 |
| Planar reflectors off | 5.60 | 6.30 | 1.60 | 1.18 | 1875 | 7360 | 17 | 64.00 |
| Pixel ratio 0.5 | 5.50 | 6.10 | 4.20 | 3.33 | 2378 | 9730 | 19 | 66.25 |

### acceptance-integrated-editor

Meshes 216, materials 494 (36 distinct looks), lights 6 (3 cast shadows, 174 caster meshes), planar
reflectors 3, probes 0, composer off, SSR off, geometries 122, textures 28.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 7.40 | 8.70 | 6.20 | 5.11 | 3449 | 104392 | 14 | 71.91 |
| Shadows off | 5.50 | 6.10 | 3.90 | 0.92 | 797 | 18801 | 23 | 71.91 |
| Post-processing off | 7.30 | 8.20 | 6.10 | 5.04 | 3449 | 104392 | 23 | 71.91 |
| Planar reflectors off | 5.50 | 6.30 | 2.80 | 2.40 | 2892 | 101914 | 19 | 64.00 |
| Pixel ratio 0.5 | 7.40 | 8.40 | 6.20 | 5.12 | 3449 | 104392 | 21 | 66.25 |

### acceptance-environment

Meshes 42, materials 55 (29 distinct looks), lights 5 (1 cast shadows, 4 caster meshes), planar
reflectors 3, probes 0, composer off, SSR off, geometries 15, textures 16.

| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | 5.50 | 6.30 | 0.80 | 0.81 | 153 | 18076 | 23 | 19.66 |
| Shadows off | 5.50 | 6.30 | 0.80 | 0.74 | 134 | 18028 | 35 | 19.66 |
| Post-processing off | 5.50 | 6.30 | 0.80 | 0.81 | 153 | 18076 | 42 | 19.66 |
| Planar reflectors off | 5.60 | 6.30 | 0.70 | 0.67 | 102 | 11326 | 36 | 11.75 |
| Pixel ratio 0.5 | 5.50 | 6.30 | 0.80 | 0.45 | 153 | 18076 | 38 | 14.00 |

## What the baseline says (inputs to later phases)

- **Planar reflectors are the largest single cost where they are in view.** In `blank-hall` they take
  the frame from 5.6 ms to 15.1 ms (CPU render 2.5 to 13.9 ms, about 1,440 extra draw calls). In
  `acceptance-gothic-mansion` and `acceptance-integrated-editor` they cost 2.5 to 3.4 ms of CPU
  render. Each reflector re-renders the whole scene. This supports Phase 1 (explicit, budgeted
  reflectors) and Phase 5 (update interval).
- **Shadows are the second cost.** Turning them off removes most draw calls in
  `acceptance-integrated-editor` (3449 to 797) and GPU time (5.1 to 0.9 ms). Point-light shadow maps
  are about 29 MB each at 1024 (6 faces). Supports the Phase 3 shadow caps.
- **Duplicate materials are everywhere.** Distinct THREE materials versus distinct looks:
  `blank-hall` 599 vs 31, `acceptance-integrated-editor` 494 vs 36, `acceptance-gothic-mansion` 221 vs 27,
  `test-room` 88 vs 48. This is the input for Phase 4 (material instances). Instances reduce asset
  duplication; they do not reduce draw calls by themselves.
- **Post-processing and SSR in `test-room`:** switching the master flag off saves about 2.5 ms of CPU
  and about 1,760 draw calls (SSR adds extra full-scene passes for beauty, normals and its mask).
  Supports Phase 1e (SSR cost) and Phase 5 (beauty reuse). Not isolated from the rest of post-processing
  in this run; a separate SSR-only scenario is listed under follow-up.
- **Render-target memory:** `test-room` holds about 238 MB, of which about 154 MB is composer plus SSR
  at 1080p and about 88 MB is point-light shadow maps. (The post-processing-off row still reports the
  same MB because the buffers stay allocated until the next rebuild.)
- **Pixel ratio 0.5 does not change frame or CPU time**, so this machine is not fill-rate bound at
  1080p. A weaker GPU will behave differently; that needs the reference hardware decision.

## Not covered yet (needs follow-up)

- Reference minimum hardware (open decision). Repeat this run there.
- Probes, Mirror, Water and SSR scenarios in isolation (this run measured the levels as authored).
  The acceptance rendering level that exercises each is a Phase 6 deliverable.
- Level switch and Play/Stop memory loops (extend the existing C5 lifecycle harness).
- The editor path (`measureGpuSnapshot` and the runner also work there, with `postProcessingPreview`
  semantics); only the player path was captured.
