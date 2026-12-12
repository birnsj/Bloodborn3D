# BloodBound3D — Engineering and Architecture Audit (post–Play controllers / disk mirror)

| Field | Value |
| --- | --- |
| Audited commit | `fa2957b04a2f948221e5f88283173221e3f1fd78` |
| Code tip for features | `d4c2c41` (Play / Content Browser / Levels); `fa2957b` only adds prior audit doc |
| Prior audit | [`AUDIT_ENGINEERING_ARCHITECTURE_45975fd.md`](./AUDIT_ENGINEERING_ARCHITECTURE_45975fd.md) |
| Branch | `main` |
| Audit date | 2026-12-01 |
| Working tree | Clean at audit start |
| Scope | Investigation only. No product code changes. Focus: features landed since `45975fd`. |
| Method | Independent source inspection; three parallel subsystem deep-dives (Play/Pawn, disk-mirrored assets, play-window/boundaries); `npm test`, `npm run lint`, `npm run build`. No browser interactive verification. No paid AI generation. |

---

## Remediation status (updated 2026-12-01)

The audit body below is the original text. This table tracks what has since changed.
Details: [`ACCEPTANCE_AUDIT_FA2957B_FIXES.md`](../ACCEPTANCE_AUDIT_FA2957B_FIXES.md).

| ID | Status |
| --- | --- |
| F-CTRL-01 | **Fixed** — `world.play.controllerAssetId` (optional) binds a Controllers/ asset; Play resolves it (falls back to the mode built-in); "Apply to World Play" copies the controller's `play` and binds its pawn; picking a mode detaches. |
| F-CTRL-02 | **Fixed (v0)** — Character mesh shows on the pawn in third-person/isometric (static pose, not skinned/animated). First person hides it by design. |
| F-CTRL-03 | **Fixed** — authored root/boom/camera positions are applied as offsets by all three controllers. |
| F-CTRL-04 | Fixed (earlier pass) |
| F-CTRL-05 | **Fixed** — boom collides with Rapier colliders only (sensors and the player excluded); no per-frame scene traversal or allocations. |
| F-CTRL-06 | **Fixed** — eye height is measured from the feet and independent of the authored capsule height. |
| F-DISK-01 | Fixed (earlier pass) |
| F-DISK-02 | **Fixed** — `move-asset` moves the file and `path` together; refused for levels and built-in controllers; destination collisions refused. |
| F-DISK-03 | **Fixed** — ghost registry folders pruned on sync; folder names reject Windows-reserved, file-like and trailing-dot names. |
| F-DISK-04 | **Fixed** — imports land in the open Content Browser folder when it is under Textures / Meshes. |
| F-DISK-05 | **Fixed (pass 3)** — the lowercase `textures/` etc. buckets stay (that is the shipped layout, 71 textures). The server now aligns the first path segment of every asset path to the directory that already exists (case-insensitive), for new files, disk ops and folder-rename remaps, so Linux/macOS cannot fork `Textures/` and `textures/`. No data migration; existing registry paths are unchanged. |
| F-DISK-06 | **Fixed** — built-ins keep a user-edited name/meta across sync; controller ids from clients are ignored on create; orphan `Controllers/*.json` files are adopted. |
| F-DISK-07 | **Fixed** — ids with lossy sanitization get a stable hash suffix; every id already in `registry.json` is unchanged (test-enforced). |
| F-DISK-08 | **Fixed (pass 3)** — `Levels/tutorials` is protected from rename/move/delete. Content Browser levels: double-click / context menu **Open Level** (existing unsaved-changes prompt), **Rename Level…** (same folder only), **Delete Level…** (confirm). `PATCH`/`DELETE /api/levels`. Rename/delete are blocked for the open level, Academy starters and during Play. Saving the open level keeps its subfolder. |
| F-DISK-09 | **Fixed** — `/api/levels` reads/writes nested names (`tutorials/empty.json`); `?recursive=1` lists them; default list stays top-level. |
| F-PLAY-01r | Fixed (earlier pass, edit guards) |
| F-PLAY-03 | Fixed (earlier pass) |
| F-PWIN-01 | Fixed (earlier pass) |
| F-PWIN-02 | **Fixed** — payload goes to sessionStorage **and** localStorage; stale payloads pruned; consumed/cleared on close. |
| F-PWIN-03 | **Mitigated (pass 3)** — the Play window still loads assets from disk (by design: it is a separate page). Starting it now reports unsaved Save All modules (e.g. Materials) in the status bar. Controllers have no dirty-tracking module yet, so unsaved controller edits are not named. |
| F-ED-01 | **Fixed** — `AppErrorBoundary` wraps the editor (reload / reset layout). |
| F-ARCH-01 / F-ARCH-02 | F-ARCH-02 fixed (earlier pass). **F-ARCH-01 fixed (pass 3)** — pure code split out of `runtime/` into `src/geometry/` (`archLayout`, `miteredWall`, `curvedWallLayout`, `brushSolids`) and `runtime/surfaceGeometry.js` (the only Three part of the surface helpers). The old `runtime/*` modules re-export, so ~29 importers are unchanged. Test-enforced: no module reachable from `core`/`components`/`serialization`/`rules`/`geometry` imports `three`, `react` or Rapier. **Follow-on 2026-12-11:** remaining pure helpers (`surfaces`, `brushBoolean`, `uvMapping`, `wallOpenings`, `wallEndpoints`) moved fully into `src/geometry/`; boundary test now also forbids neutral → runtime/editor. |
| Low items | Controller contract (`syncCamera` public hook) and `placePawnNode` cleanup **done**. Hard-coded `/assets/...` and `/characters/...` URLs left as-is (the app deploys at one root; a base-path setting is a design decision). Random socket ids left as-is on purpose (sequential ids could reuse a deleted node's id and revive stale references). |
| F-RND-03 | **Fixed (pass 3)** — material texture clones no longer bump the shared `source.version` (`cloneTextureForMaterial`), so building a material no longer re-uploads the cached image for every other material using it. Verified in the browser: textured materials render. |
| F-RND-01 / F-RND-02 | **Deferred, with a blocker found** — material sharing (one material per definition, or one per mesh) is not safe today: surface-selection highlight (`picking.js`) and viewport display modes (`viewportDisplay.js`) mutate emissive/wireframe/map on each slot's material, so a shared instance would light up every face and every actor that uses it. Needs a design call first: move selection highlight to an overlay (or per-slot tint) before caching. Group merging also breaks surface-id ↔ material-index picking. |
| F-CHA-03 | **Deferred** — `previewRagdoll.js` and the mixer bridge are tuned to the Meshy rig and have no runtime consumer. Moving them is a Characters-in-Play feature (new runtime behaviour, player parity), which needs approval; a move now would add churn without a user. **2026-12-11 designer:** runtime animation / ragdoll playback remains **not started**. |

---

## 1. Executive assessment

Since `45975fd`, BloodBound3D made a **real gameplay-runtime step**: authored `world.play`, three possessable controllers, an engine-neutral PlayerPawn hierarchy with Rapier collision shapes, Player Spawn → Character binding, Controllers as Content Browser assets, Levels under `public/assets/Levels/`, disk-mirrored folder ops, and a separate Play window. Editor Play and `player.html` share `createPlayController` — that is the correct shape per `AGENTS.md`.

It is **not** yet “Characters in Play.” What ships is **controller + capsule/collision pawn**. Character mesh, skeleton, clips, and Meshy ragdoll remain editor-preview only. Docs still say “no Play runtime yet” in places and oversell Controllers as fully applied assets in others.

**Verdict on the new work**

| Question | Answer |
| --- | --- |
| Architecture direction still sound? | **Yes.** Controllers/pawn live in `core` / `characters` / `runtime/play` / `player` with clean player closure. |
| New features production-ready? | **Partially.** First-person default path is credible; third/iso + custom controllers have authoring/runtime gaps. |
| Biggest new-feature risks? | Controller asset `play`/`pawn` not fully wired at Play; character mesh never drawn; Content Browser folder delete can wipe real disk trees; `play-window.html` missing from production build. |
| Becoming unnecessarily complex? | Disk mirror introduced a dual `folder` vs `path` model that already drifts. Controllers store rich JSON the runtime mostly ignores. |
| Prior audit still valid? | Carry-forward: Three leak into “neutral” layers, weak boundary-test parser, Play snapshot/edit window, material/draw scaling, ragdoll-as-preview. Several partially mitigated (tests green; snapshot earlier). |

**Answers to the closing questions (updated)**

| Question | Answer |
| --- | --- |
| Fundamentally sound? | **Yes** for levels + multi-controller walkthrough. Boundable follow-through before full character gameplay. |
| Can existing editor + runtime support the intended game? | Levels + camera modes **yes**. Full Characters/Animation **only after** mesh/clip/ragdoll move into `runtime`/`player` and Controllers are honored as authored. |
| Most likely to need rework? | Controller asset → Play resolution; Content Browser disk ops; character visual host; material/draw submission (unchanged). |
| Prohibitively expensive as content grows? | Unchanged: textures/draw calls/git weight. **New:** folder-op mistakes can destroy asset trees locally. |
| Technical direction sustainable? | **Yes**, if Controllers/pawn stay the Play contract and preview depth is not mistaken for completion. |

---

## 2. Verified repository baseline

### 2.1 Git state

- HEAD: `fa2957b04a2f948221e5f88283173221e3f1fd78`
- Feature delta vs prior audit: `45975fd..d4c2c41` (~287 files; ~12k insertions)
- Working tree: clean

### 2.2 Automated verification (executed this audit)

| Check | Result |
| --- | --- |
| `npm test` | **PASS** — **1747 / 1747** tests · **209** files |
| `npm run lint` | exit 0 · **161** warning lines |
| `npm run build` | **succeeds** (~746 ms); `dist/` has `index.html` + `player.html` only |
| Browser interactive | **Not run** |
| Paid generation | **Not run** |

### 2.3 Documentation vs reality (new contradictions)

| Claim | Reality |
| --- | --- |
| `MISSION.md` Characters: “no Play runtime yet” | Play resolves `characterId` → `play` + `pawn` collision; mesh/anim/ragdoll still absent |
| `TECHNICAL_STATUS.md`: 1582 tests / 177 files; 145 lint warnings | Live: **1747** / **209**; **161** warnings |
| `TECHNICAL_STATUS.md` standalone “1400 / 159” | Stale |
| `TECHNICAL_STATUS.md` EditorContext “~1,000” lines | ~1104 |
| `ACCEPTANCE_PLAY_CONTROLLERS.md` / controller setup: controllers store `play`+`pawn` used at Play | Runtime uses character/`world.play` for settings; controller asset mostly supplies **pawn** for built-ins; custom controllers never selected |
| `ACCEPTANCE_DISK_MIRRORED…` “folders mirror disk”; import into nested folder | `move-asset` often label-only; import UI does not pass folder |
| `ACCEPTANCE_PLAY_WINDOW.md` | Does not note missing Vite build input |
| `README.md` Characters/Animation/AI Assets “placeholders” | Live workspaces |
| `TEST_MAP.md` line claiming Characters/Animation “no code to test” | Contradicted by listed Character/Play tests in same file |

### 2.4 Feature delta since `45975fd` (must-cover list)

**Play / runtime:** `world.play`; First / Third / Isometric controllers; `PlayerPawn` + collision shapes; gamepad/mouse `playInput`; spawn `characterId`; `loadCharacter` / `loadController`; `play-window.html` + sessionStorage hand-off.

**Assets:** `assetDiskLayout`; Levels → `public/assets/Levels/`; Controllers JSON assets; BloodBound category replacing Characters asset folder; large `assetFileApi` growth.

**Editor:** Pawn hierarchy panel; Play ▾ window sizes; measuring/Show Rig bar; persisted tree collapse; New Map fields; hover help for Play.

---

## 3. Architectural assessment (updated)

### 3.1 What holds (including new work)

- Player / runtime still have **no** editor / React imports (boundary test green on its visible edges).
- `worldPlay.js` and `playerPawnHierarchy.js` are **engine-neutral** (no Three/Rapier/React).
- Shared `GameRuntime` + `createPlayController` for editor Play, `player.html`, and play-window (dev).
- Level JSON still schema-validated; `play` field normalizes without a schema bump (acceptable for additive defaults).
- Controllers / Levels as Content Browser kinds is the right product pattern (assets, not hard-coded UI-only enums).

### 3.2 Structural gaps opened or clarified by new work

| Area | Status |
| --- | --- |
| Multi-controller Play host | **Present** (first real gameplay extension point) |
| Controller **asset** as source of truth | **Broken / incomplete** — Apply copies mode id only; custom ids unused |
| Character visual in Play | **Missing** — collision-only |
| Animation / ragdoll in Play | **Missing** (editor preview) |
| Disk-mirrored Content Browser | **Partial** — dual folder/path; dangerous delete; one-way sync |
| Production Play window | **Broken** — HTML not in build inputs |
| Component visual/collider registry | Still closed if/else (controllers are a parallel factory, not a registry) |
| Runtime entity state ≠ authored World | Still missing |

**Verdict:** The new Play stack is the right architecture **sketch**. Authoring UI is ahead of the runtime contract in Controllers and Characters visuals. Disk mirror needs safety hardening before heavy content use.

---

## 4. Detailed subsystem assessments (new features)

### 4.1 Play controllers / PlayerPawn / world.play

**Strengths**

- Clear data path: World Settings / Character / Controller JSON → normalize → `createPlayController`.
- Undoable `SetWorldPlayCommand`.
- Collision shapes drive both wireframes (3P/iso) and Rapier player colliders.
- Standalone player injects `resolveCharacter` / `resolveController`.

**Issues (see §5)**

- Controller asset `play` ignored; custom controllers unreachable (F-CTRL-01).
- Character `meshAssetId` never rendered (F-CTRL-02).
- Boom/camera/root hierarchy offsets largely overwritten or unused (F-CTRL-03).
- `boomLag === 100` freezes boom (F-CTRL-04).
- Boom raycast hits entire scene, allocates per frame (F-CTRL-05).
- Eye height vs capsule height decoupled (F-CTRL-06).
- Edit guards mostly `mode === 'play'`; pending Play still allows edits while async resolve runs (F-PLAY-01 residual).

### 4.2 Disk-mirrored Content Browser / Levels / Controllers assets

**Strengths**

- Levels live under `/assets/Levels/`; player and tests updated; no stale `public/levels` code refs found.
- `resolveContainedPath` prevents `..` escape from assets root.
- Localhost host/origin guards remain.
- Built-in Controllers ensured on disk + registry.

**Issues**

- Folder delete → `fs.rm(..., { recursive: true })` when registry thinks folder empty; case-sensitive builtin check; hidden/`fonts` wipe risk (F-DISK-01).
- `move-asset` updates folder label without moving file; sync can revert (F-DISK-02).
- Sync is Levels/Controllers-centric; stale registry folders linger (F-DISK-03).
- Import UI cannot land files in nested folders as acceptance claims (F-DISK-04).
- Case split `textures/` vs `Textures/` (F-DISK-05).
- Built-in controller registry metadata reset on ensure (F-DISK-06).
- Level asset id collisions via sanitization (F-DISK-07).
- Levels in browser largely display-only; nested tutorial path fragile if folders renamed (F-DISK-08).

### 4.3 Play window

**Strengths**

- Same `startPlayer` path as standalone player.
- Same-origin sessionStorage hand-off; no new network surface; player does not import editor.
- Unit tests for layout/presets/payload helpers.

**Issues**

- `play-window.html` **not** in `vite.config.js` build `input` → absent from `dist/` (F-PWIN-01).
- Depends on popup sharing opener `sessionStorage` (fragile under `noopener`/COOP) (F-PWIN-02).
- Payload is level JSON only — unsaved library drafts invisible (acceptable if documented) (F-PWIN-03).

### 4.4 Characters / Animation (delta)

- **Improved:** spawn binding + pawn collision in Play/player.
- **Unchanged risk:** ragdoll (`previewRagdoll.js`) and AnimationMixer still under `editor/`.
- MISSION status row is stale relative to collision Play path.

### 4.5 Carry-forward from prior audit (spot-checked)

| Prior ID | Status now |
| --- | --- |
| F-ARCH-01 Three leak via `runtime/` | **Open** |
| F-ARCH-02 boundary import regex | **Open** (~21% edges invisible; full graph still clean) |
| F-PLAY-01 snapshot before async | **Partially mitigated** — serialize earlier; `authoredSnapshot` still assigned after awaits; edits during pending still possible |
| F-PLAY-02 stop atomicity | **Not retested** |
| F-RND-01/02 material clones | **Open** (not re-measured) |
| F-CHA-03 preview-as-runtime | **Open** for mesh/anim/ragdoll |
| F-TEST-01 level count fail | **Closed** (suite green) |
| F-ED-01 no React error boundary | **Open** |

---

## 5. Source-level findings register (new / updated)

Severity: Critical | High | Medium | Low | Informational.  
Confidence: High | Medium | Low.

---

### F-CTRL-01 — Controller assets’ `play` ignored; custom controllers never used at Play

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `GameRuntime.js` resolves `resolveController(world.play.controller)` (mode string). `createPlayController` takes `controllerDoc.pawn` only; settings from `characterDoc.play` or `world.play`. `AssetInspector` Apply → `updateWorldPlay({ controller: controllerId })` mode only. `loadController.js` custom-id branch never fed by GameRuntime. |
| Consequence | Characters → Controllers editing (boom, speed, custom assets) does not match Play. Acceptance docs oversell the feature. |
| Action | Resolve controller by asset id stored on world/character; merge `controllerDoc.play`; Apply copies full play+pawn or stores asset id. |
| When | **Now** — before more Controller authoring polish |

---

### F-CTRL-02 — Character `meshAssetId` never rendered in Play

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `rg meshAssetId src/runtime` — no Play visual path. `setBodyCylinder` unused outside tests. Third/iso show wireframe only. |
| Consequence | “Characters in Play” is collision/camera only; third-person looks unfinished; AGENTS player-parity for Characters incomplete. |
| Action | Load mesh via existing mesh loader into `PlayerPawn` mesh slot (even a v0 static mesh). |
| When | **Before** treating Characters Play as shipped |

---

### F-CTRL-03 — Authored boom/camera/root hierarchy poses largely ineffective

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `applyPawnHierarchy.js` applies positions for `mesh` and `attachments` only; controllers overwrite boom/camera each frame. Collision parent sockets fall back to `attachments`. |
| Consequence | Hierarchy panel edits that look authoritative do nothing in Play. |
| Action | Document controller-owned poses vs editable sockets; or apply boom/camera offsets as additives. |
| When | With Controller polish |

---

### F-CTRL-04 — `boomLag` at max freezes camera boom

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `ThirdPersonController.js`: `t = 1 - exp(-((100 - lag)/15)*dt)`; lag 100 → t = 0. Clamp allows 0–100. |
| Consequence | Max lag setting freezes boom after first frame. |
| Action | Remap lag so max still moves; clamp UI away from singularity. |
| When | **Now** (cheap) |

---

### F-CTRL-05 — Third-person boom collision raycasts whole scene

| | |
| --- | --- |
| Severity | Medium |
| Confidence | Medium (filter behavior not browser-verified) |
| Evidence | `_applyBoomCollision` → `raycaster.intersectObjects(scene.children, true)` excluding pawn; clones per frame. |
| Consequence | Helpers/sky/atmosphere may pull boom; CPU cost on dense meshes. |
| Action | Layer/mask to collidable geometry; reuse vectors; optional Rapier ray. |
| When | Before third-person content push |

---

### F-CTRL-06 — Eye height vs collision capsule height decoupled

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | First-person eye uses `eyeHeight`; body from hierarchy capsule; camera placement assumes capsule ≈ eye height. |
| Consequence | Custom capsules misplace camera. |
| Action | Derive eye from capsule or validate/link fields in UI. |
| When | With Collision Details polish |

---

### F-DISK-01 — Folder delete can recursively remove real asset directories

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `applyFolderOpWithDisk` delete → `fs.rm(delAbs, { recursive: true, force: true })` when registry asset count is 0. `isBuiltinContentFolder` case-sensitive; hidden roots (`previews`, `fixtures`) creatable then deletable; `fonts/` unregistered-but-needed can appear empty. |
| Consequence | Local wipe of textures/fonts/previews; recoverable via git if tracked, not if only local. |
| Action | Deny delete of hidden/system/kind roots case-insensitively; refuse delete unless disk listing empty of **files**; never `rm -rf` kind buckets. |
| When | **Now** |

---

### F-DISK-02 — `move-asset` often label-only; sync reverts nested moves

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `contentFolders` move-asset sets `folder`, leaves `path`; disk loop only moves when `path` changes; `reconcileAssetFoldersFromPaths` restores folder from path. |
| Consequence | “Disk mirrored” claim false for common drag-move; user trust loss. |
| Action | Remap `path` + rename file on move-asset, or disable move until implemented; add API test. |
| When | **Now** |

---

### F-DISK-03 — Registry↔disk sync incomplete / stale folders

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Sync adopts disk mainly for Levels + built-in Controllers; union folder merge; stale entries like non-existent folders remain in `registry.json`. |
| Consequence | Browser shows ghost folders; drift grows. |
| Action | Prune missing folders; optional full disk adopt for known kinds. |
| When | Before large content campaigns |

---

### F-DISK-04 — Nested-folder import not reachable from UI

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `importTextureFile` / mesh import clients omit folder; viewers force kind roots; acceptance manual check #4 claims nested import. |
| Consequence | Docs false; disk layout only via folder ops / manual FS. |
| Action | Pass current Content Browser folder into import APIs. |
| When | With disk-mirror hardening |

---

### F-DISK-05 — `textures/` vs `Textures/` dual roots

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Legacy lowercase kind buckets vs `assetPathInFolder` Title Case; Windows hides split; Linux/macOS would fork. Remap is case-sensitive. |
| Consequence | Portability and migrate incompleteness. |
| Action | Single canonical casing; migrate or alias case-insensitively. |
| When | Before non-Windows primary use / large imports |

---

### F-DISK-06 — Built-in controller registry fields reset on ensure

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `ensurePlayControllerAssets` overwrites built-in name/folder/path/meta from defaults. |
| Consequence | Rename/move of built-ins appears to stick in JSON then snaps back in registry. |
| Action | Protect built-ins as read-only in UI; don’t overwrite user display fields or mark immutable. |
| When | With F-CTRL-01 |

---

### F-DISK-07 — Level registry id collisions

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `levelAssetIdFromRel` maps unsafe chars to `_` and `/` to `__`; `a b` vs `a_b` collide. |
| Consequence | One level disappears from browser. |
| Action | Hash or encode path losslessly. |
| When | Before many similarly named levels |

---

### F-DISK-08 — Levels browser display-only; nested tutorial paths fragile

| | |
| --- | --- |
| Severity | Low–Medium |
| Confidence | High |
| Evidence | No open/rename/delete for `kind:'level'` in AssetViewer; Academy hard-codes `/assets/Levels/...`; folder-op can rename `Levels/tutorials`. |
| Consequence | Broken Academy starters if folders moved. |
| Action | Protect `Levels/tutorials`; or resolve via registry. |
| When | Before Content Browser level management |

---

### F-DISK-09 — Level file API is basename-only (nested `Levels/tutorials/*` not loadable/saveable via `/api/levels`)

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `vite-plugins/levelFileApi.js` `resolveSafeLevelPath` rejects any `/` in the name; `listLevels` only `readdir`s the Levels root. Registry still lists `tutorials/*.json` via disk sync. Academy uses static `/assets/Levels/...` fetch. |
| Consequence | File → Open/Save cannot target tutorial starters; Content Browser level entries and the level API disagree. |
| Action | Allow contained relative paths under `Levels/` (same rules as assets), or document tutorials as static-only and hide them from Open Level. |
| When | Before treating Levels Content Browser as openable |

---

### F-PLAY-03 — Stop restore omits `world.play`

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `serializeLevel` writes `play`. `_applyAuthoredSnapshot` restores name/schema/mapMode/ambient/scene/renderer/postProcessing/actors but **not** `this.world.play` (`GameRuntime.js` ~483–495). |
| Consequence | Today Play does not mutate `world.play`, so silent. Any future in-Play mutation (or a bad partial edit during pending) would leave Stop with a stale play block vs snapshot. |
| Action | Assign `this.world.play = normalizeWorldPlay(restored.play)` in `_applyAuthoredSnapshot`; add a round-trip test. |
| When | **Now** (cheap correctness) |

---

### F-PWIN-01 — `play-window.html` missing from production build

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `vite.config.js` input: `main`, `player` only. `dist/` has no `play-window.html`. Editor opens `/play-window.html?id=…`. |
| Consequence | Play ▾ fixed sizes work in Vite serve; **404 after `npm run build` / static deploy**. |
| Action | Add `play-window` to build inputs; assert in a smoke test or build checklist. |
| When | **Now** |

---

### F-PWIN-02 — Play window depends on shared opener sessionStorage

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Payload written then `window.open`; child `takePlayWindowPayload` reads sessionStorage. Breaks if `noopener`/COOP isolates storage. |
| Consequence | Silent “payload missing” failures under hardened window features. |
| Action | Prefer `BroadcastChannel` / `postMessage` with structured clone; document opener requirement. |
| When | Before relying on Play window in demos |

---

### F-PWIN-03 — External Play ignores unsaved asset-library drafts

| | |
| --- | --- |
| Severity | Low (Informational if documented) |
| Confidence | High |
| Evidence | Payload = `serializeLevel(world)` only; assets from static resolver. |
| Consequence | Surprising material/controller draft mismatch vs in-editor Play. |
| Action | Document; or block external Play when libraries dirty. |
| When | Docs pass |

---

### F-PLAY-01r — Residual Play-pending edit window

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Snapshot serialized early in `play()`; many edit guards still `mode === 'play'` only; `isPlayActive` used for starting Play but not consistently for edits. Async now also awaits character/controller resolve. |
| Consequence | Edits during pending can still desync colliders vs restore snapshot. |
| Action | Gate all mutations on `runtime.isPlayActive \|\| isExternalPlayActive()`. |
| When | **Now** |

---

### F-ARCH-01 / F-ARCH-02 — Carry-forward (unchanged)

See prior audit. Three still enters components/rules/geometry/serialization via `runtime/*`. Boundary regex still misses multiline/dynamic imports (~21% edges). Full manual parse still shows clean player/runtime→editor graph.

---

### F-DOC-01 — Status docs lag new Play + metrics

| | |
| --- | --- |
| Severity | Low |
| Confidence | High |
| Evidence | MISSION Characters row; TECHNICAL_STATUS test/lint/line counts; README placeholders; ACCEPTANCE gaps above. |
| Action | Refresh MISSION/TECHNICAL_STATUS/README/ACCEPTANCE notes to match collision-only Play + known Controller/disk gaps. |
| When | **Now** (cheap) |

---

## 6. Testing and reliability (delta)

| Aspect | Verdict |
| --- | --- |
| Suite health | **Green** 1747/209 — prior level-count fail fixed |
| New unit coverage | Strong for pure normalize/hierarchy/layout helpers |
| Integration holes | `createPlayController` mocked in lifecycle tests; no standalone test for `characterId` / custom controller / play-window build entry |
| Disk API | Almost no automated coverage of `applyFolderOpWithDisk` delete/move safety |
| Lint | 161 warnings (↑ from 153 at prior audit; docs claim 145) |
| Browser | Controllers 1P/3P/iso, Play window sizes, folder wipe scenarios **unverified here** |

---

## 7. Technical debt register (updated)

| Debt | Class | Notes |
| --- | --- | --- |
| F-CTRL-01/02 Controller/mesh Play contract | Architectural / Product honesty | Highest new priority |
| F-DISK-01/02 Folder op safety & move | Reliability / Data loss | Highest new ops risk |
| F-PWIN-01 Build entry | Shipability | Cheap fix |
| F-ARCH-01/02 Neutral layers / parser | Portability / False CI confidence | Carry-forward |
| Dual folder vs path model | Maintainability | Emerged with disk mirror |
| Ragdoll/anim under editor/ | Integration | Carry-forward |
| Material clone / draw calls | Performance | Carry-forward |
| EditorContext growth uncapped | Maintainability | +65 lines; no budget |
| `assetFileApi.js` size (~1570) | Maintainability | Grew ~435 lines |

---

## 8. Prioritized corrective actions

### Do now (cheap / high leverage)

1. **F-PWIN-01** — add `play-window.html` to Vite build inputs; confirm in `dist/`.
2. **F-DISK-01** — harden folder delete (case-insensitive protected roots; no wipe of kind/hidden/system dirs).
3. **F-CTRL-04** — fix `boomLag` singularity.
4. **F-PLAY-01r** — block edits on `isPlayActive`.
5. **F-PLAY-03** — restore `world.play` in `_applyAuthoredSnapshot`.
6. **F-DOC-01** — refresh MISSION / TECHNICAL_STATUS / ACCEPTANCE caveats.
7. **F-ARCH-02** — harden architectureBoundaries parser (still unpaid debt).

### Before calling Controllers / Characters Play “done”

7. **F-CTRL-01** — honor controller asset id + `play` (+ custom assets).
8. **F-CTRL-02** — render character mesh in Play/player.
9. **F-CTRL-03/06** — hierarchy/eye semantics match UI.
10. Standalone tests: spawn `characterId`, third/iso, loadController custom id.

### Before heavy Content Browser content work

11. **F-DISK-02/04/05** — real file moves; nested import; casing policy.
12. API tests for folder-op disk path (create hidden → delete must fail).
13. **F-DISK-07/08/09** — level ids; protect tutorials path; nested level API or static-only policy.

### Deliberately leave alone (for now)

- Full ECS / immutable world rewrite.
- Phase 2G / World Map / Visual Scripting / Dialogue / UI Editor (unapproved).
- Four-pane perf ahead of single-pane closure.
- Expanding Three-flavored save exceptions.
- Deep ragdoll in Play until mesh+clip path exists.

---

## 9. Architectural strengths to preserve

1. Designer-owned sequence + AGENTS feature pattern.
2. Shared `GameRuntime` / `createPlayController` for all Play entry points.
3. Engine-neutral `world.play` + pawn hierarchy data modules.
4. Standalone player still import-clean of editor/React.
5. Controllers and Levels as Content Browser assets (right abstraction).
6. Localhost guards + spend gates on AI APIs.
7. Lean production dependencies.
8. Acceptance docs habit (needs honesty patches, not abandonment).
9. Units boundary via `core/units.js`.
10. Growing automated suite that stayed green through a large feature merge.

---

## 10. Development readiness assessment

| Milestone | Ready? |
| --- | --- |
| Continue Level Editor acceptance / perf | **Yes** |
| Use Play controllers (first-person, level defaults) | **Yes**, with caveats |
| Treat Controllers assets / third-person as finished | **No** — F-CTRL-01/02/03/04 |
| Heavy Content Browser folder reorganization | **No** — F-DISK-01/02 |
| Production/static deploy of Play ▾ window | **No** — F-PWIN-01 |
| Characters mesh/anim/ragdoll in Play | **No** |
| Phase 2G start | Technically prepared; needs designer approval |
| Full game systems | Authoring spine ready; gameplay host still thin |

### Subsystem scores (1–10) — engineering quality vs completeness

| Subsystem | Eng. quality | Completeness | Notes |
| --- | --- | --- | --- |
| Core / world.play | 8 | 8 | Clean normalize |
| PlayerPawn hierarchy data | 8 | 7 | Richer than runtime applies |
| runtime/play controllers | 7 | 6 | 1P solid; 3P/iso gaps |
| Standalone player Play path | 8 | 6 | Wired; thin tests; no mesh |
| Play window | 6 | 5 | Good idea; missing build entry |
| Disk-mirrored Content Browser | 5 | 5 | Dangerous edges; dual model |
| Levels-as-assets | 7 | 5 | Paths good; browser UX thin |
| Controllers-as-assets | 6 | 4 | Authoring ahead of Play |
| Characters Play (mesh/anim) | 4 | 2 | Collision-only |
| Boundaries / portability | 6 | — | Leak + parser debt remain |
| Testing / CI | 7 | — | Green; weak disk/Play integration |

---

## 11. Areas requiring further investigation

1. Browser: 1P/3P/iso on a real level; boom collision vs helpers; `boomLag` slider.
2. Browser: Play ▾ sizes; pointer lock in popup; production build 404 confirmation.
3. Probe: create folder `Textures`/`fonts`/`previews` then delete — confirm wipe on this machine.
4. Whether editor Play blocks dirty external-window overlap correctly.
5. Re-measure draw calls after Controllers (unchanged architecture suspicion).
6. Prefab/History interactions when applying Controllers (not deep-dived).

---

## 12. Audit coverage and limitations

**Covered:** Git delta since `45975fd`; Play/Pawn/controller/player paths; disk layout + folder API; play-window coupling; architectureBoundaries source; MISSION/TECHNICAL_STATUS/ACCEPTANCE contradictions; `npm test` / `lint` / `build`.

**Not covered:** Interactive browser; GPU timing; paid AI; exhaustive editor read; live folder-delete destruction test against real `public/assets` (static evidence only); GitHub Actions run on this SHA.

---

## Conclusion

The project’s direction remains **sustainable**, and the new Play/Controller/Pawn work is the **correct kind** of extension: data in neutral modules, adapters in `runtime/play`, proof in `player.html`.

The main failure mode right now is **product oversell**: Controllers and Characters look deeply authored in the UI while Play honors only a slice (mode + collision pawn), Content Browser “disk mirror” is unsafe at the edges, and the Play window is a **dev-server-only** feature until it joins the Vite build.

Fix the contract mismatches and the disk foot-guns next. Do not deepen Controller/Pawn UI further until Apply → Play → player round-trips the same JSON. Keep ragdoll and animation out of “done” until they share that path.
