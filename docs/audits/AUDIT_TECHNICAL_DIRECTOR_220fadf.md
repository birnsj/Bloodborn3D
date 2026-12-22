# Grid Works / BloodBound3D — Technical Director Audit (2nd pass)

| Field | Value |
| --- | --- |
| Product | Grid Works editor / BloodBound3D tool (`BloodBound3D` repo) |
| Audited commit | `220fadf` (`220fadfbfdcc014c19e651c8e07d545b80327ef8`, 2026-12-17 23:49 -05:00) |
| Branch | `main` |
| Working tree | **Clean** at audit start (`git status --porcelain` = 0 lines; 2461 tracked files) |
| Audit date | 2026-12-18 |
| Auditor role | Independent senior game-engine / technical-director review (read-only) |
| Scope | Entire repository; documentation treated as intent, not proof |
| Prior audits | `AUDIT_TECHNICAL_DIRECTOR_366bff2` (2026-12-15; 14 commits ago), `AUDIT_FULL_SYSTEM_{b179960,7940e30}`, `AUDIT_ENGINEERING_ARCHITECTURE_{45975fd,af27e5d,af27e5d_pass2,fa2957b}` |
| Code changes | **None.** Documentation only (this file, `TECHNICAL_STATUS.md`). |
| Cost posture | Static analysis, searches and two small scripts. No full test run, no build, no benchmark, no browser suite. Existing evidence reused and named below. |

### Evidence classes used below

| Tag | Meaning |
| --- | --- |
| **Execution verified** | Observed by running a command or script in this pass |
| **Source verified** | Observed in current source (path / line) |
| **Inferred risk** | Follows from the source but not demonstrated; not a confirmed defect |
| **Requires runtime verification** | Needs a real browser / GPU / device to confirm |

Severity: **CRITICAL / HIGH / MEDIUM / LOW / OPPORTUNITY**. Carry-over IDs use the prior audit's numbers (`#n`); new IDs are `TD2-nn`.

**Disclosure.** `TD2-01` is a defect in work the same assistant shipped and verified one commit earlier (`220fadf`). The earlier navigation check covered classic Orbit; this audit found a path it did not cover. It is reported at full severity.

---

## 1. Executive summary

**Verdict: sound for continued development; one fresh regression to fix before more preview work lands.** The architecture is intact: layer rules, cycle detector, atomic JSON writes, localhost guards and asset graph all hold against current source. The project grew about 10% in production code since `366bff2` (≈181k → ≈201.5k lines, 971 → 1010 files) with **no boundary breaches and no new silent-corruption paths found**.

| Area | Assessment |
| --- | --- |
| Architecture health | **Good.** No layer violation found; `architectureBoundaries` (cycle DFS, transitive neutral-layer checks) covers the rules. Preview multi-viewport glue sits in `src/editor/preview` + `src/runtime/viewport` without crossing a boundary. |
| Code quality / hygiene | **Good, with ratchet pressure.** 0 TODO/FIXME, `console.log/debug` in 4 files, 8 lint-disables, no `eval`/`new Function` (the one grep hit is a guard string). Four files sit 24–29 lines under the 1500-line cap. |
| Redundancy | **Moderate, localised.** Seven preview components each own a private `WebGLRenderer` (five of them also an `OrbitControls`) plus resize and rAF; the multi-viewport tick/render/bind wiring is now triplicated. One duplicated home-pose table. |
| Performance | **No measured problem in this pass; nothing was measured.** Source shows avoidable per-frame work in the preview tick even in single layout (`TD2-09`). Editor `main` chunk 2.63 MB (was 2.70). |
| Reliability / data | **Good for levels and JSON sidecars.** Residual binary/staging writes (`TD2-07`) **resolved 2026-12-18** via `atomicWriteFile` / `atomicWriteJson`. |
| Debt trajectory | **Flat on structure, rising on file-size ratchet and preview-scaffold duplication.** Lint flat at 115. Carry-over items unchanged. |
| Since 366bff2 | 7 of 16 prior findings resolved and still hold, 2 partial, 1 superseded/partial, 5 open (designer-deferred or size), 1 unable to verify, 0 silently regressed; **1 new regression** (`TD2-01`) and one finding worsened (`#3`). |

**Counts:** CRITICAL 0 · HIGH 1 · MEDIUM 2 · LOW 5 · OPPORTUNITY 2 (10 new/active findings).

**Does anything justify interrupting feature development?** Only `TD2-01`, and only as a small, immediate fix (≈1 hour) before the next preview/Characters/Animation change. It is a navigation regression in default mode, not data loss. Nothing else interrupts.

---

## 2. Baseline

| Item | Result | Evidence |
| --- | --- | --- |
| HEAD | `220fadf` on `main` | Execution verified |
| Working tree | Clean | Execution verified |
| Commits since `366bff2` | 14 | Execution verified |
| Tracked files / size | 2461 files; ≈526 MB working-tree bytes (`public/assets` 364 MB, `project-art` 92 MB, `docs` 33 MB, `.openart-staging` 15 MB, `src` 10 MB). Not comparable with the earlier "478 MB pack" figure (different metric). | Execution verified |
| Test files | 411 (3 not named in `TEST_MAP.md`) | Execution verified |
| `npm test` / lint / build | **Reused**, not re-run: full `npm test` ≥3666 pass, lint **115** warnings / 0 errors, `npm run build` green, all at this tree during the 2026-12-17 multi-viewport work (pre-commit of `220fadf`) | Reused evidence |
| `dist/` chunks | `main` 2.63 MB, `rapier` 4.13 MB, `three` 1.45 MB, `draco_decoder` 0.69 MB (dist built 2026-12-17 23:39, same tree) | Execution verified |
| `npm audit --omit=dev` | 0 vulnerabilities | Execution verified |
| `npm run assets:deps` | 475 nodes, 567 links, **0 dangling**, **0 Engine→Project** | Execution verified |
| CI | `.github/workflows/ci.yml`: test, lint, build, `smoke:software` (non-GPU) | Source verified |

---

## 3. Architecture

- **Layer rules hold.** No import of `runtime`/`editor` found from neutral layers in the files touched since `366bff2`; the enforcing test (`src/tests/architectureBoundaries.test.js`) includes comment stripping, `require()`, transitive checks and a production cycle DFS. *Source verified; test last run green with the full suite.*
- **Engine-neutral data.** The multi-viewport work stores plain arrays/strings (`bloodbound.editor.previewViewport.{characters,animation,skybox}.v1`), no Three.js objects. *Source verified.*
- **Player independence.** `src/player` still has no editor/ui/React imports (test-enforced). *Parity of newer features in `/player.html` was not re-exercised* (Auto task V-07).
- **Preview vs Level state ownership drifted** in one place: Level applies stored pane poses to cameras only on creation / mode change (`src/runtime/sceneView/viewportRendering.js:200-211`, `ensurePaneCamera`). The preview host applies them **every frame** (`src/editor/preview/attachPreviewMultiViewport.js:40`). That divergence is `TD2-01`.
- **Where debt accumulates fastest:** (1) the preview canvases (seven components with private render stacks, several at the line cap), (2) `src/editor` silent-catch/teardown idioms (181 of 292 empty catches), (3) the single `main` chunk.
- **Expensive decisions later:** each preview owning its own `WebGLRenderer` (14 renderer sites) caps how many previews can be live; a shared preview-renderer service would be the lever if previews multiply. Not needed now.

---

## 4. Code quality and hygiene

| Check | Result | Class |
| --- | --- | --- |
| TODO / FIXME / HACK in `src`, `vite-plugins` | 0 | Execution verified |
| `console.log` / `console.debug` | 4 files | Execution verified |
| `eval` / `new Function` | **None used.** `src/materials/materialAiPrompt.js:131` is a string guard that *rejects* `eval(` in AI output. | Source verified |
| `eslint-disable` | 8 | Execution verified |
| Unused dependencies | None found. `@types/react`, `@types/react-dom`, `@types/three` have zero references but are editor-typing devDependencies in a JS project (no `tsconfig`/`jsconfig` found). Leave alone unless the designer wants them removed. | Source verified |
| Empty `catch {}` | 292 (`src/editor` 181, `src/dev` 52, `src/runtime` 39, `src/ui` 16, `src/player` 7). Sampled server hits (`vite-plugins/assetFileApi.js:580,766,827,913,915,1152`) are **intentional best-effort rollback** (`try { unlink } catch {}`). Not a defect. | Source verified (sample) / Inferred risk (rest) |
| Listener add/remove imbalance | Investigated, **not a leak**: `dockTabTearOff.js:148-151` installs once per process behind `listenersInstalled`; `playCombatHud.js:146-163` binds to its own DOM nodes. | Source verified |
| Tracked clutter | `.openart-staging` 16 files / 15 MB are the `pbr-acceptance/` and `full-wall-*` fixtures that `TECHNICAL_STATUS.md` says are tracked on purpose. Not a finding. | Source verified |
| Files ≥1440 lines | `helpContent.js` 1690 (budgeted), `MeshyModelPreview.jsx` 1476, `previewRagdoll.js` 1475, `meshySession.js` 1474, `DefaultPawnCylinderPreview.jsx` 1471 | Execution verified |
| OAuth pending-URL file | `.google-drive-oauth-pending-url.txt` is written at project root (`googleDriveAuth.js:432`) and is git-ignored (`.gitignore:35`) | Source verified |

**Intentional compatibility, not obsolete:** `src/editor/viewport/viewportPrefs.js` re-export of the runtime module; legacy `phase2*` browser scripts under `public/dev/`; saved-but-ignored `postProcessing.exposure` fields.

---

## 5. Redundancy and consolidation

Recommended only where it materially helps (see `TD2-10`, `TD2-04`).

- **Preview scaffolding.** `new WebGLRenderer` appears in `TexturePreviewCanvas`, `MeshPreviewCanvas` (3), `ParticlePreviewCanvas`, `SkyboxPreviewCanvas`, `LensflarePreviewCanvas`, `DefaultPawnCylinderPreview`, `MeshyModelPreview`, plus four thumbnail bakers; `new OrbitControls` in `MeshPreviewCanvas` (2), `ParticlePreviewCanvas`, `SkyboxPreviewCanvas`, `DefaultPawnCylinderPreview`, `MeshyModelPreview`, `ragdollEditorOrthoBlit`; `guardWebGLContext` in 10 files. The multi-viewport bind/tick/render block is now copied across Meshy, DefaultPawn and Skybox. *Source verified.*
- **Home pose** is defined twice (`TD2-04`).
- **Leave alone:** the four thumbnail bakers (small, one-shot, different material/lighting needs); per-workspace help/encyclopedia tables.

---

## 6. Performance

### 6.1 Normal single-viewport use

- **Measured (reused):** `docs/perf/RENDER_BASELINE_2026-12-13.md` — planar reflectors dominate where in view, shadows second. **Not re-measured; predates 14 commits.** Nothing in those commits touches the Level render path except the viewport-prefs heal (`TD2-05`).
- **Build size (executed now):** `main` 2.63 MB. Down from 2.70 MB (366bff2). `rapier` 4.13 MB is the largest chunk; lazy-loading editor-only panels remains the unused lever (`#4`).
- **Source-based, not measured:** none for the Level view.

### 6.2 Preview workspaces (Characters, Animation, Skybox) — source-based only

- Every frame, even in the default **single** layout, the preview tick runs `syncPreviewPaneCameras` for all four pane cameras (`applyPanePose` allocates two `Vector3` and updates a matrix per camera), `clampViewportPrefs` twice (`previewMultiViewport.js:49` and `:124`) and `captureActivePreviewPanePose`. See `TD2-09`. Cost is small against a render but **unmeasured**.
- Inactive panels: Dockview is not using `renderer: 'always'` (stripped in `LevelDockWorkspace.jsx:231-235`, `schema.js:109-110`), so inactive previews unmount. Not runtime-confirmed (V-06).

### 6.3 Multi-viewport and heavy scenes

- Level quad view: scissor passes over one renderer; baseline predates this pass. Preview quad view: one scissor pass per pane on a private renderer. **No measurement exists** for either on this tree.

---

## 7. Reliability and data integrity

| Area | Result | Class |
| --- | --- | --- |
| Level / asset JSON writes | `atomicWriteJson` / `fsAtomicWrite.js` used for Drive tokens, Tripo/Meshy sidecars, LLM prefs, OpenAI session, registry | Source verified |
| Non-atomic remaining | `elevenLabsSession.js:131,169,386` (audio bytes), `openArtCli.js:370`, `tripoMcpSession.js:1315` (downloaded buffers), `openArtSession.js:573` (staging meta JSON) → `TD2-07` | Source verified |
| Schema gates | `assertSupportedCharacterSchemaVersion` present in `characterSchema.js`; tested | Source verified |
| Asset references | `assets:deps` 0 / 0; coverage test fails on untracked keys | Execution verified |
| Local APIs | All 24 plugins that register middleware reference a local-only guard; no wildcard CORS or `0.0.0.0` binding in `vite-plugins`, `vite.config.js`, `scripts` | Source verified (heuristic scan + rg) |
| Dependencies | `npm audit --omit=dev`: 0 | Execution verified |
| AI spend gates | **Not re-audited**; prior audit and tests (`tripoSpend`, `openArt*`, `elevenLabs*`) stand. No paid call made. | Reused evidence |
| WebGL context loss | `guardWebGLContext` in 10 files; `webglContextGuard` test | Source verified |
| Play/Stop, undo, async races | Not re-exercised; covered by `gameRuntimeLifecycle`, `history` and friends in the full suite | Reused evidence |
| Preview camera consistency | **Defect** `TD2-01` | Source + execution (mechanism) |

---

## 8. Tool and workflow consistency

- **Preview vs Level navigation parity** is the main inconsistency: Level keeps all Level-like gestures working; the preview multi-pane path drops two (`TD2-01`).
- **Overlay gizmo** in multi-pane previews is laid out against the canvas, not the active pane (`TD2-08`).
- Incomplete integrations presented as finished: none newly found. Visual Scripting, Dialogue, UI Editor, World Map remain empty placeholders (unchanged, designer-gated).

---

## 9. Tests and documentation

- **False confidence.** `previewMultiViewport.test.js` wiring/nav tests use `readFileSync` + `toContain` on source text, and the home-pose tests compare `homePoseForCameraMode` to itself. No test runs the per-frame sync against a camera moved by a pointer handler. This is how `TD2-01` shipped green (`TD2-03`). Repo-wide: 25 tests assert on source text, 276 `toBeTruthy/toBeDefined` assertions (`#11`, unchanged).
- **Doc drift.** `TECHNICAL_STATUS.md` §1 test row said 3658 / 409 files (actual 411 files, ≥3666 tests); `TEST_MAP.md` header says "Last verified (2026-12-08)" and omits `createProjectMenu`, `projectSessionBootstrap`, `skySceneLayout` (`TD2-06`). The status row was corrected in this change; TEST_MAP is left to Auto.
- No claim of completion found that source contradicts, other than the multi-viewport row's navigation statement, now caveated (see `TD2-01`).

---

## 10. Findings

### TD2-01 — HIGH — Preview pane cameras are re-applied from stale prefs every frame, discarding pointer-driven camera moves

- **Evidence class:** *Source verified* (call path and handlers); *Execution verified* (mechanism, below); *Requires runtime verification* (end-to-end feel in the browser).
- **Where:**
  - `src/editor/preview/attachPreviewMultiViewport.js:40` — `rebind()` calls `syncPreviewPaneCameras(cameraMap, prefs, …)` **unconditionally**, and `tickPerspectiveOrbit()` (`:121`) calls `rebind()` each frame; called from `MeshyModelPreview.jsx:1081`, `DefaultPawnCylinderPreview.jsx:1140`, `SkyboxPreviewCanvas.jsx:152`.
  - `src/editor/preview/previewMultiViewport.js:45-` — `syncPreviewPaneCameras` calls `applyPanePose` for every existing pane camera.
  - `src/runtime/viewport/viewportCameras.js:191-202` — `applyPanePose` sets `camera.position` and `lookAt` from the stored pane.
  - Pose is captured back into prefs only in `render()` (`attachPreviewMultiViewport.js:101-109`), i.e. at the end of the frame.
  - Pointer handlers in `src/editor/preview/previewLevelCamera.js` move the camera **between frames**: `applyCtrlOrbit` (Ctrl+drag, ~line 200) calls `controls.update()` in the handler; `applyDualElevateMove` (LMB+RMB strafe/elevate, lines 151-181) adds to `camera.position` inside the pointer handler.
  - Level does not do this: `viewportRendering.js:200-211` applies the pose only when the camera is created or its mode changes.
- **Evidence (mechanism run in this pass):** `syncPreviewPaneCameras` on a fresh map returns the pane camera at `[6, 5, 8]`; after adding `+3` to `y` (what a handler does) the position is `[6, 8, 8]`; the next-frame sync returns it to `[6, 5, 8]`. Free-look (rotation only) and classic OrbitControls survive because `controls.update()` re-derives orientation and runs after the sync; WASD survives because `update(dt)` runs after the sync too.
- **Consequence:** in the default Level-like mode on Characters, Animation and Skybox (multi-viewport host active in every layout, including `single`), **Ctrl+drag orbit and LMB+RMB strafe/elevate move the camera for one event and are reverted on the next frame.** Regression introduced by `220fadf`. The test suite stays green (`TD2-03`).
- **Recommended fix:** apply stored poses to cameras only when a camera is (re)created, the pane's camera mode changes, the active pane changes, the layout changes, or Reset is pressed — mirror `ensurePaneCamera`. Keep per-frame work to size/aspect updates only. Add a behaviour test (see `TD2-03`).
- **Effort:** Small. **Regression risk:** Medium (ortho frustum/aspect updates and pane switching must keep working; classic Orbit path must be re-checked).
- **Verification:** V-01 (browser), V-02 (unit test). **Model:** **Sonnet** (semantic change to sync rules plus the new test); Auto can then do V-01.

### TD2-02 — MEDIUM — Four files within 24–29 lines of the 1500-line ratchet (carry-over `#3`, worsened)

- **Evidence class:** Execution verified (line counts).
- **Where:** `src/editor/meshy/MeshyModelPreview.jsx` 1476, `src/runtime/ragdoll/previewRagdoll.js` 1475, `src/dev/meshy/meshySession.js` 1474, `src/editor/characters/DefaultPawnCylinderPreview.jsx` 1471. `fileSizeBudget.test.js` fails above 1500 for unlisted files.
- **Consequence:** the 220fadf multi-viewport wiring pushed two of these to the cap. The next feature in any of them forces a rushed split or a budget bump.
- **Recommended fix:** extract the shared preview scaffolding (renderer/resize/rAF/multi-viewport bind-tick-render) into one module used by Meshy, DefaultPawn and Skybox (`TD2-10`); split `meshySession.js` by concern when next touched. Do not split for its own sake.
- **Effort:** Medium. **Regression risk:** Medium (previews are GPU-lifecycle sensitive). **Verification:** `fileSizeBudget`, preview workspaces in browser (V-03). **Model:** Sonnet.

### TD2-03 — MEDIUM — Preview navigation tests give false confidence

- **Evidence class:** Source verified.
- **Where:** `src/tests/previewMultiViewport.test.js:70-78,84-87` (source-text `toContain` checks); `:37-39,63-66` (expects equal to `homePoseForCameraMode`, the function under test).
- **Consequence:** `TD2-01` and any future drift between `homePoseForCameraMode` and `resetPaneCameraView` pass CI.
- **Recommended fix:** add behaviour tests: (a) mutate a camera, call `rebind`/`syncPreviewPaneCameras` again with unchanged prefs, assert the live pose is preserved; (b) parity of `homePoseForCameraMode(mode)` with `resetPaneCameraView` for every mode.
- **Effort:** Small. **Regression risk:** None (tests only). **Verification:** new tests fail on `220fadf`, pass after `TD2-01`. **Model:** **Auto**.

### TD2-04 — LOW — Home-pose table duplicated

- **Evidence class:** Source verified.
- **Where:** `src/runtime/viewport/viewportPrefs.js:160-193` (`homePoseForCameraMode`, hard-coded directions, targets, distance 20) re-implements `src/runtime/viewport/viewportCameras.js:160-186` (`resetPaneCameraView`, `ORTHO_LOOK`, `MAP_CENTER`, `MAP_LOOK_AT`). The comment says "Matches"; nothing enforces it.
- **Consequence:** a future change to one silently diverges default pose from the Reset button.
- **Fix:** parity test now (`TD2-03`); single table only if a neutral home for `ORTHO_LOOK` is convenient. **Effort:** Small. **Risk:** Low. **Verification:** parity test. **Model:** Auto.

### TD2-05 — LOW — Viewport-prefs "factory pose" heal also runs for Level prefs

- **Evidence class:** Source verified (shared function); *Requires runtime verification* (effect).
- **Where:** `viewportPrefs.js:196-202` (`isFactoryPerspectiveHomePose`), `:306-311` inside `clampViewportPrefs`, which the Level editor also uses.
- **Consequence:** any Level ortho pane saved at exactly `[6,5,8]` → `[0,1.5,0]` is re-homed. Probably an improvement, but it is a Level behaviour change delivered by a preview-scoped commit and not recorded in the Level acceptance notes.
- **Fix:** confirm intent in V-04; record in `ACCEPTANCE_MULTI_VIEWPORT.md`. **Effort:** Small. **Risk:** Low. **Model:** Auto.

### TD2-06 — LOW — Status docs drifted

- **Evidence class:** Execution verified (file counts); Source verified.
- **Where:** `docs/TECHNICAL_STATUS.md` §1 test row (fixed in this change); `docs/TEST_MAP.md` header "Last verified (2026-12-08)" and three unmapped tests (`createProjectMenu`, `projectSessionBootstrap`, `skySceneLayout`).
- **Fix:** add the three tests to the map and refresh the header. **Effort:** Small. **Risk:** None. **Model:** Auto.

### TD2-07 — LOW — Binary downloads and one staging JSON are written non-atomically

- **Status:** **RESOLVED 2026-12-18.**
- **Evidence class:** Source verified (write sites); consequence **Inferred risk** (callers not traced to a "registered before complete" case).
- **Where:** `src/dev/elevenlabs/elevenLabsSession.js:131,169,386`; `src/dev/openart/openArtCli.js:370`; `src/dev/tripoMcp/tripoMcpSession.js:1315`; `src/dev/openart/openArtSession.js:573`.
- **Consequence:** a crash or kill mid-write leaves a truncated audio/mesh/staging file next to a valid-looking record. Rare; dev-machine only. JSON sidecars elsewhere are already atomic.
- **Fix applied:** route through `atomicWriteFile` / `atomicWriteJson` (`src/dev/fsAtomicWrite.js`); also Tripo MCP bake/ref and OpenArt job persist. **Verification:** V-05 (`fsAtomicWrite` binary + wiring tests).

### TD2-08 — LOW — ViewHelper overlay is placed for the whole canvas, not the pane

- **Status:** **RESOLVED 2026-12-18.**
- **Evidence class:** Source verified; *Requires runtime verification* (done in cleanup browser pass).
- **Where:** `previewLevelCamera.js` `layoutHelper` (~line 211) uses `canvas.clientWidth`; `renderOverlay` draws after the multi-pane pass.
- **Consequence:** in dual/quad layouts the gizmo sits at the canvas corner and may overlap a different pane than the active one. Cosmetic.
- **Fix applied:** `getPreviewActivePaneScissor` → `getOverlayScissor` on `attachPreviewLevelCamera` via `previewCameraRig`. Browser: Characters dual — gizmo in active left pane.

### TD2-09 — OPPORTUNITY — Avoidable per-frame work in the preview tick (unmeasured)

- **Status:** **RESOLVED 2026-12-18** (cache landed earlier; V-06 measured current baseline — no speculative opt).
- **Evidence class:** Source verified (calls); **Inferred risk** for any user-visible cost.
- **Where:** `previewMultiViewport.js:49,124` (`computePaneRects` → `clampViewportPrefs`), `:92` (`captureActivePreviewPanePose`), `viewportCameras.js:191` (`applyPanePose` allocations).
- **Consequence:** garbage and matrix updates every frame in the default single layout. Likely negligible next to the render; do not optimise before measuring.
- **Fix applied:** disappears largely with `TD2-01`; cache rects keyed on prefs/size. **Measured:** `docs/perf/PREVIEW_CHARACTERS_BASELINE_2026-12-18.md`.

### TD2-10 — OPPORTUNITY — Consolidate preview render scaffolding

- **Evidence class:** Source verified (sites); benefit **Inferred**.
- **Where:** see §5. Fixes the cause of `TD2-02`.
- **Fix:** one module owning renderer + resize + rAF + context guard + multi-viewport tick for the three keyed previews. Leave the thumbnail bakers. **Effort:** Medium. **Risk:** Medium. **Model:** Sonnet. Do after `TD2-01` and `TD2-03`.

---

## 11. Previous-audit follow-up (`366bff2`)

| # | Finding | Status now | Evidence |
| --- | --- | --- | --- |
| 1 | No CI browser/WebGL smoke | **Partially resolved** (unchanged) | `ci.yml` runs `smoke:software` only; GPU harness is manual (`public/dev/browserSmokeAcceptance.js`) |
| 2 | Runtime character animation / ragdoll absent | **Partially resolved / superseded** | NPC clip loop + ragdoll now in Play via `src/runtime/play/npcPlaySystem.js` (ROADMAP 2026-12-16). `AnimationMixer` is used **only** there; player-character animation still absent. `/player.html` parity not re-checked (V-07) |
| 3 | Monolith creep near 1500 | **Still open — worsened** | `TD2-02` |
| 4 | `main` chunk ~2.70 MB | **Still open** | 2.63 MB executed; lever unused |
| 5 | Pinned data debt | **Resolved** | `assets:deps` 0 / 0 executed |
| 6 / 9 | Non-atomic JSON sidecars | **Resolved** for JSON; residual binary/staging → `TD2-07` | source |
| 7 | Lensflare asset id at runtime | **Resolved** | `createThreeLight.js` resolve path present |
| 8 | Schema version stamping | **Resolved** | `characterSchema.js` assert + test |
| 10 | Lint warnings | **Partially resolved** (held at 115) | reused 2026-12-17 |
| 11 | Source-text / weak tests | **Still open** | 25 / 276; `TD2-03` |
| 12 | Import-cycle detector | **Resolved** | `architectureBoundaries` DFS present |
| 13 | Placeholder copy | **Unable to verify** (not re-inspected; doc claims resolved) | — |
| 14 | `LIVE_WORKSPACES` `'materials'` | **Resolved** | no match in `WorkspaceNav.jsx` |
| 15 | Repo weight | **Still open (designer-accepted)** | ≈526 MB tracked bytes; no pack re-measure |
| 16 | `dist` copies all assets | **Still open (designer-deferred)** | status doc |

**Regressions:** none of the prior fixes regressed. **New regression from recent work:** `TD2-01`. **Cleanup-caused problems:** none found.

---

## 12. Engineering recommendations

| Bucket | Items |
| --- | --- |
| Fix now | `TD2-01` (+ `TD2-03` tests in the same change) |
| Clean up soon | `TD2-02`/`TD2-10` before the next feature in Meshy/Characters preview; `TD2-04`, `TD2-06`, `TD2-07` |
| Optimise | Nothing until measured. `TD2-09` falls out of `TD2-01`. Lazy-load editor-only panels (`#4`) when startup matters |
| Consolidate | Preview scaffolding (`TD2-10`) only |
| Can wait | `TD2-05`, `TD2-08`, `#13`, `#15`, `#16` |
| Remove | Nothing. No dead code found that justifies deletion in this pass |
| Leave alone | Empty catch cleanups; `dockTabTearOff` singleton listeners; tracked fixtures in `.openart-staging`; thumbnail bakers; `@types/*` devDeps; `helpContent.js` budget |
| Fastest-growing debt | Preview components at the line cap; source-text tests |
| Expensive later | One private `WebGLRenderer` per preview; single `main` chunk |

---

## 13. Remediation tracking

| ID | Sev | Priority | Status | Verification required | Model |
| --- | --- | --- | --- | --- | --- |
| TD2-01 | HIGH | 1 — now | **PASS 2026-12-18** (source fix + V-02 tests + V-01 WebGL browser) | V-01, V-02 | Sonnet |
| TD2-03 | MEDIUM | 1 — with TD2-01 | **Done 2026-12-18** (behaviour + parity tests) | V-02 | Auto |
| TD2-02 | MEDIUM | 2 — before next preview feature | **PASS 2026-12-18** (splits landed; V-03 browser open/close / no canvas leak) | V-03 | Sonnet |
| TD2-10 | OPPORTUNITY | 2 — with TD2-02 | **PASS 2026-12-18** (rig + sky sync; V-03 browser) | V-03 | Sonnet |
| TD2-04 | LOW | 3 | **Done 2026-12-18** (parity test; two tables kept) | V-02 | Auto |
| TD2-06 | LOW | 3 | **Done 2026-12-18** (TEST_MAP header refreshed, 3 unmapped tests added) | doc diff | Auto |
| TD2-07 | LOW | 3 | **RESOLVED 2026-12-18** (atomic binary + OpenArt staging JSON; V-05 tests) | V-05 | Auto |
| TD2-05 | LOW | 4 | **PASS 2026-12-18** (V-04: factory heal + non-factory ortho preserved) | V-04 | Auto |
| TD2-08 | LOW | 4 | **RESOLVED 2026-12-18** (active-pane scissor ViewHelper; browser dual-pane) | V-01 | Auto |
| TD2-09 | OPPORTUNITY | 4 — only after TD2-01, measure first | **RESOLVED 2026-12-18** (cache already landed; V-06 measured — current baseline only) | V-06 | Auto |
| #1, #2, #4, #11, #15, #16 | carry | designer / backlog | **Open / partial** | see §11 | — |

### 13.1 Remediation notes (2026-12-18)

- **TD2-01.** `syncPreviewPaneCameras` now applies a stored pane pose only when a camera is created, its kind changes, or the stored pane differs from the pose stamped on the camera (`userData.previewPaneStamp`). Capture re-stamps the camera, so Ctrl-orbit and LMB+RMB elevate persist. Same idea as Level's `ensurePaneCamera`. Two related bugs fixed in the same change: ortho zoom compounded across frames (aspect updates now use the base `userData.frustumSize`), and the orbit pivot did not follow a Reset (`onPoseApplied` moves `controls.target`).
- **TD2-03 / TD2-04.** Behaviour tests in `previewMultiViewport.test.js` fail on the old sync and pass now (moved camera survives an unchanged-prefs sync; external pose applies once; capture stamps; ortho zoom does not compound; pivot follows). A parity test pins `homePoseForCameraMode` to `resetPaneCameraView` for every mode. The two tables are kept, not merged.
- **TD2-10.** `previewCameraRig.js` (nav bind, multi-viewport host, resize, pointer, update, render) is used by Meshy, DefaultPawn and Skybox previews; `previewSkySync.js` is used by Meshy and DefaultPawn. The Skybox preview kept its one `controls.update()` per frame; Meshy and DefaultPawn keep their two in classic mode (behaviour preserved on purpose, not a bug fix).
- **TD2-09.** Pane rects are cached per prefs object and the per-frame sync is skipped when prefs and size are unchanged. **Measured 2026-12-18** — see `docs/perf/PREVIEW_CHARACTERS_BASELINE_2026-12-18.md` (current baseline; historical pre-`TD2-01` comparison unavailable).
- **TD2-02.** The preview consolidation only helped two of the four files, so the other two got their own cohesive splits (verbatim moves, re-exported from the original path):
  - `MeshyModelPreview.jsx` 1476 → 1397, `DefaultPawnCylinderPreview.jsx` 1471 → 1394 (rig + sky sync). These two are still about 93% of the cap; the next feature in either needs another extraction.
  - `previewRagdoll.js` 1475 → 761 (`ragdollRig.js` pure rig, `ragdollCollisionHelpers.js`, sim stays).
  - `meshySession.js` 1474 → 837 (`meshySessionState.js`, `meshyStatus.js`, `meshyRigSession.js`).
- **TD2-07 (cleanup pass).** Binary / staging writes route through `atomicWriteFile(..., null)` / `atomicWriteJson`: ElevenLabs staging audio (3 sites), OpenArt CDN download, OpenArt staging meta + job persist, Tripo MCP download / bake / reference. `fsAtomicWrite` tests cover binary identity, failed-write prior survival, tmp cleanup, and source wiring.
- **TD2-08 (cleanup pass).** `getPreviewActivePaneScissor` + `getOverlayScissor` on `attachPreviewLevelCamera` pin the ViewHelper to the active pane corner (shared via `previewCameraRig`).
- **Layout-only Reset (cleanup pass).** `ViewportPaneChrome` always shows Reset; Max stays gated by `layoutOnly`.
- **Verification.** Automated (this cleanup): full `npm test`, lint ≤115, build, `assets:deps`, `smoke:software`. Browser (this pass): Skybox Reset / dual / quad; Characters Reset / ViewHelper / pose persist; V-05 / V-06 completed (see §13.2).

---

### 13.2 Browser verification (2026-12-18)

Real WebGL session against `npm run dev` at remediation tip `8042fa4` (IDE browser + CDP camera probes). Software smoke was **not** used as GPU evidence.

| ID | Result | Notes |
| --- | --- | --- |
| V-01 | **PASS** (extended cleanup) | Prior: Characters + Animation Orbit off; Ctrl+drag / LMB+RMB persist. **Cleanup:** layout-only **Reset** visible on Characters / Animation / Skybox (1 / 2 / 4 chips in single / dual / quad). Skybox: classic orbit by design (`controlsOnly`); moved pose persists across frames; Reset restores home `[6,5,8]`→`[0,1.5,0]`; dual/quad independent pane poses. Characters: Orbit off; pose persist + Reset; dual-pane ViewHelper sits in the active (left) pane. Focus control unchanged. |
| V-02 | **PASS** (prior + cleanup tests) | Behaviour + home-pose parity; cleanup adds Reset chrome, `getPreviewActivePaneScissor`, TD2-07 wiring tests. |
| V-03 | **PASS** | 10× Characters ↔ Animation ↔ Skybox open/close; canvas count oscillates 1–2 then returns to 1; no first-party console errors (synthetic pointer-capture noise excluded). Tripo Model + MeshyModelPreview (Animation) exercised with existing assets; no paid generation. Cleanup re-check: leaving Characters disposes `bb-mesh-preview-canvas` (0 remaining). |
| V-04 | **PASS** | Level quad ortho Top/Front/Right axis-aligned. `clampViewportPrefs`: ortho at factory `[6,5,8]` heals to axis home; non-factory front `[2,3,4]` preserved. Recorded in `ACCEPTANCE_MULTI_VIEWPORT.md`. |
| V-05 | **PASS** | `fsAtomicWrite` binary success/fail/tmp cleanup + provider source wiring; no paid calls. |
| V-06 | **PASS** (current baseline) | Characters single-pane: 10 s idle + 10 s orbiting pose updates recorded in `docs/perf/PREVIEW_CHARACTERS_BASELINE_2026-12-18.md`. Inactive preview loop stops on Level switch. Historical pre-`TD2-01` comparison **unavailable** (not reconstructed). |
| V-07 | **PASS** | `/player.html?level=ragdoll-test-room`: loads; NPCs visible; Reset NPCs returns standing pose; Force slider present; no player-character animation UI. |
| V-08 | **PASS** (prior) | TEST_MAP header + three unmapped tests; done in remediation commit. |

## 14. Verification tasks for Cursor Auto

Run after the Sonnet fix for `TD2-01`; none of these has been run in this audit.

| ID | Task | Pass criteria |
| --- | --- | --- |
| V-01 | Browser, `npm run dev`, Characters then Animation then Skybox, Orbit **unchecked**: Ctrl+drag orbit, LMB+RMB drag, RMB look, WASD, wheel, MMB pan, Reset; repeat in dual and quad; click-switch panes between perspective and ortho | Ctrl-orbit and LMB+RMB visibly move the camera and **stay** moved; no snap-back; classic Orbit checked still works |
| V-02 | `npx vitest run src/tests/previewMultiViewport.test.js src/tests/previewLevelCamera.test.js src/tests/multiViewport.test.js src/tests/viewportCameras.test.js` after adding the `TD2-03` tests | New tests fail on `220fadf`, pass after the fix; parity test covers all camera modes |
| V-03 | After any `TD2-02`/`TD2-10` refactor: `npm test`, `npm run lint` (≤115), `npm run build`, `npm run smoke:software`; browser Play/Stop and open/close the three previews 10 times | No WebGL context warnings; no leaked canvases (check `document.querySelectorAll('canvas').length` returns to baseline) |
| V-04 | Level editor, quad layout on a fresh viewport prefs and on a level with saved ortho panes | Top/Front/Right are axis-aligned; user-orbited ortho panes are **not** reset; note result in `ACCEPTANCE_MULTI_VIEWPORT.md` |
| V-05 | Run `fsAtomicWrite` plus provider session tests after routing `TD2-07` writes through the atomic helper; no paid calls | Tests pass; no temp files left in staging dirs |
| V-06 | Chrome DevTools performance capture of Characters preview, single layout, 10 s idle and 10 s orbiting; record frame time and allocations before/after `TD2-01`; switch to another workspace and confirm the preview rAF loop stops | Numbers recorded in `docs/perf/`; no running preview loop in an inactive workspace |
| V-07 | `/player.html?level=ragdoll-test-room`: NPC loops clip, hitscan ragdoll works; confirm there is still no player-character animation | Matches ROADMAP 2026-12-16 claims |
| V-08 | Add the three unmapped tests to `docs/TEST_MAP.md` and refresh its header | `TEST_MAP` names all 411 test files |

---

## 15. Coverage, commands and limitations

**Reviewed:** `AGENTS.md`, `MISSION.md`, `TECHNICAL_STATUS.md` (§1 and index), `ROADMAP.md` (audit/NPC lines), `TEST_MAP.md`, the full `366bff2` audit, `.github/workflows/ci.yml`, all preview multi-viewport sources, `previewLevelCamera.js`, `viewportCameras.js`, `viewportPrefs.js`, `viewportRendering.js` (pose application), layout renderer settings, `dockTabTearOff.js`, representative `vite-plugins` and `src/dev` write sites.

**Commands executed (read-only):** `git status/log/ls-files`; two Node metric scripts (line counts, dependency references, tracked sizes, TEST_MAP names, listener counts, test-quality counts); one inline Node script importing `previewMultiViewport.js` to demonstrate the pose overwrite; `rg` scans (renderers, OrbitControls, guards, CORS/binding, writeFile sites, empty catches, console, TODO); `npm audit --omit=dev`; `npm run assets:deps`; file stat on `dist/`.

**Not run:** `npm test`, `npm run lint`, `npm run build`, `smoke:software`, any browser session, any benchmark, any paid call.

**Limitations:**
- Test, lint and build results are from the 2026-12-17 session at this same tree and were not repeated.
- `TD2-01` end-to-end behaviour in a real browser is unconfirmed; the mechanism is execution verified.
- No GPU or frame-time measurement of preview workspaces exists.
- AI spend gates, Play/Stop soak, undo memory growth and large-project scaling were not re-audited; prior evidence stands.
- Empty-catch sites were sampled, not all read.
