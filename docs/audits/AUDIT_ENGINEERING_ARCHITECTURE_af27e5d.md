# BloodBound3D: Comprehensive Engineering and Architecture Audit

| Field | Value |
| --- | --- |
| Audited commit | `af27e5d` (`main`, equal to `origin/main`) |
| Commit subject | Stop tracking editor-local sticky notes; keep them out of git. |
| Commit date | 2026-12-03 |
| Audit date | 2026-12-03 |
| Working tree at audit | Clean (tracked files). This report file is the only new file, and it is uncommitted. |
| Previous audit | `docs/audits/AUDIT_ENGINEERING_ARCHITECTURE_45975fd.md` (findings re-checked in §5.2) |
| Scope | Read-only. No source, dependency, asset, or roadmap changes. |
| Method | Source inspection by grep and file reads; `npm test`, `npm run lint`, `npm run build`. No interactive browser verification and no paid AI generation. |

## Remediation status (updated 2026-12-11)

The audit body below is the original text. This table tracks what has since changed. Living status: `docs/TECHNICAL_STATUS.md` (Engineering audit fixes / F3).

| ID | Status |
| --- | --- |
| DOC-1 / DOC-2 / AG-1 | **Fixed** — `TECHNICAL_STATUS.md` / `TEST_MAP.md` kept current; `AGENTS.md` now states the full boundary test (neutral layers ↛ runtime/editor + Three/React/Rapier; runtime ↛ editor; player closure). |
| P-2 / F-PLAY-02 | **Fixed** — Play `stop()` is exception-atomic and always returns to edit; frame errors no longer kill the loop (`gameRuntimeLifecycle`). |
| API-1 / F-API-01 | **Fixed** — character / animation / ragdoll / material / prefab / lensflare / skybox create (and character / animation delete) validate ids; `requireSafeEntityId` / `isSafeEntityId` (`devApiIdSafety`). |
| L-5 (binary writes) | **Fixed** — binary writes in `vite-plugins` use `atomicWriteFile`. |
| Plugin size | **Fixed 2026-12-11** — `assetFileApi.js` / `projectArtApi.js` split under the 1500-line ratchet (`assetRegistryCore`, `assetResourceOps`, `projectArtStore`, `projectArtLibraryOps`). |
| Neutral placement / F-ARCH-01 follow-on | **Fixed 2026-12-11** — `surfaces`, `brushBoolean`, `uvMapping`, `wallOpenings`, `wallEndpoints` moved to `src/geometry/`; boundary test forbids neutral → runtime/editor (direct + transitive). |
| F3 (foundation audit quad FPS) | **Closed for the editor 2026-12-11** — clean-load Integrated four panes ~60 FPS; earlier sub-30 figures superseded. |
| schemaVersion re-stamp | **Kept** (designer): character/animation files still stamp the current version on every write. |
| Runtime animation / ragdoll | **Not started** (designer): stays a roadmap / Characters-in-Play item. |
| Listener add/remove gap | **Closed (no leak)** — `{ once: true }`, dispose-with-object, and page-lifetime listeners explain the count. |
| Lint | **114** first-party warnings (2026-12-11; down from 119). Residual are deliberate mutable-world / refs patterns. |

---

## 1. Executive assessment

BloodBound3D's technical health is **good for its phase**. The codebase keeps its main promises: authored levels are engine-neutral JSON, the standalone player runs without the editor, the neutral layers are now checked for Three.js and React imports through their whole import closure, and the Skybox feature was added without new Three.js-flavoured data.

The main problems are not in the architecture. They are:

1. **Documentation drift.** The test counts, lint counts and sticky-notes status in `docs/TECHNICAL_STATUS.md` and `docs/TEST_MAP.md` are stale, and they disagree with each other. This is the open prior finding F-DOC-01, and it now also misstates the sticky-notes file, which was untracked in `af27e5d`.
2. **Dev-API path handling.** The character and animation write endpoints build file paths from unvalidated client ids. They are localhost-only and CSRF-guarded, so the exposure is limited to the local user, but the prior audit's fix is only half done.
3. **Play lifecycle edges.** `stop()` is still not exception-atomic, and the World Settings write path is not gated during the async Play start window (§4.1).
4. **Skybox data duplication.** The Skybox definition lives both in its JSON file and in the registry `meta`. Runtime reads the registry copy, so a failed registry write leaves the two out of step (§4.6).

None of these blocks the next phase. The recommendation is **targeted cleanup first** (§10), which is roughly one to two focused days, and then continue development.

### Answers to the closing questions

| Question | Answer |
| --- | --- |
| Is the architecture fundamentally sound? | **Yes.** Core, serialization, rules, geometry and components are Three-free (test-enforced, transitive). Levels are engine-neutral JSON. The standalone player is a real proof. |
| Is anything blocking the next phase? | **No confirmed blocker.** The open items are cleanup and verification, not rewrites. |
| Are there embedded architectural mistakes? | **A few, none fatal.** The World Settings write path ignores the Play-start window. Skybox data is held twice. Animation playback exists only in the editor (`src/editor/animation/clipThreeBridge.js`), so the player cannot run clips yet. |
| Is the code becoming unnecessarily complex? | **Partly.** Several 800–1,400 line files remain (§4.8). The new Skybox code is small and well separated. |
| Correct now? | Tests pass (1,887 / 1,887). Build passes. Lint is at baseline (155 warnings, 0 errors). The docs are not correct about counts or sticky notes. |
| Recommendation | **Targeted cleanup first**, then the next phase (§10). |

---

## 2. Verified repository baseline

### 2.1 Git state

- Branch `main`, HEAD `af27e5d`, equal to `origin/main`.
- `git status`: clean for tracked files.
- Untracked and ignored: `.editor-local/sticky-notes.json` (kept local by `.gitignore` lines 44–45).
- Commits since the previous audit (`45975fd`): 22. Most are Content Browser, Characters, Play controllers, Skybox and workspace work. Three are explicit audit fix passes (`f46530d`, `c7fc02a`, `0b6c3c2`).
- Known history note: `b9d3907` (Skybox) also carries unrelated `public/assets/registry.json` changes, including a `level_untitled` removal. Not revertible without a history rewrite; recorded here only.

### 2.2 Size and shape

| Metric | Value |
| --- | --- |
| Tracked files | 1,430 |
| Tracked files under `src/` | 799 (`src/tests/` 224 incl. tests and fixtures) |
| Lines in `src/**/*.js` and `*.jsx` | ~155,400 |
| Test files | 223 (`src/tests/*.test.js`) |
| Source-text test files (`readFileSync` in tests) | 56 |
| `.skip`, `.only`, `.todo` in tests | 0 |
| Browser / e2e test suite | None in repo |

Largest source files (lines): `src/ui/hoverHelp/helpContent.js` 1,617 (over the 1,500 budget, the only one left over it), `src/editor/Viewport.jsx` 1,382, `src/dev/meshy/meshySession.js` 1,344, `src/editor/projectArt/ProjectArtLibraryPanel.jsx` 1,275, `src/editor/assets/AssetBrowserContext.jsx` 1,141, `src/editor/EditorContext.jsx` 1,062, `src/runtime/PhysicsWorld.js` 1,037.

### 2.3 Automated verification (executed this audit)

| Command | Result |
| --- | --- |
| `npm test` | **223 files, 1,887 tests: all pass** (~12 s). Stderr contains jsdom "HTMLCanvasElement getContext() not implemented" notices; these are expected noise, not failures. |
| `npm run lint` | **155 warnings, 0 errors.** Rule split: `react` 108, `react-hooks` 45, `eslint` 2. Zero warnings in the new Skybox files. `AssetBrowserContext.jsx` has 9 (`revision` dependency pattern, documented as deliberate). |
| `npm run build` | **Passes** (`✓ built in ~1s`). Two `INEFFECTIVE_DYNAMIC_IMPORT` warnings (`src/editor/meshy/meshyUiStore.js`, `src/runtime/gltfCompression.js`). Low, see M-10. |

### 2.4 Documentation vs reality (contradictions)

| Doc | Claim | Actual (this audit) | Severity |
| --- | --- | --- | --- |
| `docs/TECHNICAL_STATUS.md:51` | "Tests now **1400 / 159 files**" | 1,887 / 223 | Medium (F-DOC-01, still open) |
| `docs/TEST_MAP.md:7` | "Last verified: **1697 tests / 199 files**" | 1,887 / 223 | Medium |
| `docs/TECHNICAL_STATUS.md:13` | lint "**161** … at `fa2957b` audit" | 155 | Low |
| `docs/TECHNICAL_STATUS.md:53` | "159 → 145" | 155 | Low |
| `docs/TECHNICAL_STATUS.md:97` | sticky notes "**git-tracked**" in `.editor-local/sticky-notes.json` | Untracked since `af27e5d` (`.gitignore:44–45`) | Medium (introduced by the last commit) |
| `AGENTS.md` (Layer rules) | Boundary test "enforces only" core→runtime/editor and runtime→editor | `architectureBoundaries.test.js:196–213` also enforces that the neutral closure has no `three`, `react` or `@dimforge` imports | Low (doc is stale in the safe direction) |
| `AGENTS.md` (Layer rules) | Neutral layers listed as `core, components, serialization, rules, geometry` | `src/skybox/` is a new engine-neutral folder that is not in the enforced list (`architectureBoundaries.test.js:200`) and not in AGENTS.md | Low–Medium (M-5) |
| `docs/TECHNICAL_STATUS.md:52` | `EditorContext` "~1,000" lines | 1,062 | Low |

Verified consistent: workspace order in `TECHNICAL_STATUS` / `ROADMAP` matches `src/editor/layout/layoutPrefs.js` (1 Level Editor … 12 Skybox); `ROADMAP` item 12 describes the Skybox as live v1; `TEST_MAP` lists `skyboxAssets` and `materialEditorWindow`.

---

## 3. Architectural assessment

### 3.1 What holds

- **Engine-neutral authored data.** Skybox JSON (`public/assets/skyboxes/*.json`) and the registry meta store plain fields: an image asset id, a colour string, numbers and light parameters. No Three.js class names. `src/skybox/SkyboxDefinition.js:1` imports only `../core/ids.js`.
- **Neutral closure is Three-free.** `architectureBoundaries.test.js:196–213` walks the transitive import closure of `core`, `components`, `serialization`, `rules`, `geometry` and fails on `three`, `react`, `react-dom`, `@dimforge`. This closes prior finding F-ARCH-01.
- **Standalone player is a real proof.** `src/player/` has no editor, UI, tutorial or React imports, test-enforced (`architectureBoundaries.test.js`, "standalone player closure"). Skybox levels were checked in the player (verified in the previous session with a temporary level).
- **Undoable world edits.** `updateWorldScene` (`src/editor/provider/useComponentAndWorldEditing.js:218`) goes through `HistoryStack` by default (`undoable = true`), which matches AGENTS.md.
- **Skybox preview lifecycle.** Each preview owns its handle (`applySkyboxDefinition` returns `dispose()`), restores previous `scene.background` / `scene.environment` on dispose, and does not dispose the shared equirect texture (`src/runtime/previewSky.js:78–140`). The per-preview `skyHandle?.dispose()` is called in the cleanup of `MeshPreviewCanvas.jsx`, `MeshyModelPreview.jsx`, `DefaultPawnCylinderPreview.jsx` and `SkyboxPreviewCanvas.jsx`.
- **Shared equirect cache.** `src/runtime/environmentMapCache.js` centralises HDR/EXR loads with a retryable cache, and marks shared textures as shared.

### 3.2 Structural gaps (readiness vs completeness)

- **Gameplay runtime is still thin.** The player can load Characters for Play binding (`src/player/loadCharacter.js`, Play controller pawns). Animation clip playback (`AnimationMixer`) appears only in editor code: `src/editor/animation/clipThreeBridge.js`, `src/editor/meshy/MeshyModelPreview.jsx`, `src/editor/characters/listMeshAnimationClips.js`, `src/editor/meshy/previewTestClips.js`. Prior findings F-CHA-02 and F-CHA-03 are still open.
- **No Rapier character controller.** The player uses hand-rolled movement on top of `PhysicsWorld`. No `KinematicCharacterController` usage in `src/` (F-PHY-03, still open; an intentional choice until there is evidence it is wrong).
- **No GPU context-loss handling.** No `webglcontextlost` / `webglcontextrestored` handler anywhere in `src/` (F-RND-07, still open). See M-4.

---

## 4. Detailed subsystem findings

### 4.1 Core, serialization, undo, Play

Confirmed:

- **P-1 (Medium, F-PLAY-01 partly open). World Settings writes are not gated during the Play start window.** `GameRuntime.play()` sets `_playPending = true` (`src/runtime/GameRuntime.js:281`) and takes `serializeLevel(this.world)` as the authored snapshot before `await this.physics.init()`. The editor's gate for most edits checks `runtimeRef.current?.isPlayActive`, which includes the pending window (`src/editor/EditorContext.jsx:335, 343, 833, 841, 857`). But `updateWorldScene` checks only `mode === 'play'` (`useComponentAndWorldEditing.js:220`). So a World Settings change made during `physics.init()` is allowed, and at `stop()` `_applyAuthoredSnapshot` restores the pre-Play snapshot, so that change is silently discarded. **Needs a browser check** (the window is the Rapier WASM load: short on warm loads, longer on cold loads). Fix: use `isPlayActive` in `updateWorldScene`, or re-snapshot at commit.

- **P-2 (Medium, F-PLAY-02 still open). `stop()` is not exception-atomic.** `src/runtime/GameRuntime.js:432–447` calls `_stopLoop()`, `_disposePlayerSession()`, `physics.dispose()` and `_applyAuthoredSnapshot()` in sequence with no `try/finally`. If one throws, `mode` stays `'play'` and `authoredSnapshot` is not cleared. The `play()` error path already does this correctly (`_abortPlaySession`, line ~343). Fix: mirror that pattern in `stop()`.

- **P-3 (Low, F-PHY-04, partly open).** `GameRuntime._update` wraps only `_beforeFrame` in `try` (`GameRuntime.js:583–592`). The Play branch (`player.update`, `physics.step`, `render`) is unguarded. A throw there stops the frame loop, with no recovery. This is a judgment call (a loop that dies loudly is easy to see), so it is recorded as Low.

- **P-4 (Positive).** The `play()` start path is exception-aware: `_playToken` cancels a superseded start, `_abortPlaySession()` undoes a half-started Play, and `_playPending` is cleared in `finally` (`GameRuntime.js:279–343`).

### 4.2 Skybox data and API (new)

- **S-1 (Medium). Client id is used in the file name, and the registry is overwritten by id across kinds.** `createSkyboxAsset` (`vite-plugins/assetFileApi.js:1563–1606`) takes `id = body.id || sky_…` (`:1564`) and writes `${id}.json` into the Skyboxes folder (`:1577`). The path is contained by `resolveSafeAssetPath` (`resolveContainedPath`, so no escape from `public/assets`). But the id is not sanitized, so `a/b` makes a sub-folder, and the registry insert `registry.assets.findIndex((a) => a.id === id)` (`:1598–1599`) replaces **any** kind with that id. The controller creator already has a comment about this exact risk (`createControllerAsset`: "A client-supplied id could replace a built-in or another kind's registry entry."). Fix: reject ids that are not `[A-Za-z0-9_-]+`, and require `kind === 'skybox'` in the `findIndex`. Effort: small.

- **S-2 (Low). Failed-create cleanup can delete a pre-existing file.** `createSkyboxAsset` unlinks `full` if `mutateRegistry` throws (`:1600–1603`). If `body.id` matched an existing Skybox, the original file is removed. Fix with S-1.

- **S-3 (Medium). Two sources of truth for a Skybox.** `updateSkyboxAsset` writes the JSON file and then the registry (`:1609–1632`, both inside `mutateRegistry`). Runtime reads the registry copy: `skyboxFromRegistryEntry(entry)` uses `entry.meta` (`src/skybox/SkyboxDefinition.js:134–140`), and `getSkyboxDefinition` is synchronous from the registry (`src/editor/assets/AssetBrowserContext.jsx:753–755`). Only `GET ?action=skybox` reads the file. If `writeRegistry` fails after the file write, the file and the runtime disagree until the next save. The same meta-copy pattern is used by other kinds (materials, lensflares), so this is a known style, but the Skybox is the first where the meta is the full definition. Decide which is authoritative and document it, or add a consistency check on load.

- **S-4 (Medium, design question). A flat Skybox clears the level's HDR environment.** `worldSceneWithSkybox` sets `environmentAssetId: hasImage ? skybox.imageAssetId : null` (`src/skybox/skyboxWorldScene.js:23`). So a level with its own HDR loses that HDR when the designer picks a flat colour Skybox. That is the intended result of "the Skybox replaces the background and environment," but it is a design decision, so per AGENTS.md it should be confirmed with the designer. Recorded as a question, not a defect.

- **S-5 (Low). Missing Skybox id is a silent fallback at runtime.** `WorldEnvironmentController.apply` resolves `skyboxAssetId` (`src/runtime/WorldEnvironmentController.js:93–102`). If the id is missing or the resolver throws, `worldSceneWithSkybox` returns the authored scene unchanged (`skyboxWorldScene.js:13`). The World Settings dropdown shows "(missing)" (`src/editor/details/WorldSettings.jsx:142–143`), but nothing is logged at runtime and the player does not warn. Fix: a `console.warn` once per id, and an entry in the level's load warnings.

- **S-6 (Low). `skyboxAssetId` is not validated on load.** `src/core/World.js:394–397` only normalizes to `null` or `String(value)`. This is consistent with other asset-reference fields (silent fallback), so it is recorded with S-5.

- **S-7 (Positive).** Skybox definition normalization (`normalizeSkyboxDefinition`, `SkyboxDefinition.js:87–95`) clamps rotation, exposure and intensity to documented limits.

### 4.3 Rendering and GPU lifecycle

- **R-1 (Medium, F-RND-07 open). No WebGL context-loss handling.** Zero matches for `webglcontextlost` in `src/`. A context loss leaves a blank canvas, with no restore path.

- **R-2 (Medium). Many WebGL contexts per workspace.** There are 13 `new THREE.WebGLRenderer` sites (`rg` over `src/`, excluding tests). Preview surfaces each own one: `MeshPreviewCanvas.jsx:130, 392, 544`, `SkyboxPreviewCanvas.jsx:28`, `MeshyModelPreview.jsx:218`, `DefaultPawnCylinderPreview.jsx:97`, `LensflarePreviewCanvas.jsx:31`, `TexturePreviewCanvas.jsx:62`, plus bake helpers. Browsers cap live WebGL contexts (commonly around 16). The Skybox work adds one more preview surface, and each HDR preview builds its own PMREM (`environmentMapCache.js:56–58`). Not yet measured with several previews mounted. Mitigation options (not recommended before measurement): one shared offscreen renderer for thumbnails; bounded preview count.

- **R-3 (Low). HDR equirect is uploaded per renderer.** The shared equirect cache (`environmentMapCache.js`) holds textures that are never disposed by previews. Each renderer context re-uploads them, and `renderer.dispose()` does not free those GPU copies. In practice this is bounded by the number of contexts (R-2). Measure before changing.

- **R-4 (Positive, F-RND-04 likely improved).** Shadow updates are now policy-gated: `shadowMap.autoUpdate = false` and `needsUpdate` only when shadows must refresh (`src/runtime/sceneView/sceneSettings.js:511–529`). Not re-measured here.

- **R-5 (Low, F-RND-01/02, not re-verified).** Per-slot material clones and the lack of a material cache were not re-checked in this pass.

### 4.4 Physics

- **PH-1 (Open, F-PHY-03 by design).** Hand-rolled player movement, no Rapier `KinematicCharacterController` in `src/`. Keep until there is a concrete failure.
- **PH-2 (Open, F-PHY-02).** No physics render interpolation was added. Not re-measured.
- **PH-3 (Positive).** `PhysicsWorld.dispose()` is called on Stop, on aborted Play and on world swap (`GameRuntime.js:294–300, 332, 425, 441`), and the start path guards against stale completions (`_playToken`).

### 4.5 Level construction, geometry

Not re-audited in depth in this pass (no changes since `45975fd` in `src/geometry/` beyond the prior audit's fixes). The prior findings F-GEO-01 to F-GEO-04 are **not re-verified** here; treat them as open until checked.

### 4.6 Dev file APIs (`vite-plugins/`)

- **API-1 (Medium, F-API-01 partly open). Character and animation writes trust client ids.**
  - `charactersApi.js:71` builds `id` from `body.id` with no pattern check. It is written with `path.join(CHAR_ROOT, \`${character.id}.json\`)` at `:88`, and the update path at `:112`. A `..` in the id therefore writes outside `public/characters/`.
  - `animationsApi.js:67` does the same. Writes at `:86` and `:119` use `path.join(ANIM_ROOT, …)`.
  - The **read** helpers are guarded: `readCharacter` rejects `..`, `/` and `\` (`charactersApi.js:275–276`), and `animationsApi.js:201–202` does the same.
  - Exposure: both routers are gated by `isLocalDevHost` (`charactersApi.js:41`, `animationsApi.js`), which blocks LAN, DNS rebinding and cross-site requests (`vite-plugins/fsSafety.js:137–175`). So the attack needs the local user, but a path escape is still a real defect.
  - Fix: apply the same id-pattern check as the read helpers in create and update, and route writes through `resolveContainedPath`. Effort: small.

- **API-2 (Positive).** `assetFileApi.js` routes every write through `resolveSafeAssetPath` (`resolveContainedPath`), and `isLocalDevHost` is applied to the routers reviewed (`assetFileApi`, `charactersApi`, `animationsApi`, `levelFileApi`, `meshyApi`, `openArtApi`).

### 4.7 Editor, Content Browser, layout

- **E-1 (Positive, F-ED-01 closed).** `src/ui/AppErrorBoundary.jsx` is wired in `src/main.jsx` and tested (`appErrorBoundary.test.js`).
- **E-2 (Low). `AssetBrowserContext.jsx` is 1,141 lines** and holds the `assetResolver` memo with ~9 dependencies, plus the Skybox, Lensflare, Controller, Material and Prefab CRUD. It is not on the do-not-grow list, but it is large. The 9 lint warnings there are the documented `revision` pattern.
- **E-3 (Low, F-ED-02 open).** Library edits (Characters, Animation) are still not undoable. Skybox saves are workspace drafts with Save/Revert and a leave guard (`SkyboxWorkspace.jsx`), which is the same policy as Materials and Lensflare.
- **E-4 (Low). Casing inconsistency in `public/assets`.** On disk, `lensflares/`, `materials/`, `meshes/`, `prefabs/`, `skyboxes/`, `textures/` are lowercase, while the canonical kind roots in `src/assets/assetDiskLayout.js:20–31` are capitalised (`Lensflares`, `Skyboxes`, …), and `Levels/`, `Controllers/`, `Environments/` are capitalised. `alignKindRootCase` (`assetFileApi.js:765–777`) makes this work on Windows and on Linux where the folder already exists. It is still a cross-platform hazard (M-6).

### 4.8 Code quality and complexity

- Largest files above 1,000 lines: `helpContent.js` (1,617, over the 1,500 budget, the only one), `Viewport.jsx` 1,382, `meshySession.js` 1,344, `ProjectArtLibraryPanel.jsx` 1,275, `AssetBrowserContext.jsx` 1,141, `EditorContext.jsx` 1,062, `PhysicsWorld.js` 1,037. The fileSizeBudget test blocks regrowth of the rest.
- Skybox code is small (`SkyboxDefinition.js`, `skyboxWorldScene.js`, `previewSky.js`, `SkyboxWorkspace.jsx`, `SkyboxPreviewCanvas.jsx`). No new large files.
- `previewSky.js` and `WorldEnvironmentController.js` both implement equirect → PMREM logic (one for previews, one for the level). They use the same `environmentMapCache.js` helpers, so the duplication is small and deliberate (the level owns its target, previews own theirs).

### 4.9 Testing

- **T-1 (Positive).** 223 files, 1,887 tests, all passing. Component tests in jsdom (`detailsPanelSections`, `detailsPanelWiring`, `projectArtPanels`) render real React components.
- **T-2 (Medium, F-TEST-04 open). Source-text assertions.** 56 test files read source with `readFileSync`. `skyboxAssets.test.js` uses a `read()` helper over source files (`skyboxAssets.test.js:31`) for several of its assertions (for example, checks that `previewSky.js` contains specific strings). These pass for the wrong reasons if code is renamed. Keep the behavioural tests (for example, `worldSceneWithSkybox`, `setPreviewSkyLibrary`) and replace the text checks over time.
- **T-3 (Medium, F-TEST-02 open). No automated browser or SceneView smoke test.** Browser checks are manual and documented in `docs/ACCEPTANCE_*.md`.
- **T-4 (Low). Skybox acceptance gaps.** Browser verification did not cover: the World Settings dropdown itself (reached only by temporary level file), Play with a Skybox in the editor, exposure / rotation / ground colour save round-trip, New / Duplicate in the workspace, Animation / Meshy / PBR pickers with an HDR Skybox.
- **T-5 (Low). Test coverage for failure paths.** No test covers the Play `stop()` throw path (P-2), the dev API traversal (API-1), or the missing-Skybox fallback (S-5).

### 4.10 Documentation and roadmap

- See §2.4. The roadmap itself is accurate: Phase 2G, World Map, Visual Scripting, Dialogue and UI Editor are marked reserved or not started, and Skybox is live v1.

---

## 5. Findings register

Severity key: **Critical** blocks correctness or ships data loss; **High** will bite soon; **Medium** real defect or risk with a clear fix; **Low** cleanup or judgment call.

No Critical or High findings were confirmed in this pass.

### 5.1 New or confirmed in this audit

| ID | Sev | Finding | Evidence | Effort |
| --- | --- | --- | --- | --- |
| P-1 | Medium | World Settings writes allowed during the Play start window; discarded on Stop | `GameRuntime.js:281`, snapshot before `physics.init()`; `useComponentAndWorldEditing.js:220` checks only `mode`; `EditorContext.jsx:335` checks `isPlayActive` | S |
| P-2 | Medium | `stop()` not exception-atomic | `GameRuntime.js:432–447` | S |
| API-1 | Medium | Character and animation create/update use unvalidated ids in paths | `charactersApi.js:71, 88, 112`; `animationsApi.js:67, 86, 119`; read guards at `charactersApi.js:275–276` | S |
| S-1 | Medium | Skybox id unsanitized; registry insert overwrites any kind with that id | `assetFileApi.js:1564, 1577, 1598–1599` | S |
| S-3 | Medium | Skybox held in two places (JSON file and registry meta); runtime reads registry | `assetFileApi.js:1609–1632`; `SkyboxDefinition.js:134–140`; `AssetBrowserContext.jsx:753–755` | M |
| S-4 | Medium (design) | Flat Skybox clears a level's HDR environment | `skyboxWorldScene.js:23` | Decision only |
| R-1 | Medium | No WebGL context-loss handling | no `webglcontextlost` in `src/` | M |
| R-2 | Medium | One WebGL context per preview, each with its own PMREM; not measured with several mounted | 13 `new THREE.WebGLRenderer` sites | M (measure first) |
| M-6 | Medium | Mixed-case kind folders under `public/assets`; canonical roots capitalised | `assetDiskLayout.js:20–31`; `assetFileApi.js:56, 765–777`; `public/assets/` listing | S (verify on Linux) |
| M-5 | Low–Medium | `src/skybox` not in the enforced neutral list or AGENTS.md | `architectureBoundaries.test.js:200` | S |
| DOC-1 | Medium | Test counts stale (TECHNICAL_STATUS 1400/159; TEST_MAP 1697/199; actual 1887/223) | §2.4 | S |
| DOC-2 | Medium | Sticky notes described as git-tracked; untracked since `af27e5d` | `TECHNICAL_STATUS.md:97`; `.gitignore:44–45` | S |
| S-2 | Low | Failed Skybox create can delete a pre-existing file | `assetFileApi.js:1600–1603` | (with S-1) |
| S-5 | Low | Missing Skybox id is a silent runtime fallback | `WorldEnvironmentController.js:93–102`; `skyboxWorldScene.js:13` | S |
| S-6 | Low | `skyboxAssetId` not validated on load (consistent with other refs) | `World.js:394–397` | (with S-5) |
| P-3 | Low | Play branch of `_update` unguarded | `GameRuntime.js:583–592` | S |
| R-3 | Low | HDR equirect re-uploaded per renderer | `environmentMapCache.js` | Measure first |
| E-2 | Low | `AssetBrowserContext.jsx` large (1,141 lines) | file size | M (no action now) |
| E-4 | Low | Casing hazard (see M-6) | | (with M-6) |
| T-2 | Medium | 56 source-text test files; Skybox has 22 text reads | `skyboxAssets.test.js` | **Partial 2026-12-18:** source-text blocks 248→231 (`ENGINEERING_BACKLOG_REMEDIATION_c0879f4.md`) |
| T-3 | Medium | No automated browser / SceneView smoke test | none in repo | **Resolved 2026-12-18:** `npm run smoke:webgl` (software WebGL; not a GPU check) |
| T-4 | Low | Skybox browser acceptance gaps | §4.9 | S (manual) |
| T-5 | Low | No tests for Play stop throw, API traversal, missing Skybox | §4.9 | S |
| M-10 | Low | Two `INEFFECTIVE_DYNAMIC_IMPORT` build warnings | `npm run build` output | S |
| AG-1 | Low | AGENTS.md "enforces only" line out of date | `AGENTS.md` layer rules | S |
| HIST-1 | Low | `b9d3907` carries unrelated `registry.json` changes (history only) | `git show b9d3907` | none (history) |
### 5.2 Status of the previous audit's findings (`45975fd`)

| Prior ID | Prior finding | Status at `af27e5d` |
| --- | --- | --- |
| F-TEST-01 | Level count assertion / docs | Tests now pass. Docs still stale: **open** (DOC-1) |
| F-ARCH-01 | Neutral layers transitively pull Three | **Closed.** Enforced in `architectureBoundaries.test.js:196–213` |
| F-ARCH-02 | Boundary test misses multi-line and dynamic imports | **Closed.** Regex covers multi-line `from`, side-effect and dynamic `import()` (`architectureBoundaries.test.js:24–50`) |
| F-ARCH-03 | Closed component dispatch, no adapter registry | Open (no change; leave until a second adapter is needed) |
| F-ED-01 | No React error boundary | **Closed.** `AppErrorBoundary.jsx`, `main.jsx` |
| F-PLAY-01 | Play snapshot before async init; edits allowed in window | **Partly closed.** Most editor edits gated on `isPlayActive`; World Settings not (P-1) |
| F-PLAY-02 | `stop()` not exception-atomic | **Open** (P-2) |
| F-PLAY-03 | Player `SceneView` with `editMode: true` | Not re-verified |
| F-PHY-03 | Hand-rolled character vs Rapier controller | Open by design (PH-1) |
| F-PHY-04 | Frame loop unguarded | **Partly open** (P-3). `_beforeFrame` guarded, Play branch not |
| F-API-01 | Characters / animations file APIs trust client ids | **Partly closed.** Reads guarded; create/update not (API-1) |
| F-RND-04 | Shadows re-render every frame | **Likely closed** (R-4), not re-measured |
| F-RND-07 | No WebGL context-loss recovery | **Open** (R-1) |
| F-CHA-02 | No Character/Animation runtime in player | **Partly open.** Characters bind for Play; clip playback still editor-only |
| F-CHA-03 | Preview is the only animation/ragdoll host | Open (clipThreeBridge in `src/editor/animation/`) |
| F-DOC-01 | Status metrics drift | **Open** (DOC-1, DOC-2) |
| F-TEST-04 | Source-text / historical FPS assertions | **Open** (T-2) |
| F-GEO-01…04, F-SYNC-01, F-RND-01/02/03/05/06, F-AST-01, F-PORT-01/02 | — | Not re-verified in this pass |

---

## 6. Performance and scalability

- **Per-frame allocation:** not re-measured in this pass. The Play loop (`GameRuntime._update`) was read and looked clean apart from the unguarded branch (P-3).
- **Preview cost:** each HDR preview builds a PMREM for its own renderer (`environmentMapCache.js:56–58`). Rebuild happens only on a new Skybox id (`MeshPreviewCanvas.jsx`: `wantSkyId !== appliedSkyId`), not on rotation, which is correct.
- **Registry growth:** the registry now holds 7 Skybox entries with full definitions in `meta`. Small, but it is one more copy per Skybox (S-3).
- **Not measured:** GPU memory with several HDR previews open (R-2, R-3). Recommend a browser measurement before optimising.

---

## 7. Engine portability

- Neutral data is clean for Skybox. The field names describe the sky, not the renderer (`imageAssetId`, `backgroundColor`, `rotation`, `exposure`, `lighting`).
- Exceptions remain documented (tone mapping, shadow type, Matcap/Toon, Water/Reflector, post-processing). No new ones were added with Skybox.
- Skybox "exposure" is a unitless multiplier, which will map to any engine's intensity. Rotation is degrees around the vertical axis.
- The one open portability risk is that skybox lighting is editor-only (`lighting` is not applied to levels, by design). Confirm that is the intent before a second engine consumes the data.

---

## 8. Asset production pipeline

- Skybox assets follow the Lensflare/Material pattern (registry + disk JSON + catalog card + workspace).
- Dev API writes are atomic (`atomicWriteJson`) and serialized (`withRegistryLock` / `mutateRegistry`).
- The mixed-case folder layout (E-4 / M-6) is the main pipeline risk.
- `scripts/seedSkyboxes.mjs` is idempotent and writes through the dev API, which is the intended path.

---

## 9. Testing and reliability

- Automated: 1,887 tests pass; build passes; lint at baseline.
- The tests cover behaviour well for the core, serialization, geometry and runtime. They rely on source-text checks in some UI areas (T-2).
- Reliability gaps are the Play lifecycle edges (P-1, P-2) and the lack of context-loss recovery (R-1). Neither has a test.

---

## 10. Prioritized corrective actions

### Do now (small, high leverage; about one day)

1. **DOC-1 / DOC-2 / AG-1.** Refresh `TECHNICAL_STATUS.md` (test count, lint count, sticky-notes line) and `TEST_MAP.md` (test count); update the AGENTS.md "enforces only" line and add `src/skybox` to the neutral list if it is meant to be neutral (M-5). Effort: S.
2. **API-1.** Apply the read-side id pattern to character and animation create/update and route writes through `resolveContainedPath`. Add a test with `../` ids. Effort: S.
3. **S-1 / S-2.** Sanitize Skybox ids; restrict the registry replace to `kind === 'skybox'`; do not unlink an existing file on failure. Add tests. Effort: S.
4. **P-1.** Gate `updateWorldScene` on `isPlayActive` (or re-snapshot at Play commit). Verify by hand: change a World Setting during a cold Play start, then Stop. Effort: S.
5. **P-2.** Make `stop()` exception-safe, following `_abortPlaySession`. Effort: S.

### Before the next phase (targeted)

6. **S-3.** Decide whether the JSON file or the registry meta is authoritative for Skyboxes; document it and add a check. Effort: M.
7. **S-4.** Confirm with the designer whether a flat Skybox should clear a level's HDR environment. Effort: decision.
8. **S-5.** Warn once per missing Skybox id at runtime. Effort: S.
9. **M-6 / E-4.** Pick one casing rule for `public/assets` kind roots and verify on Linux or CI. Effort: S–M.
10. **R-1.** Add WebGL context-loss handling to the main viewport and the preview canvases (at least a visible message and a re-init path). Effort: M.

### Before large production levels or many previews

11. **R-2 / R-3.** Measure GPU usage with several previews open; then consider a shared thumbnail renderer. Do not change before measuring. Effort: M–L.
12. **T-2 / T-3.** Replace the most fragile source-text tests with behavioural tests; plan a minimal browser smoke test (World Settings Skybox, Play, Stop). Effort: M–L.
13. **F-CHA-02 / F-CHA-03.** Move clip playback to `runtime/` and the player when Characters/Animation reach play time. Effort: L.

### Deliberately leave alone (for now)

- Rapier character controller swap (PH-1) until a concrete failure.
- Full ECS or immutable React world rewrite.
- Multi-engine abstraction layers.
- Phase 2G, World Map, Visual Scripting, Dialogue, UI Editor (not started, need approval).
- Known Three.js presentation exceptions (do not expand).
- `helpContent.js` size (1,617 lines) until it is next edited.

---

## 11. Recommendation

**Proceed with targeted cleanup first (items 1–5 in §10), then continue development.**

No confirmed Critical or High finding blocks the next phase. The open defects are small, local and have clear fixes. The architecture is ready for the next phase once the Play-window gate, the stop path and the dev-API id checks are fixed, because those are the places where data could be lost or files written outside their folder.

---

## 12. Architectural strengths to preserve

- Engine-neutral authored data as policy (Skybox included).
- Three-free neutral closure, now test-enforced transitively.
- Standalone `player.html` as the definition of "done" for play-time features.
- Mutable World with a revision counter; undoable commands through `HistoryStack`.
- Shared equirect cache with caller-owned PMREM targets.
- Preview handles that restore the previous scene state on dispose.
- Dev APIs gated by `isLocalDevHost`, and writes routed through `resolveContainedPath`.

---

## 13. Development readiness assessment

| Subsystem | Score (1–10) | Note |
| --- | --- | --- |
| Architecture and layering | 8 | Neutral closure enforced; Skybox fits the pattern |
| Level authoring and serialization | 8 | Unchanged this pass beyond `skyboxAssetId` |
| Play / Stop lifecycle | 6 | P-1, P-2 open |
| Rendering and GPU lifecycle | 6 | No context-loss recovery; many contexts |
| Physics | 6 | Hand-rolled controller (by design) |
| Content pipeline and dev APIs | 6 | Id checks incomplete; casing |
| Editor UX | 7 | Skybox workspace consistent with Lensflare/Materials |
| Testing | 7 | Large and passing; source-text reliance |
| Documentation | 5 | Counts and sticky-notes status wrong |
| Gameplay runtime (player) | 4 | Clip playback and gameplay systems still editor-side |

---

## 14. Areas requiring further investigation

- Measure the Play-window race (P-1) in a browser, cold and warm.
- Measure GPU memory and context count with several previews open (R-2, R-3).
- Verify the casing behaviour (M-6) on Linux or in CI.
- Confirm Skybox lighting is editor-only by design (§7).
- Confirm the flat-Skybox HDR override (S-4) with the designer.
- Re-verify the prior-audit geometry and sync findings (F-GEO-*, F-SYNC-01, F-RND-01/02).

---

## 15. Audit coverage and verification limitations

- **Read-only.** No tracked file was modified. This report is the only new file, and it is uncommitted.
- **Automated runs:** `npm test`, `npm run lint`, `npm run build` (all at `af27e5d`, clean tree).
- **Source-level:** grep and targeted reads of the files cited above. Not every file in the 155k lines was read; the subsystems chosen are the ones changed since the previous audit plus the high-risk paths (Play, dev APIs, Skybox, rendering lifecycle).
- **Not verified in a browser:** P-1, S-4 behaviour, R-2 measurement, the World Settings dropdown itself, editor Play with a Skybox, Skybox workspace New / Duplicate / Save / Revert.
- **Not re-verified from the prior audit:** F-GEO-01…04, F-SYNC-01, F-RND-01/02/03/05/06, F-AST-01, F-PORT-01/02, F-PLAY-03, F-PHY-02.

---

## Conclusion

BloodBound3D at `af27e5d` is in **good technical health for its phase**. The architecture holds, the verification is green, and the open issues are specific and small. Clean them up first (about one to two days), resolve the one design question about flat Skyboxes, and then continue development.
