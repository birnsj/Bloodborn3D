# BloodBound3D — Comprehensive Engineering and Architecture Audit

| Field | Value |
| --- | --- |
| Audited commit | `45975fdbe6ad6b920f8358df95bc138e997b224f` |
| Branch | `main` (tracking `origin/main`) |
| Commit subject | Stabilize meshyrig ragdoll limp with human joints and collision helpers. |
| Commit date | 2026-11-30 00:06:04 -0500 |
| Audit date | 2026-11-30 |
| Working tree at audit | Dirty (see §2). Report targets the commit tree unless noted. |
| Scope | Investigation only. No source, dependency, asset, architecture, or roadmap changes. |
| Method | Independent source inspection; parallel subsystem deep-dives; `npm test`, `npm run lint`, `npm run build`. No browser interactive verification. No paid AI generation. |

---

## 1. Executive assessment

BloodBound3D is being built **correctly as a level-production suite**, with unusual discipline for a browser prototype of this age: engine-neutral authored data as policy, a real standalone player, enforced (if incomplete) layer tests, lean production dependencies, and a large acceptance/test culture.

It is **not yet a complete game toolchain**. That is expected for the current phase and is **not** scored as architectural failure. The critical distinction is this:

- **Authoring and level runtime spine:** fundamentally sound and extensible.
- **Gameplay runtime layer** (systems tick, character/animation playback in `runtime/` + `player.html`, triggers, dialogue, UI): largely absent by design so far.
- **Main risk:** continuing to deepen **editor-only preview** (Characters, Animation, Meshy ragdoll) without a player path — which would leave the ship surface hollow while the tool looks finished.

**Answers to the closing questions**

| Question | Answer |
| --- | --- |
| Is the architecture fundamentally sound? | **Yes**, for authored levels + FPS walkthrough. Boundable restructuring of the runtime is needed before full gameplay, not a rewrite. |
| Becoming unnecessarily complex? | **Partially.** Editor surface and AI tooling are rich; some complexity is earned. Hub objects and preview-as-product paths are the unnecessary risk. |
| Significant architectural mistakes already embedded? | **A few real ones**, not fatal: neutral layers transitively pull Three via `runtime/`; Play snapshot race; draw-call/material cloning structure; Characters/Animation runtime missing while preview is deep. |
| Can existing editor + runtime support the intended game? | **Levels yes. Full game only after** runtime extension points, character/animation move into `runtime`/`player`, and (later) scripting/dialogue/UI data + playback. |
| Most likely to need substantial rework? | Character/animation playback host; material/draw submission; subtractive World Solid batching assumptions; Play entity-state model when save-games/NPC state arrive. |
| Prohibitively expensive as content grows? | Uncompressed texture retention across levels; no mesh/texture dedup; git-tracked asset weight; draw calls ∝ material slots × shadows; cutter drag full-rebuild. |
| Correct now? | See §11 (cheap correctness + false CI confidence). |
| Leave alone? | Mutable World + revision pattern; known Three-flavored world exceptions; four-pane perf until single-pane is closed; Phase 2G until approved. |
| Technical direction sustainable? | **Yes**, if player.html remains the definition of “done” for gameplay systems and workspace priority is locked. |

---

## 2. Verified repository baseline

### 2.1 Git state

- HEAD: `45975fdbe6ad6b920f8358df95bc138e997b224f`
- `main` matched `origin/main` at audit start for the commit tip.
- Uncommitted local changes present (not part of the audited commit tree):
  - `.gitignore` (OpenArt staging ignore widened in this session)
  - `public/characters/char_5168eabbe8e0.json`
  - `public/characters/index.json`

### 2.2 Intended architecture (from docs, then verified)

Authoritative product intent: `docs/MISSION.md`, `AGENTS.md`, `docs/ROADMAP.md`, `docs/TECHNICAL_STATUS.md`.

- Integrated browser authoring suite + shared Three/Rapier runtime.
- Engine-neutral JSON; target engine undecided.
- Standalone `player.html` is the ship proof for playtime features.
- Designer owns phase/workspace sequence; Phase 2G / World Map reserved.
- Units: 100 editor units = 1 meter at the engine boundary.

### 2.3 Automated verification (executed this audit)

| Check | Result |
| --- | --- |
| `npm test` | **FAIL** — 194 files pass, 1 file fail; **1669 / 1670** tests pass |
| Failing test | `geometryValidationCarve.test.js` — expects **28** shipped level JSON files; disk has **27** |
| `npm run lint` | exit 0 · **153** warning lines counted |
| `npm run build` | **succeeds** (~756 ms); known large-chunk / ineffective-dynamic-import notices |

### 2.4 Documentation vs reality (contradictions)

| Claim | Reality |
| --- | --- |
| TECHNICAL_STATUS: 1582 tests / 177 files; lint 145 warnings | Live: 1670 tests / 195 files; 1 fail; **153** lint warnings |
| TECHNICAL_STATUS standalone player note “1400 / 159” | Stale relative to current suite |
| AGENTS.md: components/serialization/rules/geometry have no Three “in the code today” | **Direct** imports avoid Three; **transitive** imports through `runtime/surfaces.js` and related modules pull Three into those layers |
| ACCEPTANCE_INCREMENTAL_SYNC: sync O(n) | Hierarchy walk uses `getChildren` filter over all actors → **O(N²)** visits |
| EVAL_SUBTRACTIVE_RENDERING / older scale docs: World Solid “≤6 materials” | Current code uses **per-panel** surface ids and material clones (post `dbb9d1d` era) |
| geometryValidationCarve: 28 levels | **27** `.json` files under `public/levels/` |
| TEST_MAP: Characters/Animation “no code to test” (if still present in places) | Schema tests and libraries exist |

---

## 3. Architectural assessment

### 3.1 What holds

- **No static import cycles** among non-test `src/` modules (verified by import-graph walk in this audit).
- **`core` has no Three/React/Rapier** directly or transitively through its own graph (uses `uuid` only beyond core).
- **`runtime` → `editor` = 0**; **player closure** reaches no `editor` / `ui` / `tutorials` / React.
- Actor/component/world ownership is centralized; Play uses the same `GameRuntime` as the editor; Stop restores via deserialize.
- Dev APIs are `apply: 'serve'` and localhost-guarded (`isLocalDevHost`).

### 3.2 Structural gaps (readiness vs completeness)

| Area | Status |
| --- | --- |
| Authored World / serialization / undo for levels | Ready |
| Geometry + materials authoring | Ready |
| FPS Play walker + physics for static levels | Ready |
| Component visual/collider **extension registry** | Missing — closed if/else chains |
| Runtime entity state separate from authored World | Missing — needed before save-games / NPC AI |
| Systems tick / event bus / triggers | Missing (completeness) |
| Characters / Animation in `runtime` + player | Missing (architecture must move preview code) |

**Verdict:** The data/authoring spine can host the full game with **bounded** runtime restructuring. The current runtime is a **static level + first-person walker**, not a general gameplay host. That is a phase gap with real architectural follow-through cost — not a reason to rewrite the editor.

---

## 4. Detailed subsystem assessments

### 4.1 Core / serialization / undo / Play

**Strengths:** Strict structural validation on load; unknown component types round-trip; id-addressed commands; HistoryStack restores stack on undo/redo throw; Play token guards overlapping sessions; Rapier dispose is idempotent.

**Issues:** Play snapshot taken before async init (F-PLAY-01); stop/dispose exception atomicity (F-PLAY-02); single-command undo can leave partial mutation; no generic undo for Characters/Animation libraries; `schemaVersion` encodes ConvexBrush presence more than format evolution.

### 4.2 Rendering

**Strengths:** Shared vs owned GPU resources; visual epochs; documented soak with Δtex/geo discipline; multi-pane scissor isolation; honest historical FPS documentation culture.

**Issues:** Per-slot material `clone()` → draw calls scale poorly (F-RND-01); no material instance cache (F-RND-02); texture `clone()` can bump shared source version (F-RND-03); shadows every frame with no static cache (F-RND-04); multiple scene traversals per frame (F-RND-05); player builds `SceneView({ editMode: true })` then hides overlays (F-RND-06); World Solid per-panel materials stale vs older batching claims (F-RND-07).

**Measured vs static analysis:** All FPS/ms figures below are **historical from docs**, not re-measured in this audit. Static analysis findings are labeled separately.

### 4.3 Physics / player controller

**Strengths:** Fixed 60 Hz step; visibility suspend; collider/render carve agreement for brushes.

**Issues:** Linear damping 4 on whole linear velocity (F-PHY-01 — analytic); no render interpolation (F-PHY-02); hand-rolled capsule + single center ray, no Rapier character controller (F-PHY-03); unguarded frame loop (F-PHY-04).

### 4.4 Geometry / levels

**Strengths:** ConvexBrush validation; layered geometry payload rules; semantic surface ids; UV composition contract; 512 solid cap with diagnostics.

**Issues:** Non-unit-scale / non-axis-aligned cutters silently fail to cut (F-GEO-01); carve fragmentation without merge (F-GEO-02); cutter move rebuilds all additive brushes (F-GEO-03); pivot offset inconsistent in Align / some intersection paths (F-GEO-04).

### 4.5 Assets / AI pipeline

**Strengths:** Estimate → approve spend gates for Meshy/OpenArt; atomic registry lock pattern exists; OpenArt recovery/sidecars; provider names largely absent from core/runtime.

**Issues:** Characters/animations create/delete paths do not use `resolveContainedPath` (F-API-01); no content-hash dedup on mesh import (F-AST-01); character/animation schema versioning strips unknowns (F-CHA-01); repo asset weight (~217–227 MB public/assets); Ask ChatGPT spend UX is a documented exception to AGENTS gate language.

### 4.6 Characters / Animation

**Strengths:** Plain JSON schemas; compact docs; authoring can extend without rewriting data if versioning is fixed first.

**Issues:** No Character component / no player load path (expected phase gap — F-CHA-02 informational); clip bridge + mixer + ragdoll live under `editor/` (F-CHA-03); root motion stripped only at preview; tracks use Three PropertyBinding path grammar; Meshy bone-name coupling.

### 4.7 Editor usability (source-inferred; not interactively verified)

No React error boundary (F-ED-01); Characters/Animation edits bypass HistoryStack; Academy camera copy may contradict shortcuts catalog; global shortcuts may ignore modal focus (confidence Medium).

---

## 5. Source-level findings register

Severity: Critical | High | Medium | Low | Informational.  
Confidence: High | Medium | Low.

Only findings with source evidence are listed. Speculative items are either omitted or marked Informational with low confidence.

---

### F-ARCH-01 — Neutral layers transitively depend on Three.js

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `src/components/BrushComponent.js:4-9` imports `../runtime/wallOpenings.js` and `../runtime/surfaces.js`. `src/runtime/surfaces.js:11` — `import * as THREE from 'three'`. Same pattern: Arch/Column/ConvexBrush/CurvedWall/Ramp/Stair components; `src/rules/alignSurfaces.js`; `src/geometry/convert.js`; serialization geometry validation → `runtime/brushBoolean` / brush geometry. |
| Explanation | AGENTS.md claims these layers have no Three. Direct imports look clean; module graph is not. |
| Consequence | Headless validation / alternate-engine tooling cannot load level components without Three. New workspaces will copy the leak. |
| Action | Split pure surface-ID / UV / opening normalization into `geometry` or `rules`; leave Three adapters in `runtime`. |
| Complexity | Medium |
| When | **Before** expanding Characters/Animation/Scripting data that follows the same pattern; cheap relative to later untangle |

---

### F-ARCH-02 — Boundary test misses multi-line and dynamic imports

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `src/tests/architectureBoundaries.test.js:14` — `IMPORT_RE` uses `[^'"\n]+from` (stops at newline). Dynamic `import()` not scanned. Independent parse found ~20% of relative imports invisible to the regex; current graph still clean, so failure is **latent**. |
| Consequence | False confidence as runtime Character/Animation modules are added. |
| Action | Fix parser (multi-line + dynamic); optionally assert no `three`/`react`/`@dimforge` in declared-neutral dirs. |
| Complexity | Low |
| When | **Now** |

---

### F-ARCH-03 — Closed component dispatch; no adapter registry

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `src/runtime/sceneView/actorSync.js` visual build if/else over component types; `PhysicsWorld.buildFromWorld` parallel structure; `componentRegistry.js` hard-coded map without `register()`. |
| Consequence | Each new gameplay component edits many files; AGENTS “registration” pattern is incomplete. |
| Action | Introduce visual/collider/details registration hooks when adding Character (or next non-geometry component). |
| Complexity | Medium |
| When | **Before Characters in levels** |

---

### F-ARCH-04 — Authored World is also runtime state

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Play mutates live `World`/`Actor` objects; Stop rebuilds from JSON (`GameRuntime` restore path). No separate runtime entity layer. |
| Consequence | Save-games, streaming, NPC AI state, dialogue runtime state have nowhere clean to live. |
| Action | Design runtime instance state when first needed; do not invent it early for static levels. |
| Complexity | High |
| When | **Before** World Map transitions / save-games / AI — not required for static level Play |

---

### F-PLAY-01 — Play snapshot taken before async init; edits allowed in window

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High (code); Medium (frequency) |
| Evidence | `src/runtime/GameRuntime.js:261-276` — `serializeLevel` at 262, then `await physics.init()` and `preloadStaticMeshColliders`, then `authoredSnapshot = snapshot` at 276. Mode becomes `'play'` only in `_beginPlaySession` (~325). Editor edit guards check `mode === 'play'`. |
| Consequence | During Rapier/mesh preload, edits can land on the live world; Stop restores the pre-edit snapshot (lost work). Colliders build from the post-edit world (desync). |
| Action | Capture snapshot immediately before `_beginPlaySession`, or freeze editing while `_playPending`. Prefer both. |
| Complexity | Low–Medium |
| When | **Now** |

---

### F-PLAY-02 — `stop()` / `dispose()` not exception-atomic

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `GameRuntime.stop` tears down loop/player/physics then restores via deserialize; a throw mid-restore can leave `mode === 'play'` with physics freed. `dispose()` calls `stop()` first. |
| Consequence | Stuck Play mode; skipped renderer disposal. |
| Action | try/finally around restore; always clear mode and dispose remaining resources. |
| Complexity | Low |
| When | **Now** |

---

### F-PLAY-03 — Player SceneView constructed with `editMode: true`

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `GameRuntime.js:54` — `new SceneView({ canvas, editMode: true })`. Player calls `setWorld` then `play()` → `setEditMode(false)` hides overlays; edit builders still created. |
| Consequence | Player closure carries editor overlays/gizmo graph in memory and traversals; weakens “ship without editor” proof for GPU/CPU cost. |
| Action | Construct with `editMode: false` for player, or rebuild graph on Play. |
| Complexity | Medium |
| When | Before treating player as ship target |

---

### F-SYNC-01 — Incremental sync hierarchy walk is O(N²)

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `src/core/hierarchy.js:14-16` — `getChildren` filters all actors. `actorSync` incremental path visits actors and calls `getChildren` per node. Fingerprints use serialize/stable stringify per actor multiple times. |
| Consequence | Edit latency grows faster than docs’ “O(n)” claim; untested at game-scale actor counts (largest shipped acceptance level ~101 actors). |
| Action | Child index on World; dirty-set sync; skip unchanged world ambient/scene apply. |
| Complexity | Medium |
| When | Before large procedural maps / 1k+ actors |

---

### F-RND-01 / F-RND-02 — Per-slot material clones; no material cache

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High |
| Evidence | `src/runtime/sceneView/geometryVisuals.js` — repeated `fallback.clone()` per surface slot (multiple call sites). `createThreeMaterial` (`materialFactory.js:309+`) builds new materials and `tex.clone()` per map with no shared material cache. |
| Consequence | Box brush ≈ 6 draw calls even with one material; cost multiplies across shadow faces and depth prepass. Documented player CPU ~2.6 ms with shadows ~70% is consistent with a draw-call-heavy shape (historical). |
| Action | Merge same-material slots; cache materials by (definition id + UV channel key). |
| Complexity | Medium–High |
| When | **Before** large levels / Characters casting shadows |

---

### F-RND-03 — Texture clone bumps shared source version

| | |
| --- | --- |
| Severity | Medium |
| Confidence | Medium (Three 0.187 mechanism verified in node_modules; magnitude unmeasured) |
| Evidence | `materialFactory.js:336-344` — `tex.clone()` + sampling/`needsUpdate`. Three `Texture.needsUpdate` increments shared `source.version`. |
| Consequence | Possible GPU re-upload hitches when assigning materials. |
| Action | Fix with material cache; avoid unnecessary source invalidation. |
| Complexity | Medium |
| When | With F-RND-01/02 |

---

### F-RND-04 — Shadows re-render every frame; no budget

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | SceneView enables shadows; no static-only skip path. Historical: MISSION.md player measurement — shadows ~70% of 2.6 ms CPU; off → 0.8 ms. |
| Consequence | Scales with casters × lights; harder once dynamic characters exist. |
| Action | Update-on-change for static lights; shadow light budget; caster filters. |
| Complexity | Medium |
| When | Before Characters runtime / more shadow lights |

---

### F-RND-05 — Multiple full-scene traversals per frame

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High (count); cost unmeasured |
| Evidence | `viewportRendering.js` / environment tick paths — lensflare, environment surfaces, sky precedence, environment visuals (~4 traversals single-pane; more in multi-pane). |
| Consequence | CPU scales with node count even when effects idle. |
| Action | Flat registries / cached visibility flags per pane. |
| Complexity | Medium |
| When | When actor counts grow |

---

### F-RND-06 — World Solid per-panel materials vs older batching claims

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `brushGeometry.js` per-panel surface ids; `geometryVisuals.js` clones material per panel; tests allow >6 surface ids. Older EVAL docs claim ≤6 materials / dramatic reductions. |
| Consequence | Production planning against stale batching numbers; 512-solid justification partially outdated. |
| Action | Re-measure draw calls/materials on subtractive mazes; then dedupe + spatial chunks. |
| Complexity | Measure: Low; fix: Medium |
| When | Before relying on 512 cap for large subtractive content |

---

### F-RND-07 — No WebGL context-loss recovery

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High (absence) |
| Evidence | No `webglcontextlost` / `webglcontextrestored` handlers found under `src/`. |
| Consequence | GPU reset → dead canvas until reload. |
| Action | Handle loss/restore; `forceContextLoss` on dispose. |
| Complexity | Medium |
| When | Before shipping player |

---

### F-PHY-01 — Player linear damping 4 affects vertical velocity

| | |
| --- | --- |
| Severity | Medium |
| Confidence | Medium (analytic; needs playtest) |
| Evidence | `PhysicsWorld.js:747` — `.setLinearDamping(4)`. `PlayerController` preserves `vy` from body for jump. |
| Consequence | Jump apex / fall speed may not match authoring intuition from `vy = 4.5`. |
| Action | Measure apex/fall; consider axis-specific damping or character controller. |
| Complexity | Low–Medium |
| When | Before level traversal design depends on jump feel |

---

### F-PHY-02 — No physics render interpolation

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Fixed 60 Hz step; camera synced from body each frame without interpolating accumulator remainder. |
| Consequence | Positional judder on high-refresh displays. |
| Action | Interpolate camera translation between physics states. |
| Complexity | Medium |
| When | Player quality pass |

---

### F-PHY-03 — Hand-rolled character vs Rapier character controller

| | |
| --- | --- |
| Severity | Medium |
| Confidence | Medium (predicted edge cases) |
| Evidence | No `KinematicCharacterController` usage; single center ground ray; stair assist constants. |
| Consequence | Edge grounding misses; seam bumps; no moving platforms / slope limit model. |
| Action | Evaluate Rapier character controller when traversal quality is a milestone. |
| Complexity | High |
| When | Before traversal sign-off |

---

### F-PHY-04 — Frame loop unguarded

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `GameRuntime` `_scheduleFrame` → `_update` without try/finally around player/physics/render schedule. |
| Consequence | One throw freezes Play/edit loop until reload. |
| Action | try/finally; always reschedule unless disposed. |
| Complexity | Low |
| When | **Now** |

---

### F-GEO-01 — Scaled / non-axis-aligned cutters silently fail

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `brushBoolean.js` `isAxisAlignedRotationMatrix` requires unit columns; scale ≠ 1 fails. Warnings from `getBrushRenderSolids` appear unused by UI. |
| Consequence | Designer scales a cutter; hole never appears; no clear feedback. |
| Action | Surface warnings in status/UI; optionally support scaled cutters. |
| Complexity | Low (warn) / High (support) |
| When | Now for warnings |

---

### F-GEO-02 — Carve fragmentation without merge

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `brushBoolean.js` 3×3×3 fragment grid, no merge; up to ~26 pieces per interior cutter; physics cuboid per piece; 512 cap. |
| Consequence | Dense interiors hit solid cap faster than “cutter count” intuition. |
| Action | Merge coplanar fragments; document piece inflation. |
| Complexity | Medium–High |
| When | Before dense subtractive interiors |

---

### F-GEO-03 — Cutter move rebuilds all additive brushes

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `actorSync` carve-dirty path force-rebuilds additives + World Solid; `PhysicsWorld.buildFromWorld` full rebuild. |
| Consequence | Dragging cutters expensive on large levels. |
| Action | Dependency-local rebuilds. |
| Complexity | High |
| When | Large subtractive levels |

---

### F-GEO-04 — Pivot / contentOffset inconsistency

| | |
| --- | --- |
| Severity | Medium |
| Confidence | Medium |
| Evidence | Cutters use `getContentWorldMatrix`; Align (`alignSurfaces.js`) and some intersection paths use `getWorldMatrix`. |
| Consequence | Align / eligibility wrong after pivot edit. |
| Action | Standardize on content matrix for geometry ops. |
| Complexity | Medium |
| When | Before pivot editing is heavily used on structural brushes |

---

### F-API-01 — Characters/animations file APIs trust client ids in paths

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `vite-plugins/charactersApi.js:69-88` — `body.id` → `path.join(CHAR_ROOT, \`${character.id}.json\`)`. `normalizeCharacter` (`characterSchema.js:155-157`) only trims string. Same class of issue in animations create/delete. Read paths sanitize; create/delete less so. Mitigated by `isLocalDevHost`. |
| Consequence | Local process / buggy client can write outside intended folder. |
| Action | Reuse `resolveContainedPath` / id allowlist (`^[a-zA-Z0-9_-]+$`). |
| Complexity | Low |
| When | **Now** |

---

### F-AST-01 — No content-hash dedup on mesh import

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Import paths assign new random ids; no hash equality check before write. |
| Consequence | Retries/re-imports duplicate multi‑MB GLBs; registry growth. |
| Action | Hash-based reuse or soft-warn duplicate. |
| Complexity | Medium |
| When | Before heavy AI mesh import campaigns |

---

### F-CHA-01 — Character/animation schema “versioning” overwrites and strips

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `normalizeCharacter` always sets `schemaVersion: CHARACTER_SCHEMA_VERSION` and rebuilds known fields only (`characterSchema.js:161-172`). Animation clip normalize analogous. |
| Consequence | Future fields silently dropped on save; v2 docs re-labeled as v1. |
| Action | Copy level deserializer’s supported-version reject / migration table pattern. |
| Complexity | Medium |
| When | **Before first schema extension** (sockets, state machines, blend trees) |

---

### F-CHA-02 — No Character/Animation runtime in player (phase gap)

| | |
| --- | --- |
| Severity | Informational |
| Confidence | High |
| Evidence | No Character type in `componentRegistry`; clip bridge under `src/editor/animation/clipThreeBridge.js`; ragdoll under `src/editor/meshy/previewRagdoll.js`; player resolver does not load `public/characters` / `public/animations`. ACCEPTANCE_ANIMATION_V0 scopes runtime out. |
| Consequence | Not a defect vs current phase; **becomes High** if treated as “done.” |
| Action | Keep as explicit milestone: Character component + runtime mixer + player proof. |
| Complexity | High |
| When | When Characters enter Play |

---

### F-CHA-03 — Preview is the only animation/ragdoll host

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `MeshyModelPreview.jsx` owns mixer / hard-cut clip switch; `previewRagdoll.js` private Rapier world; runtime cannot import editor. |
| Consequence | Blending/state machines/root-motion gameplay require extract-to-runtime or rewrite. |
| Action | Move bridge + mixer host (+ later ragdoll) into `src/runtime` before gameplay animation. |
| Complexity | High |
| When | Before Characters Play milestone |

---

### F-ED-01 — No React error boundary

| | |
| --- | --- |
| Severity | **High** |
| Confidence | High (absence); Medium (user impact) |
| Evidence | Grep: no `ErrorBoundary` / `componentDidCatch` / `getDerivedStateFromError` in `src/`. `main.jsx` mounts App directly. |
| Consequence | Panel render throw → blank editor; unsaved work may be lost (`beforeunload` does not run). |
| Action | Error boundaries around shell and major panes; preserve dirty prompt where possible. |
| Complexity | Low |
| When | **Now** |

---

### F-ED-02 — Characters/Animation library edits not undoable

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Characters workspace calls update/delete APIs directly; no HistoryStack integration (unlike level commands; Materials uses separate draft model). |
| Consequence | Violates AGENTS “every edit is undoable” for those workspaces; delete is hard. |
| Action | Decide: draft/Save-Cancel (Materials pattern) or command stack scoped to library docs. |
| Complexity | Medium |
| When | Before expanding those workspaces |

---

### F-TEST-01 — CI green while one test fails locally; stale level count

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | This audit: `geometryValidationCarve.test.js` expects 28 levels; `public/levels` has 27 JSON files. Suite otherwise passes. |
| Consequence | False confidence if CI not run on same tree; docs/tests drift. |
| Action | Update expected count or restore missing level; ratchet docs. |
| Complexity | Low |
| When | **Now** |

---

### F-TEST-02 — No automated real SceneView / player browser smoke

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Lifecycle tests mock SceneView/PlayerController; TEST_MAP documents no rendering tests; CI = test+lint+build only. |
| Consequence | Player “ship proof” is manual; sync/Play regressions can pass CI. |
| Action | Headless smoke: load `player.html?level=…`, assert no console errors. |
| Complexity | Medium |
| When | Before release builds |

---

### F-TEST-03 — Player asset-reference scan incomplete

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | `standalonePlayer.test.js` scans actor fields with a narrow key regex; misses some environment/PP texture refs. |
| Consequence | Missing LUT/HDR/decal can pass tests and fail in player. |
| Action | Widen scan to full level JSON asset id fields. |
| Complexity | Low |
| When | Soon |

---

### F-TEST-04 — Source-text / historical FPS assertions

| | |
| --- | --- |
| Severity | Low |
| Confidence | High |
| Evidence | Multiple tests `readSrc` regex-guard implementation text; some C5 helpers assert historical FPS constants. |
| Consequence | Refactor friction; illusion of live performance coverage. |
| Action | Prefer behavioral tests; quarantine historical constants as doc tests. |
| Complexity | Low |
| When | Opportunistic |

---

### F-PORT-01 — No stated coordinate / unit field contract

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | No up-axis/handedness contract in core docs; mix of eu vs meters in lights/fog/sky fields; raw `*100`/`/100` outside `units.js` in picking/gizmo paths. |
| Consequence | Export bugs when target engine chosen. |
| Action | Add `docs/DATA_CONTRACT.md`; grep-guard new raw unit conversions. |
| Complexity | Low |
| When | Before engine selection / export work |

---

### F-PORT-02 — Three/pmndrs-shaped serialized presentation data

| | |
| --- | --- |
| Severity | Medium |
| Confidence | High |
| Evidence | Post-processing `libraryClass` registry; EnvironmentComponent water/reflector fields; World tone-mapping / shadow enum names; PrimitiveMesh Three catalog types. Documented exceptions in AGENTS.md. |
| Consequence | Content with these features needs per-field mapping or baking at export. |
| Action | Keep no-new-exceptions rule; snapshot maximal fixture keys. |
| Complexity | N/A (policy) |
| When | Ongoing |

---

### F-DOC-01 — Status metrics drift

| | |
| --- | --- |
| Severity | Low |
| Confidence | High |
| Evidence | TECHNICAL_STATUS test/lint counts vs live 1670/195/153; EVAL subtractive claims vs per-panel code. |
| Consequence | Misleads audits and agents. |
| Action | Refresh TECHNICAL_STATUS after merges; annotate superseded EVAL numbers. |
| Complexity | Low |
| When | **Now** (docs hygiene) |

---

## 6. Performance and scalability assessment

### 6.1 Historical measurements (not re-run)

Cited from MISSION / C5 / C6 / PERFORMANCE_STABILIZATION — different machines/canvases; **not comparable as a trend**:

- Desktop (Jeff-5080 class): integrated ~59.9 FPS single (vsync), ~37.2 four-pane (MISSION).
- Earlier laptop / C6 harness: integrated ~29.8 / 9.0 at 671×507 (C6).
- Standalone player (MISSION): ~2.6 ms CPU render; shadows dominate; shadows off ~0.8 ms.

**Mission targets:** 60 FPS single/player on modest hardware; 30 FPS floor four-pane — **not closed** on modest hardware; discrepancy unexplained.

### 6.2 Static-analysis scalability

| Dimension | Assessment | Mechanism |
| --- | --- | --- |
| Brush actors | Poor above hundreds | ~6 material groups/draw slots each |
| Shadows | Poor | Full re-render × casters × lights |
| Subtractive World Solid | Caution | Per-panel materials; weak culling |
| Edit sync | OK now / poor at 1k+ | O(N²) hierarchy + fingerprints |
| Physics static | OK for current | One body/actor; documented collider init cheap at high counts |
| Animated characters | Not ready | No runtime mixer / skinned gameplay path |
| Texture VRAM | Risk | Process-lifetime caches; no per-level purge; KTX2 encode deferred |
| Asset library / git | Risk | ~217 MB+ assets tracked; no dedup |

**Priority:** Optimize from **measured** draw-call/material counts on production-like subtractive + mansion levels after F-RND-06 re-measure — do not optimize four-pane first.

---

## 7. Engine portability assessment

| Subsystem | Classification |
| --- | --- |
| World/Actor/Component, hierarchy, prefabs, serialization, geometry math, rules | **Engine-neutral** (fix F-ARCH-01 module placement) |
| Parametric mesh generators, materials PBR core, lights (semantic), glTF assets | **Portable with adapters** |
| Atmosphere / Preetham sky, many PP effects, water/reflector stacks, primitive catalog | **Partial → complete reimplementation** |
| PhysicsWorld / PlayerController | **Complete reimplementation** (authored collision flags neutral) |
| SceneView / GameRuntime / editor React | **Complete reimplementation** (not intended to port) |
| Character/animation **JSON** | **Mostly neutral**; paths/Meshy ids need mapping |
| Character/animation **preview/ragdoll code** | **Reimplement in target**; extract to runtime first even for JS player |

**Inexpensive safeguards:** fix boundary test; DATA_CONTRACT.md; fixture key snapshot; unit-conversion grep test; `// ENGINE-SPECIFIC` comments — **without** premature ECS frameworks.

---

## 8. Asset production pipeline assessment

| Aspect | Verdict |
| --- | --- |
| Spend controls | Strong (estimate/approve); Ask ChatGPT is documented exception |
| Failure recovery | OpenArt/Meshy sidecars present; estimate TTL weak |
| Dedup / GC | Weak |
| Provenance | Partial (Meshy task ids; animation provenance sometimes null) |
| Provider coupling in core/runtime | Low |
| Provider coupling in preview/rig conventions | High (Meshy bone names, 0.01 armature) |
| Scalability | Repo/CI weight and duplicate imports are the near-term limiters |

---

## 9. Testing and reliability assessment

| Aspect | Verdict |
| --- | --- |
| Volume | High (1670 tests) — quantity ≠ coverage of render/Play reality |
| Architecture tests | Valuable but parser-blind (F-ARCH-02) |
| Lifecycle tests | Strong for mocked Play/Stop / Rapier free |
| Round-trip serialize(deserialize) | Weak / missing as systematic suite |
| Rendering / player browser | Manual only |
| Live failure this audit | Stale level count (F-TEST-01) |
| Lint discipline | Warnings not CI-ratcheted; docs lag (153 vs 145) |

**Test quality concerns:** source-text guards; historical FPS constants; player asset scan holes; several History commands without direct tests.

---

## 10. Technical debt register

| Debt | Class | Type |
| --- | --- | --- |
| F-ARCH-01 Three leak into “neutral” modules | Architectural / Portability | Likely to worsen with new workspaces |
| F-PLAY-01/02 Play lifecycle races | Reliability | Immediate |
| F-RND-01/02 Material/draw structure | Performance | Emerges with content scale |
| F-CHA-03 Preview-as-runtime | Architectural / Integration | Emerges at Characters Play |
| Editor hubs (EditorContext value churn, SceneView mixin surface) | Maintainability | Acceptable prototype cost if budgets held |
| Mutable World + revision lint tax | Maintainability | Acceptable if documented |
| Asset git weight / no dedup | Asset pipeline | Expensive as content grows |
| Known Three-flavored save exceptions | Portability | Acceptable if frozen |
| Four-pane FPS | Performance | Acceptable to defer vs single-pane |

---

## 11. Prioritized corrective actions

### Do now (cheap, high leverage)

1. F-TEST-01 — fix level count assertion / docs.
2. F-ARCH-02 — harden architectureBoundaries import parser.
3. F-ED-01 — React error boundaries.
4. F-PLAY-01 — freeze edits or re-snapshot at Play commit; F-PLAY-02 atomic stop; F-PHY-04 guard frame loop.
5. F-API-01 — sanitize character/animation ids with `resolveContainedPath`.
6. F-DOC-01 — refresh TECHNICAL_STATUS metrics.

### Before Characters / Animation Play

7. F-CHA-01 schema versioning; F-CHA-03 move mixer/bridge to runtime; F-ARCH-03 adapter hooks; F-PLAY-03 player editMode.
8. F-ED-02 undo/draft policy for library docs.

### Before large production levels

9. Re-measure then F-RND-01/02/06; F-RND-04 shadow policy; F-SYNC-01; F-AST-01; texture lifecycle.

### Deliberately leave alone (for now)

- Four-pane optimization ahead of single-pane closure.
- Full ECS / immutable React world rewrite.
- Premature multi-engine abstraction layers.
- Phase 2G / World Map / Visual Scripting / Dialogue / UI (unstarted by design).
- Known documented Three presentation exceptions (do not expand).

---

## 12. Architectural strengths to preserve

1. Designer-owned scope + AGENTS feature pattern.
2. Engine-neutral **intent** for authored gameplay/level data.
3. Standalone player as ship proof (imports already clean).
4. Shared GameRuntime for editor Play and player.
5. GPU ownership + visual epochs + soak culture.
6. Strict level structural validation + schema version refuse-forward.
7. Id-addressed undo that survives Stop.
8. Localhost + spend gates on AI/file APIs.
9. Lean production dependency set (7 packages).
10. File-size budgets and acceptance documentation habit.
11. Units boundary concept (`core/units.js`) — tighten call sites, don’t abandon.
12. Honest “unverified” language in performance docs.

---

## 13. Development readiness assessment

| Milestone | Ready? |
| --- | --- |
| Continue Level Editor acceptance / perf | **Yes** |
| Materials / AI Assets polish | **Yes** (watch asset weight) |
| Phase 2G start | **Technically prepared**; needs designer approval — not blocked by architecture failure |
| Characters in Play / player | **Not ready** until runtime extraction + schema versioning |
| Full game (scripting/dialogue/UI/world map) | **Authoring spine ready**; gameplay runtime host not built |
| Alternate engine export | **Content mostly portable** with adapters; presentation exceptions + DATA_CONTRACT needed |

### Subsystem scores (1–10)

Scores separate **engineering quality** from **feature completeness**.

| Subsystem | Eng. quality | Maintainability | Scalability | Production readiness | Notes |
| --- | --- | --- | --- | --- | --- |
| Core / World model | 8 | 7 | 7 | 8 | Sound; needs child index later |
| Serialization / validation | 8 | 8 | 7 | 8 | Strong structure; shallow refs |
| Undo (levels) | 8 | 7 | 6 | 8 | Partial failure / silent no-ops |
| GameRuntime / Play | 7 | 7 | 6 | 7 | Snapshot race; thin gameplay host |
| Standalone player | 8 | 8 | 6 | 7 | Import-clean; editMode cost; no chars |
| Rendering / SceneView | 7 | 6 | 4 | 6 | Ownership good; draw/material poor scale |
| Physics / FPS controller | 7 | 7 | 6 | 6 | Solid basics; feel/edge cases open |
| Geometry / CSG / ConvexBrush | 8 | 7 | 5 | 7 | Production-usable with caveats |
| Materials / surfaces | 8 | 7 | 6 | 8 | Phase 2E complete |
| Prefabs / hierarchy | 7 | 7 | 6 | 7 | Sync transactional questions |
| Assets / AI pipeline | 7 | 6 | 5 | 7 | Gates good; dedup/weight weak |
| Characters / Animation | 6 | 5 | 3 | 3 | Data OK; runtime absent; preview deep |
| Editor shell / UX | 7 | 5 | 5 | 7 | Powerful; hubs; no error boundary |
| Portability posture | 7 | 7 | n/a | 6 | Good intent; module leak; no DATA_CONTRACT |
| Testing / CI | 7 | 6 | n/a | 6 | Volume high; one fail; weak render smoke |

---

## 14. Areas requiring further investigation

1. **Interactive browser verification** of F-PLAY-01 (edit during Play init), F-PHY-01 jump feel, Academy camera contradiction, modal+shortcut interactions.
2. **Re-measure** World Solid draw calls/materials on current code; record GPU renderer string on desktop vs laptop for MISSION discrepancy.
3. **Whether any UI consumes** `getBrushRenderSolids` warnings.
4. **Prefab sync** wrapping as single History command (read incomplete).
5. **Ask ChatGPT** spend policy formal confirmation vs AGENTS wording.
6. **InstancedMesh** path lifecycle on level switch (static analysis flagged; not executed).
7. Full command-by-command undo test matrix.

---

## 15. Audit coverage and verification limitations

**Covered:** Git baseline; AGENTS/MISSION/ROADMAP/TECHNICAL_STATUS cross-check; architecture import graph sampling; GameRuntime Play/Stop; SceneView/material/physics hotspots; geometry CSG behaviors (including small Node probes by subsystem auditor); characters/animation schemas and editor placement; vite-plugin safety patterns; portability classification; `npm test` / `lint` / `build`.

**Not covered / not executed:**

- Interactive editor or player sessions in a real browser.
- New GPU frame-time measurements.
- Paid Meshy/OpenArt/OpenAI calls.
- Exhaustive read of every editor file (~57k LOC).
- Security penetration beyond static review of localhost APIs.
- Confirmation that GitHub CI currently fails or passes on this exact tree.

**Dirty working tree** files were not treated as the design baseline.

---

## Conclusion

BloodBound3D’s **technical direction is sustainable**. The project is not collapsing under accidental architecture; it is a deliberately scoped level authoring stack with a real player path for levels. The mistakes that matter are **correctable and mostly local**: neutral-layer module placement, Play lifecycle races, draw/material submission structure, and the temptation to finish Characters/Animation in the editor preview instead of in `runtime` + `player.html`.

Build the game by extending the spine you already have. Do not rewrite the editor. Do not treat preview depth as runtime completion. Keep the designer’s sequence authority — it is one of the project’s strongest engineering controls.
