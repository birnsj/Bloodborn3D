# BloodBound3D: Engineering Audit, Pass 2

| Field | Value |
| --- | --- |
| Audited commit | `af27e5d` (`main` = `origin/main`), working tree clean for tracked files |
| Audit date | 2026-12-03 |
| Scope | Whole repository: `src/` (incl. `src/dev`, `src/tests`), `vite-plugins/`, `scripts/`, `vite.config.js`, `package.json`. Generated output, `dist/`, `node_modules/` and binary assets excluded from review. |
| Method | Static analysis over every production module (import graph, cycle detection, resource-pairing and error-handling heuristics, duplicate-block scan), targeted reads of risky paths, `npm test`, `npm run lint`, `npm run build`, `npm audit`, `npm outdated`. No browser, no GPU, no paid or authenticated API calls. |
| Companion | `AUDIT_ENGINEERING_ARCHITECTURE_af27e5d.md` (same commit, earlier pass). Items already there are cross-referenced, not repeated in full. |
| Changes | None to code, dependencies or roadmap. |

## Remediation status (updated 2026-12-11)

The audit body below is the original text. This table tracks what has since changed. Living status: `docs/TECHNICAL_STATUS.md` (Engineering audit fixes / F3). Companion remediation: `AUDIT_ENGINEERING_ARCHITECTURE_af27e5d.md` (same date table).

| ID | Status |
| --- | --- |
| L-1 (helpers in `runtime/`) | **Fixed 2026-12-11** — pure helpers moved to `src/geometry/`; `architectureBoundaries` forbids neutral → runtime/editor. |
| L-5 (non-atomic binary writes) | **Fixed** — `atomicWriteFile` in the listed plugin paths. |
| L-6 (`brushBoolean` path) | Path is now `src/geometry/brushBoolean.js` (behaviour unchanged; still AABB-only carve). |
| Play / WebGL / Meshy preview / Tripo facing / id safety | **Fixed** — see companion remediation table and `TECHNICAL_STATUS.md`. |
| Plugin splits | **Done 2026-12-11** — `assetFileApi` / `projectArtApi` under the 1500-line cap. |
| F3 quad FPS | **Closed for the editor 2026-12-11** (~60 FPS clean load). |
| Runtime animation / ragdoll | **Not started** (designer). |

Verification tags used below:

- **[V]** verified defect (seen in code, with file and line)
- **[P]** potential risk (plausible, needs a test or measurement to confirm)
- **[D]** intentional or documented design decision
- **[I]** incomplete feature (designed and documented as not yet built)

---

## 1. Overall assessment

For a tool at this stage, the engineering is sound. The foundation that matters most is intact:

- **Level save and load.** Levels are validated and version-checked (`src/serialization/LevelDeserializer.js:126-129, 187-192`), and written atomically after validation (`vite-plugins/levelFileApi.js:234-241`).
- **Engine-neutral layers.** Purity is test-enforced through the whole import closure (`src/tests/architectureBoundaries.test.js:196-213`).
- **No import cycles** across about 800 production modules.
- **Paid-AI gate.** Enforced on the server: single-use estimates, `confirmSpend`, and spend-reservation and ambiguity states (`src/dev/meshy/meshySession.js:383-401`).
- **GPU disposal** goes through a central ownership model (`src/runtime/gpuResources.js`, `SceneView.dispose`).

The real weaknesses are:

1. The game-runtime side of Characters and Animation does not exist yet.
2. The dev-API trust boundary is uneven: some write paths validate ids and some do not.
3. Play start and stop have lifecycle edges.
4. There is no automated browser or WebGL coverage.
5. Documentation has drifted from the code.

None of this calls for a rewrite. The defects are local and have clear fixes.

Calibration against the mission: `docs/MISSION.md` says the runtime must play a finished game from tool-authored data without the editor, and that new work is gated on the designer. Measured against that, the authoring spine is ahead of the play-time spine. That is consistent with the stated sequence, not a failure of it.

---

## 2. Metrics

| Metric | Value | Source |
| --- | --- | --- |
| Production source lines (`src/`, excl. tests) | ~116,000 | line count by top-level folder |
| Largest areas | editor 66.3k, runtime 20.1k, `src/dev` 10.5k, ui 6.6k, tutorials 6.3k, assets 3.6k, core 3.1k, geometry 3.1k | same |
| Test lines | 39,266 | same |
| Test files | 223 | `vitest` run |
| Tests | 1,887 passed, 0 failed, 0 skipped | `npm test`, 11.4 s |
| `expect` calls | 6,801 | static count |
| Weak assertions (`toBeTruthy`, `toBeDefined`, `toBeFalsy`, `not.toBeNull`, `toBeGreaterThan(0)`) | 334 (~5%) | static count |
| Test style | 56 files read source text with `readFileSync`; 19 files use jsdom; 0 use real WebGL; 16 touch Rapier; 10 touch `vite-plugins` | static count |
| Lint | 155 warnings, 0 errors (108 `react`, 45 `react-hooks`, 2 `eslint`) | `npm run lint` |
| Build | passes; main 1.88 MB (503 kB gzip), three 1.52 MB, rapier 4.33 MB (1.67 MB gzip) | `npm run build` |
| Build warnings | 5 `INEFFECTIVE_DYNAMIC_IMPORT`, plus a chunk-size notice | `npm run build` |
| Direct dependencies | 7 production, 6 development | `package.json` |
| `npm audit` | 0 vulnerabilities (136 dependencies total) | `npm audit` |
| Outdated | 6 minor or patch updates available (`vite`, `vitest`, `dockview-react`, `oxlint`, `@types/react`, `@vitejs/plugin-react`) | `npm outdated` |
| Import cycles | 0 | DFS over production modules |
| Three.js importers | runtime 49, editor 23, assets 4, `src/dev` 3 | static count |
| Rapier importers | `runtime/PhysicsWorld.js`, `editor/meshy/previewRagdoll.js` | static count |
| `TODO` / `FIXME` / `HACK` in production code | 0 | `rg` |
| Repository weight | `.git` 409 MB; tracked `public/assets` 244 MB; `.openart-staging` 80 MB (74 tracked PNGs); no LFS, no `.gitattributes` | filesystem |

---

## 3. Findings

No Critical findings.

### 3.1 High

**H-1 [I] Characters, animation and ragdoll play only in the editor.**
Play binds the spawn Character's `play` and `pawn` fields (`ROADMAP.md`, Play controllers). No code under `src/runtime` or `src/player` plays an animation clip. `AnimationMixer` and clip use appear only in:
- `src/editor/animation/clipThreeBridge.js`
- `src/editor/meshy/MeshyModelPreview.jsx`
- `src/editor/characters/listMeshAnimationClips.js`
- `src/editor/meshy/previewTestClips.js`
- `src/editor/meshy/stripRootMotion.js`

`src/editor/meshy/previewRagdoll.js` (963 lines) builds its own Rapier world inside the editor. The roadmap lists this as open (`F-CHA-02`, `F-CHA-03` in the companion audit). This is the largest gap against the mission.

### 3.2 Medium

**M-1 [V] Character and animation writes trust client ids in file paths.**
- `vite-plugins/charactersApi.js:71` takes `id` from `body.id` without a pattern check; written at `:88` and `:112` with `path.join(CHAR_ROOT, \`${character.id}.json\`)`.
- `vite-plugins/animationsApi.js:67` does the same; written at `:86` and `:119`.
- Reads are guarded: `readCharacter` rejects `..`, `/` and `\` (`charactersApi.js:275-276`), and the animation read helper does the same (`animationsApi.js:201-202`).
- Exposure is local only: every router is gated by `isLocalDevHost` (12 of 12, checked), which blocks LAN, DNS rebinding and cross-site requests (`vite-plugins/fsSafety.js:137-175`).
- A `..` in `body.id` still escapes the folder. Fix: apply the read-side pattern to create and update, and route writes through `resolveContainedPath`.

**M-2 [V] Skybox create trusts the id as well.**
`vite-plugins/assetFileApi.js:1564` takes `body.id`; `:1577` writes `${id}.json` under the Skyboxes folder; `:1598-1599` replaces any registry entry with the same id, regardless of `kind`. The controller creator has a comment about the same risk (`createControllerAsset`), so the pattern is known. The file path itself stays inside `public/assets` (`resolveSafeAssetPath`).

**M-3 [P] Free-text prompt is passed through a shell on Windows.**
- `src/dev/meshy/meshyCli.js:346-349`: `resolveSpawn` returns `shell: true` when the Meshy CLI resolves to a `.cmd` shim, which is the default Windows install path (`meshyCli.js:167-168`).
- `--texture-prompt` is appended to argv at `meshyCli.js:699` and only length-limited (`src/dev/meshy/meshyModels.js:470-482`, 800 characters).
- Task ids are validated before use (`meshyCli.js:506, 528, 554`), but the prompt is not.
- With `shell: true`, characters such as `&`, `|`, `"` and `%` in a prompt are interpreted by `cmd.exe`. Whether this can be abused depends on who writes prompts (the local user). It is still a correctness bug: a prompt containing `&` may be cut or executed. Needs a test with a shell-metacharacter prompt on Windows.

**M-4 [V] Play lifecycle edges.**
- `GameRuntime.stop()` (`src/runtime/GameRuntime.js:432-447`) runs `_stopLoop`, `_disposePlayerSession`, `physics.dispose`, and snapshot restore in sequence with no `try/finally`. If one throws, `mode` stays `'play'` and `authoredSnapshot` is not cleared. The start path already does this correctly (`_abortPlaySession`, `:343`).
- The Play-start snapshot is taken before `await this.physics.init()` (`:281-290`). `updateWorldScene` checks only `mode === 'play'` (`src/editor/provider/useComponentAndWorldEditing.js:220`), so a World Settings edit made during the start window is allowed. `EditorContext.jsx` gates most other edits on `isPlayActive` (`:335, 343, 833, 841, 857`), which includes the pending window. Stop then restores the earlier snapshot and drops the edit.
- The Play branch of `_update` (`GameRuntime.js:583-592`) is unguarded; only `_beforeFrame` is in `try`.

**M-5 [V] Sidecar documents do not check `schemaVersion` on read.**
Characters, animation clips, materials, prefabs, lensflares, skyboxes, controllers and the registry are normalized to the current version on read. For example, `src/characters/characterSchema.js:171` stamps `CHARACTER_SCHEMA_VERSION` regardless of the stored value. A future version bump would silently rewrite older files on the next save. Levels handle this correctly (`LevelDeserializer.js:126-129`).

**M-6 [V, needs a browser check] Player falls slowly.**
`src/runtime/PhysicsWorld.js:776` gives the player body linear damping 4, with gravity −9.81 (`:83`). For a damped body with no thrust, terminal speed is g/c ≈ 2.5 m/s. `src/runtime/play/playInput.js` (lines 190-207) sets vertical velocity from the current value each frame, so the damping does act on the fall. This is a gameplay-feel defect to confirm by hand.

**M-7 [D, but risky] Materials are cloned per surface slot.**
`src/runtime/sceneView/geometryVisuals.js` creates `fallback.clone()` per surface at lines 62, 153, 244, 356, 400, 460, 483, 506, 533. Each slot is a separate material, so draw calls scale with slot count. There is no material cache. The roadmap defers this as needing a design call (blocked by per-slot selection highlight).

**M-8 [V] No WebGL context-loss handling, and one WebGL context per preview.**
- Zero `webglcontextlost` or `webglcontextrestored` handlers in `src/`.
- 13 `new THREE.WebGLRenderer` sites: `SceneView.js:51`; `editor/assets/MeshPreviewCanvas.jsx:130, 392, 544`; `editor/skybox/SkyboxPreviewCanvas.jsx:28`; `editor/meshy/MeshyModelPreview.jsx:218`; `editor/characters/DefaultPawnCylinderPreview.jsx:97`; `editor/lensflare/LensflarePreviewCanvas.jsx:31`; `editor/assets/TexturePreviewCanvas.jsx:62`; plus bake helpers.
- Browsers cap live WebGL contexts (commonly around 16). Each HDR preview also builds its own PMREM (`src/runtime/environmentMapCache.js:56-58`). Not measured with several previews mounted.

**M-9 [V] Documentation has drifted from the code.**
- `docs/TECHNICAL_STATUS.md:51` says "Tests now **1400 / 159 files**"; `docs/TEST_MAP.md:7` says "1697 tests / 199 files". Actual: 1,887 / 223.
- `docs/TECHNICAL_STATUS.md:13` says lint is "**161**" and `:53` says "159 → 145"; actual: 155.
- `docs/TECHNICAL_STATUS.md:97` says sticky notes are "git-tracked"; they have not been tracked since `af27e5d`.
- `AGENTS.md` says the boundary test "enforces only" two rules; it also enforces the neutral closure.

**M-10 [V] Repository weight without a policy.**
- `.openart-staging/` has 74 tracked PNG scratch files (about 80 MB). `.gitignore` lines 16-19 ignore `jobs/`, `ref_*` and `stg_*`, but the `aref_*` files already committed are still tracked.
- Several GLB and PNG files in `public/assets` exceed 10 MB (for example `meshes/mesh_eaae583301f2.glb` at 11.8 MB, `textures/tex_hall_wood_n.png` at 10.7 MB).
- No Git LFS and no `.gitattributes`. `.git` is 409 MB.

**M-11 [V] Test blind spots.**
- No browser or WebGL smoke test (0 real-WebGL test files).
- 40 of 133 JSX components are not referenced by any test file.
- Of the seven routers for characters, animations, OpenAI, OpenArt, Google Drive, Project Art and the concept library, none has a direct test. `meshyApi` and the fs-safety helpers are referenced by one test each.
- The `src/runtime/sceneView/*` mixins (`actorSync`, `createPreviews`, `geometryVisuals`, `installMethods`, `sceneSettings`, `selectionGizmos`, `staticMeshVisuals`, `viewportRendering`) and `runtime/play/playGamepad.js` are not referenced directly by any test. They are covered only indirectly through `SceneView`-level tests, if at all.
- `src/player/loadCharacter.js` and `src/player/playWindowMain.js` have no direct test.

### 3.3 Low

**L-1 [V] Layering smell in engine-neutral folders.**
23 imports from `components/`, `geometry/`, `rules/`, `serialization/` and `assets/` reach pure helpers placed in `src/runtime/` (for example `runtime/surfaces.js`, `runtime/brushBoolean.js`, `runtime/wallOpenings.js`, `runtime/uvMapping.js`, `runtime/wallEndpoints.js`). The Three-free closure holds, so this is placement, not a dependency defect. `src/skybox/` is also absent from the enforced neutral list (`architectureBoundaries.test.js:200`).

**L-2 [V] Duplication.**
- `sendJson` is copied into 12 `vite-plugins` files.
- `editor/assets/meshThumbnailBake.js` and `editor/assets/prefabThumbnailBake.js` share a 12-line block (10 overlapping windows).
- `runtime/rampFactory.js` and `runtime/stairFactory.js` share a block; `runtime/play/FirstPersonController.js` and `ThirdPersonController.js` share one.
- `editor/checklists/ChecklistPanel.jsx` and `tutorials/TutorialsPanel.jsx` share a block (8 windows).
- `src/dev/` acceptance harnesses (`c5GpuLifecycleAcceptance.js`, `c6FoundationAcceptance.js`, `layersAcceptanceClosure.js`, `textureAcceptanceClosure.js`, `integratedEditorAcceptance.js`) overlap heavily (16 windows between two of them).
- `src/dev/` mixes production clients (Meshy, OpenArt, Google Drive, OpenAI) with throwaway harnesses. A dedicated folder boundary would make that clearer.

**L-3 [V] Silent error handling.**
- 164 empty `catch` blocks across 92 files, mostly storage, JSON and dispose guards. Most are justified (for example `playWindowPayload.js:22-23` guards a denied storage API).
- `src/editor/assets/AssetBrowserContext.jsx:574-586` starts `enqueueMeshThumbnailBake(...).then(...)` with no `.catch`. Similar `.then(async (baked) => …)` chains at `:663` and `:857` were not checked for a `.catch`. A rejected bake may be silent.
- 19 files contain more `.then(` than `.catch(`.

**L-4 [V, narrower than first reported] Estimate expiry.**
`openaiSession.js:35` has a 10-minute TTL. A grep for an equivalent TTL in `src/dev/meshy/meshySession.js` and `src/dev/openart/openArtSession.js` found none. Estimates in those two stores are kept until the server restarts. The single-use and reservation checks still apply, so the impact is memory growth and stale estimates, not double spend.

**L-5 [V] Binary asset writes are not atomic.**
`vite-plugins/assetFileApi.js:865, 924, 992, 1055, 1088, 1124, 1185` and `conceptLibraryApi.js:599, 656` write with `fs.writeFile`. JSON writes go through `atomicWriteJson`. A crash mid-write can leave a truncated image or GLB.

**L-6 [V] Axis-aligned-only subtractive cutters.** Rotated cutters are skipped with an explicit warning (`src/runtime/brushBoolean.js:429-430`). The skip is reported, not silent. True CSG is out of scope (`ROADMAP.md`, Phase 2G).

**L-7 [V] Build warnings.** Five `INEFFECTIVE_DYNAMIC_IMPORT` warnings: `assets/meshInspect.js`, `editor/projectArt/generationHandoff.js`, `io/charactersClient.js`, `editor/meshy/meshyUiStore.js`, `runtime/gltfCompression.js`. Each is a module that is both statically and dynamically imported, so the dynamic import does not split a chunk. Harmless to output, but the code-splitting intent is not achieved for these modules.

**L-8 [V] Dependency updates pending.** Six packages have minor or patch updates. No security advisories.

### 3.4 Checked and clean

- No `eval`, `new Function`, `innerHTML`, `dangerouslySetInnerHTML` or `document.write` in production code.
- No API keys or tokens in tracked files. Credentials are read from `.editor-local/` and `process.env`, and the key files are git-ignored (`.gitignore:13, 21-27`).
- The dev server binds `127.0.0.1` (`vite.config.js`).
- The standalone player makes no `/api/` calls (`src/player/`).
- Every `URL.createObjectURL` has a matching `revokeObjectURL`; every `setInterval` has a matching `clearInterval`.
- The `fileSizeBudget` ratchet is working: only `ui/hoverHelp/helpContent.js` (1,617 lines) is over the 1,500 line limit, and it has its own budget.
- `EditorContext.jsx` (1,062 lines), `AssetBrowserContext.jsx` (1,141), `Viewport.jsx` (1,382) and `DetailsPanel.jsx` are large but within their budgets.
- Layer boundaries hold: no `src/player` file imports `editor`, `ui` or `tutorials`; no `runtime` file imports `editor`.

---

## 4. Architectural and technical debt assessment

**Tracked and deliberate:**
- Per-slot material clones and draw-call structure (M-7).
- Hand-rolled player movement, with no Rapier character controller.
- Editor-only characters, animation and ragdoll (H-1).
- Large editor files, each with a budget or a documented split plan.

**Not tracked anywhere:**
- Uneven dev-API id validation (M-1, M-2).
- Sidecar schema versions that re-stamp on read (M-5).
- Estimate stores without expiry (L-4).
- Missing browser and WebGL tests (M-11).
- The repository weight policy (M-10).

**Scalability:**
- The shared HDR and texture caches have no eviction. Acceptable at current content volume; will matter for large level sets.
- Each preview owns its own WebGL context and PMREM (M-8).
- Draw calls scale with material slots (M-7), which becomes the first real bottleneck for large production levels.

**Readiness for the next planned phase:**
Ready for the next workspace (Phase 2G or World Map), once the Play lifecycle items (M-4) are fixed, because those touch the snapshot-restore contract that every workspace relies on. It is not ready for play-time Characters or Animation until H-1 is addressed.

---

## 5. Five highest-priority recommendations

1. **Move character, animation and ragdoll playback into `runtime/` and the player.** Closes H-1 and the mission gap. Every additional editor-only preview widens it. Effort: L.
2. **Close the dev-API trust gaps.**
   - Apply the read-side id pattern to character, animation and skybox writes; route through `resolveContainedPath` (M-1, M-2).
   - Remove `shell: true` for prompt text, or pass the prompt via a file or stdin (M-3).
   - Add direct tests for the seven untested routers (M-11).
   Effort: S–M.
3. **Harden the Play lifecycle.**
   - `try/finally` in `stop()` (M-4).
   - Gate `updateWorldScene` on `isPlayActive` (M-4).
   - Guard the Play frame branch (M-4).
   - Measure and tune the player fall (M-6).
   Effort: S.
4. **Stop the data and doc drift.**
   - Check `schemaVersion` on read for sidecar documents (M-5).
   - Refresh the stale metrics in `TECHNICAL_STATUS.md` and `TEST_MAP.md` (M-9).
   - Decide the staging-asset policy: ignore, remove from the index, or adopt LFS (M-10).
   Effort: S–M.
5. **Add a minimal browser smoke test and WebGL context-loss handling.**
   - Smoke test: editor loads, Play and Stop, standalone player loads a level.
   - Handle `webglcontextlost` in the main viewport at least (M-8).
   - Measure GPU context count and memory with several previews open before deciding on a shared thumbnail renderer.
   Effort: M–L.

---

## 6. Verification limitations and runtime-test requirements

**What was verified automatically:**
- `npm test`: 223 files and 1,887 tests pass.
- `npm run lint`: 155 warnings, 0 errors.
- `npm run build`: passes for the editor, player and play-window pages.
- `npm audit`: 0 vulnerabilities.
- Static structure: imports, cycles, layer boundaries, resource pairing, error-handling and duplication heuristics.

**What was not verified:**
- **Rendering and GPU:** no WebGL run; no multi-preview memory measurement; no context-loss test.
- **Play and physics:** the Play-start edit window (M-4), the Stop throw path, player fall speed (M-6), the Play frame guard.
- **Skybox flows in the editor:** the World Settings dropdown itself, Play with a Skybox, exposure, rotation and ground-colour save round trip, New and Duplicate in the workspace.
- **Windows shell behaviour:** whether a prompt with `&`, `|`, `"` or `%` is mangled when the Meshy CLI is a `.cmd` shim (M-3).
- **Platform:** Linux case-sensitivity of the lowercase `public/assets` kind folders (`skyboxes/`, `textures/`, `meshes/`, `materials/`, `prefabs/`, `lensflares/`) against the capitalised canonical roots in `src/assets/assetDiskLayout.js:20-31`.
- **AI flows:** no paid or authenticated calls were made. Provider flows were read, not run.
- **Heuristics:** the resource-pairing checks are pattern-based. The "allocation without dispose" hits in `runtime/sceneView` and `runtime/*Geometry.js` were checked and are false positives, because disposal goes through `disposeObject` or the owning object.
- **Not deeply re-audited:** miter and geometry correctness, the incremental-sync cost of `collectWorldPoseChangedIds`, Meshy and OpenArt session internals beyond the gate, tutorial content, and the `src/dev` harnesses beyond their duplication.

---

## 7. Classification summary

| Class | Items |
| --- | --- |
| Verified defects | M-1, M-2, M-4, M-5, M-8 (context-loss part), M-9, M-10, M-11, L-1, L-2, L-3, L-4, L-5, L-7, L-8 |
| Potential risks | M-3, M-6 (confirm by hand), M-8 (context count), L-6 (documented skip) |
| Intentional or documented decisions | M-7 (per-slot materials, deferred), L-6 (axis-aligned cutters), hand-rolled player movement, cache policy |
| Incomplete features | H-1 (characters, animation and ragdoll in the runtime) |

---

## 8. Conclusion

BloodBound3D at `af27e5d` is in good engineering health for its stage. The verification is green, the layer rules hold, and the open defects are local and have clear fixes. The main gap is H-1: play-time Characters and Animation are still editor-only. Address the dev-API and Play-lifecycle items first, then continue development.
