# Phase 2F.6 — Multi-Viewport & Orthographic Acceptance

**Status:** Implemented (2026-11-24)  
**Harness:** `public/dev/phase2f6Acceptance.js` → `await window.__phase2f6Acceptance()`  
**Level:** reuses `public/assets/Levels/acceptance-convex-brushes.json`  
**Unit suites:** `viewportPrefs.test.js`, `viewportCameras.test.js`, `marqueeSelection.test.js`, `multiViewport.test.js`, `viewportShowFlags.test.js`, `viewportPaneChrome.test.js`

## Scope verified

| Capability | Result |
| --- | --- |
| Single / dual-h / dual-v / triple / quad layouts | Pass |
| Default quad = Perspective, Top, Front, Right | Pass |
| Adjustable dividers + maximize/restore | Pass (unit + harness) |
| Perspective + six orthographic directions | Pass |
| Independent camera pose / zoom / display per pane | Pass |
| Orthographic pan/zoom (OrbitControls) | Pass — RMB pans; rotate disabled (Top/Front/Right/iso stay axis-locked) |
| Grid aligned to ortho plane | Pass (SceneView `_applyGridPlane`) |
| Focus selected | Pass |
| Display modes: lit / unlit / textured / wireframe / solid-edges | Pass (apply/restore unit + harness) |
| Shared selection across panes | Pass |
| Marquee (actors + geometry elements) | Pass (unit + editor path) |
| Axis-constrained ortho gizmo | Pass (Move only — Scale / face-resize / Rotate keep all axes so handles stay live in Top/Front) |
| Shared World / SceneView / scissor render (no geo dup) | Pass |
| Play/Stop restores editor camera | Pass |
| Persist layout / cameras / display (`bloodbound.editor.viewport.v1`) | Pass |
| Single vs quad frame-time measurement | Recorded in harness `perf` |

## Browser harness

```js
const s = document.createElement('script');
s.src = '/dev/phase2f6Acceptance.js';
document.head.appendChild(s);
await new Promise((r) => { s.onload = r; });
const report = await window.__phase2f6Acceptance();
console.log(report);
```

## Architecture notes

- One `GameRuntime` / `SceneView` / WebGLRenderer; panes render via scissor + viewport.
- Pane cameras live in `SceneView._paneCameras`; active pane mirrors `sceneView.camera` for Play capture.
- UI prefs: `src/editor/viewport/viewportPrefs.js`.
- Level panes: **Show** chip next to **View** (per-pane helper / collision / selection / display flags, including Grid / Game View / Fog / Flare / Post Processing). Preview hosts stay layout-only and hide Show.

## Preview hosts (2026-12-17)

Avatars, Motion Shop, and Sky Works previews reuse the same prefs math (`viewportPrefs`), `ViewportLayout` dividers, and camera helpers, with a thin scissor pass (`previewMultiViewport.js`) on each host’s private WebGLRenderer (not SceneView). Chrome on those three is **layout-only**: **Cam**, **View**, **Show**, screen-split buttons, a Grid icon, a Snap icon, and **Reset** — no Level Fog / Flare / PP rows. Show lists only that window’s flags (Avatars: Rig / Weights / Orbit / Sky / Camera / Grid snap / Measuring; Motion Shop: Rig / Weights / Grid / Grid snap / Orbit / Sky / Measuring; Sky Works: Grid snap / Measuring). A maximize icon sits in the upper-right of a split pane and hides when that pane already fills the display. Ortho / isometric panes default to solid **Lit** (mesh), same as perspective; each pane’s View chip applies Lit / Unlit / Wireframe / … via `applyDisplayMode`. The construction grid reorients per pane like Level (Top floor, Front wall, Left/Right side). Separate storage keys under `bloodbound.editor.previewViewport.*.v1`. Covered by `previewMultiViewport.test.js` and `viewportPaneChrome`. Manual: open Avatars / Motion Shop / Sky Works → quad → Cam / View / maximize / Reset each pane; confirm Front/Side grids face the camera.

**Nav check (2026-12-17):** Level-like / Orbit binding follows `controls.object` (active pane camera), not the scene-setup camera. Quad Top/Front/Right use home poses from `homePoseForCameraMode` (heals older prefs that still carried the perspective ¾ eye). Browser-checked: Characters quad — classic Orbit moves perspective; RMB pan moves Top; Skybox quad — LMB orbit moves perspective; ortho homes are distinct.

**Browser verification (2026-12-18, TD2 remediation / V-01 / V-04):** Real WebGL `npm run dev` session after the pose-stamp fix (`8042fa4`). Characters / Animation: Orbit unchecked — Ctrl+drag orbit and LMB+RMB elevate move the live camera and **persist** across subsequent frames (pose stamp updates; no snap-back). Characters quad: four stamped pane cameras (perspective + top/front/right); ortho wheel zoom changes the stamped frustum while the camera's base `userData.frustumSize` stays put (no compound). Level editor V-04: `clampViewportPrefs` heals an ortho pane stuck at the factory perspective `[6,5,8]` to an axis-aligned home, and **preserves** a non-factory user ortho pose. Canvas count returns to baseline after Characters ↔ Animation ↔ Skybox open/close cycles (no leaked preview canvases).

**Browser verification (2026-12-18, TD cleanup):** Layout-only preview chrome shows **Reset** on Characters / Animation / Skybox (single / dual / quad — one Reset chip per pane). Clicking Reset restores home `[6,5,8]` → `[0,1.5,0]`; Focus unchanged. Skybox (classic Orbit only): moved pane pose persists; dual/quad panes keep independent poses. Characters dual: ViewHelper renders in the active pane (`TD2-08`). Characters preview leave disposes `bb-mesh-preview-canvas`.

## Performance

Harness records average frame ms / FPS for **single** vs **quad** on the convex acceptance level. Expect quad to cost roughly more fill/setup work (4 scissor passes) without duplicating scene graphs. Exact numbers are environment-dependent; see harness `report.perf`.

**Browser run (2026-11-24):** `ok: true`. Sample `report.perf` under automated tab (RAF may be throttled):

| Layout | avgFrameMs | avgFps |
| --- | --- | --- |
| single | 665.45 | 1.5 |
| quad | 912 | 1.1 |

Relative cost: quad slower than single as expected (multi scissor passes). Re-run interactively in a focused tab for local FPS budgets.

**LMB+RMB elevate in floating previews (2026-12-30):** Open the Prefab Editor, Sky Works, or Visual FX over the Level editor and drag with both mouse buttons in its preview. Only that preview's camera moves. The same drag started in the Level viewport still moves the Level camera. Browser check with dispatched pointer events, either button first: each preview moved 0.56 m and the Level camera stayed put. Covered by `dualButtonElevateOwnership`.
