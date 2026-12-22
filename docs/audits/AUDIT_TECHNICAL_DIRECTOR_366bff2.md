# Grid Works / BloodBound3D — Technical Director Audit

| Field | Value |
| --- | --- |
| Product | Grid Works editor / BloodBound3D tool (`BloodBound3D` repo) |
| Audited commit | `366bff2` (`366bff2d1b348e5b3d9967b5e35f234928cedc91`) |
| Branch | `main` (= `origin/main`) |
| Working tree | **Clean** (no uncommitted changes at audit start) |
| Audit date | 2026-12-15 |
| Auditor role | Independent senior game-engine / technical-director review |
| Scope | Entire current repository; documentation treated as intent, not proof |
| Prior audits | `AUDIT_FULL_SYSTEM_b179960` (2026-12-08 mission), `AUDIT_FULL_SYSTEM_7940e30` (2026-12-15 status), `AUDIT_ENGINEERING_ARCHITECTURE_af27e5d` (+ pass2), `fa2957b`, `45975fd` |
| Code changes | **None** at audit time (read-only). **Remediation (same day):** see §16 — lensflare resolve, atomic Drive/Tripo/Meshy sidecars, boundary/cycle hardening, LIVE_WORKSPACES cleanup. |

### Evidence classes used below

| Tag | Meaning |
| --- | --- |
| **source-verified** | Observed in current source (path / line) |
| **execution-verified** | Observed by running a tool or exercising UI in this pass |
| **documentation-only** | Stated in docs/status; not re-proven here |
| **unverified** | Not exercised; no claim of correctness |

Severity: **Critical** / **Important** / **Minor** / **Informational**.

---

## 1. Executive summary

Grid Works at `366bff2` is a **large, disciplined browser game-production suite** with a real shared runtime and standalone player. Automated engineering gates are healthy (**3579** tests, **121** lint warnings / 0 errors, production build green, **0** npm audit vulnerabilities). Layer boundaries, Play lifecycle hardening, localhost API guards, atomic level/asset writes, and shell-free CLI spawning are **source-verified** and largely **execution-verified** via unit tests.

The project is **not production-complete as a whole-game tool**: Visual Scripting, Dialogue, UI Editor and World Map are empty placeholders (**source-verified**); Play/player character animation and ragdoll are absent from `src/runtime` and `src/player` (**source-verified**). That is incomplete product scope, not defective architecture.

The largest engineering quality gap is **verification depth**: CI does not run real browser/GPU smoke. This pass did exercise a limited standalone-player smoke in the Cursor browser (**execution-verified** canvas + capture UI); it did **not** measure FPS, Play/Stop soak, or multi-preview WebGL pressure.

**Overall technical verdict:** Architecture and code quality are **sound for continued development**. Production readiness for shipping an interactive game from this tool alone is **No**. Production readiness for authoring levels, materials, AI assets and exporting playable static-mesh levels is **Yes, with residual hygiene debt**.

---

## 2. Baseline

| Item | Result | Evidence class |
| --- | --- | --- |
| Branch / SHA | `main` @ `366bff2` | execution-verified |
| Subject | Sync status docs and Dec 15 full-system audit to git HEAD | execution-verified |
| Working tree | Clean | execution-verified |
| Commits since `b179960` | 47 | execution-verified |
| Docs read | `AGENTS.md`, `MISSION.md`, `TECHNICAL_STATUS.md`, `ROADMAP.md`, `RENDERING_ARCHITECTURE.md`, prior audits, perf notes | documentation + source |

---

## 3. Architecture assessment

### 3.1 Layer rules — sound (**source-verified**, **execution-verified** via tests)

`src/tests/architectureBoundaries.test.js` enforces:

- Neutral layers (`core`, `components`, `serialization`, `rules`, `geometry`) ↛ `runtime`/`editor`, and never reach Three.js / React / Rapier (direct + transitive).
- `runtime` ↛ `editor`.
- Standalone `player` closure avoids `editor` / `ui` / `tutorials` / React.
- Browser code ↛ `src/dev` / Node built-ins; `providers/` stays plain data.
- `SceneView` ↛ `editor`.

This matches `AGENTS.md` layer rules. Prior audit L-1 (pure helpers in `runtime/`) was remediated by moving geometry helpers to `src/geometry/` (documentation + boundary test).

### 3.2 Dependency direction / cycles

Prior engineering audits reported **0 import cycles** across production modules. This pass did not re-run a full DFS cycle detector; boundary tests covering transitive closures **execution-verified** green as part of the 3579-test suite. **Informational:** cycle-free claim for the whole graph remains **documentation-only** relative to af27e5d numbers unless a dedicated cycle script is re-run.

### 3.3 Resource ownership / Play lifecycle — strong (**source-verified**)

- `GameRuntime.stop()` uses nested `try`/`finally` so edit mode and authored snapshot restore even if teardown throws (`src/runtime/GameRuntime.js:532-569`).
- `guardWebGLContext` cancels `webglcontextlost` so restore can fire (`src/runtime/webglContextGuard.js:16-40`).
- GPU ownership model and incremental sync are covered by prior phases (**documentation-only** for full GPU soak).

### 3.4 Maintainability

**Strengths:** Large historical monoliths were split (`EditorContext`, `Viewport`, `DetailsPanel`, `SceneView`, `PhysicsWorld`, OpenArt controls, Project Art panel, asset/plugin APIs). `fileSizeBudget.test.js` ratchets growth (unlisted file cap 1500 lines; `helpContent.js` budgeted).

**Risks (Important, not Critical):**

| File | Lines (approx.) | Note |
| --- | --- | --- |
| `src/ui/hoverHelp/helpContent.js` | 1668 | Within budget 1690 |
| `src/dev/meshy/meshySession.js` | 1375 | Near cap |
| `src/editor/meshy/MeshyModelPreview.jsx` | 1316 | Near cap; lint refs-during-render hot spot |
| `src/dev/tripoMcp/tripoMcpSession.js` | 1258 | Near cap |

**Informational:** `TODO`/`FIXME`/`HACK` count in production `src/` (excl. tests) = **0** (**execution-verified** grep).

### 3.5 Incomplete vs defective

Placeholder workspaces (`PlaceholderWorkspace.jsx`) and missing runtime `AnimationMixer` are **incomplete features [I]**, consistent with designer-gated roadmap. They are **not** architectural defects.

---

## 4. System-by-system assessment

Statuses from `LIVE_WORKSPACES` (`WorkspaceNav.jsx:25-36`) + source presence. Docs alone never mark a system Live.

| System | Status | Player / Play | Quality / notes | Evidence |
| --- | --- | --- | --- | --- |
| Level editing & geometry | Live | Yes | ConvexBrush, subtractive, UV/surface, undo | source + tests |
| Rendering / lighting / shadows / reflections | Live | Yes | Planar Reflector actors, SSR, probes, quality presets; Phase 5 shadow gate **measured** in docs/perf | source + documentation-only measurements |
| Materials / textures | Substantial | Yes | Instances, PBR gen, Material/Texture editors | source + tests |
| Physics / collision | Live | Yes | Rapier; Play/Stop disposal tested | source + tests |
| Characters | Partial | Static mesh only | Editor preview + ragdoll preview; no runtime mixer | source-verified: no `AnimationMixer` in `runtime`/`player` |
| Animation | v0 | No clip playback | Library/preview/edit tools; no state machines | source |
| Particles | Live V2 | Yes | Emitter visual in runtime | source: `createParticleEmitterVisual.js` |
| Standalone player | Live | N/A | Shared `GameRuntime`; smoke this pass | execution-verified canvas |
| AI Assets (OpenArt/Meshy/Tripo/Studio/ElevenLabs) | Substantial | Editor/localhost | Spend gates; some paid paths unverified | source + tests; paid **unverified** |
| Asset management / deps | Live | N/A | Derived graph; 13 dangling + 52 Engine→Project pinned | execution-verified `npm run assets:deps` |
| Project persistence | Live | N/A | Create/Open project; levels schema 1–3 | source + tests |
| Visual Scripting | Placeholder | — | Shell only | source: `PlaceholderWorkspace` |
| Dialogue | Placeholder | — | Shell only | source |
| UI Editor | Placeholder | — | Shell only | source |
| World Map | Placeholder | — | Shell only | source |
| Whiteboard (Canvas) | Live v1 | Editor-only | Planning → assets | source + tests |
| Video Editor | Live v1 | Export mp4 only | Sequences not loaded by player (by design) | source + docs |
| Skybox / Lensflare | Live v1 | Yes | | source |
| Local AI Authoring | Live | Editor | Ollama/LM Studio/OpenAI | source + tests |
| Academy / tutorials | Live | Editor | Content redesign pending approval | docs |
| Phase 2G map gen | Not started | — | Reserved | docs + roadmap |

---

## 5. Code quality and repository metrics

| Metric | Value | Class |
| --- | --- | --- |
| Production `src/` files (excl. tests) | 971 | execution-verified |
| Production `src/` lines | ~181k | execution-verified |
| Test files / lines | 399 / ~61k | execution-verified |
| `vite-plugins` files / lines | 40 / ~10.6k | execution-verified |
| Tests run | **3579 / 3579** pass (394 files reported by vitest), ~9.5 s | execution-verified |
| Lint | exit 0, **121** warnings, 0 errors | execution-verified |
| Build | success ~0.9 s; `main` 2.70 MB, `three` 1.52 MB, `rapier` 4.33 MB | execution-verified |
| `npm audit` | **0** vulnerabilities | execution-verified |
| `.git` pack | ~478 MB | execution-verified |
| `new THREE.WebGLRenderer` sites | 14 (main SceneView + previews/thumbnails + 1 dev harness) | source-verified |
| `shell: true` in `src/dev` + vite-plugins | **0** | source-verified |
| Weak assert patterns in tests | ~352 (`toBeTruthy`/`toBeDefined`/…) | execution-verified count |
| `readFileSync` mentions in tests | ~347 | execution-verified count (many source-wiring tests) |
| Asset graph | 464 nodes, 561 links, **13 dangling**, **52** Engine→Project | execution-verified |

---

## 6. Verification results (this pass)

| Check | Result | Class |
| --- | --- | --- |
| `npm test` | 3579 pass / 0 fail | execution-verified |
| `npm run lint` | 121 warnings / 0 errors | execution-verified |
| `npm run build` | pass; chunk-size notice only | execution-verified |
| `npm audit` | 0 vulns | execution-verified |
| `npm run assets:deps` | ran; dangling/Engine→Project as above | execution-verified |
| Editor UI | Cursor browser: editor open at `127.0.0.1:5173`, title `BloodBound / test-room.json — Grid Works`, AI Assets controls visible | execution-verified (browser automation; **not** a GPU timing bench) |
| Standalone player smoke | `player.html?level=test-room` → 1 canvas **2688×1899**, body hint “Click to capture the mouse…” | execution-verified |
| Play/Stop interactive soak | **Not run** | unverified |
| Multi-viewport FPS / GPU timers | **Not run** | unverified (prior numbers documentation-only) |
| Paid AI / real ffmpeg export | **Not run** | unverified |

---

## 7. Confirmed defects and findings

### Critical

**None found** in this pass that would block day-to-day authoring or indicate systemic corruption of the architecture.

### Important

1. **No CI browser/WebGL smoke** — ~~unit suite only~~ → **Partially remediated** (§17): CI `smoke:software` (non-GPU); hardware harness `browserSmokeAcceptance.js`; GPU visual confirm of asset-id lensflare in standalone player. Full Play/Stop GPU soak in CI still outstanding (no new browser framework).
2. **Runtime character animation / ragdoll absent** — `AnimationMixer` not present under `src/runtime` or `src/player` (**source-verified**). Play binds character identity + static mesh. Incomplete vs mission “finished game” bar; designer-gated (**Important** product/runtime gap, not a boundary violation). **Outstanding** (explicitly out of remediation scope).
3. **Monolith creep near 1500-line ratchet** — `meshySession.js`, `MeshyModelPreview.jsx`, `tripoMcpSession.js` (**source-verified** sizes). Reviewed 2026-12-15; **not** split (avoid arbitrary churn). **Outstanding** as size risk.
4. **Editor `main` chunk ~2.70 MB** and climbing (**execution-verified** build). Acceptable for localhost; packaging concern for any future thin client. **Outstanding** (packaging deferred).
5. **Pinned data debt** — ~~13 dangling / 52 Engine→Project~~ → **Remediated** (§17): **0 / 0** via same-id promote + fixture stubs; tests require empty.
6. **Meshy staging job JSON non-atomic writes** — ~~`vite-plugins/meshyApi.js` / `meshySession.js` used `fs.writeFile`~~ → **Remediated** (§16): `atomicWriteJson` / `src/dev/fsAtomicWrite.js`.
7. **Lensflare play path depends on baked elements** — ~~`createThreeLight` ignored `lensflareAssetId`~~ → **Remediated** (§16): resolves via `getLensflareDefinition`; baked elements still preferred.

### Minor

8. **Character/animation `schemaVersion` re-stamp on normalize** — ~~always stamped current~~ → **Remediated** (§17): refuse too-new; migrate hook; legacy missing version treated as v1 then stamped current only after migrate.
9. **Additional non-atomic local state writes** — ~~Drive tokens / Tripo sidecars~~ → **Remediated** (§16).
10. **Lint warnings** — was 121; **115** after legitimate `fpsOverlay` escape cleanup (§17). Remaining are intentional mutable-world patterns. **Partially remediated**.
11. **Heavy source-text / weak assertion tests** — useful regression nets; weaker behavioral confidence (**execution-verified** counts). **Outstanding** (hygiene).
12. **No general import-cycle detector** — ~~relative ESM walk only~~ → **Remediated** (§16): comment strip + `require()` + production DFS cycles; fixed one real cycle (`imageEditLaunch` ↔ `canvasActions`).

### Informational

13. Placeholder chrome “Phases 1–2A” — ~~stale~~ → **Remediated** (§17): reserved-workspace copy.
14. `LIVE_WORKSPACES` includes `'materials'` but Materials is not a top-bar `WORKSPACES` id — ~~orphan~~ → **Remediated** (§16): removed.
15. Repo weight ~478 MB pack without LFS — designer-accepted (**execution-verified** size). **Outstanding** (accepted).
16. Dist still copies nearly all assets — packaging deferred (**documentation-only** designer decision). **Outstanding**.

---

## 8. Potential risks and unverified behavior

| Risk | Why it matters | Status |
| --- | --- | --- |
| Multi-preview WebGL context exhaustion | 14 renderer construction sites | unverified soak |
| Paid AI / Tripo / OpenArt video / ffmpeg export | Cost + correctness | unverified |
| Player fall feel / damping | Prior audit open feel item | unverified |
| Quad-pane FPS on modest GPU | Mission open decision 5 | prior measures documentation-only; not re-run |
| Exposing Vite beyond loopback | Defeats `isLocalDevHost` model | by design; unverified if misconfigured |

---

## 9. Progress since previous audits

### Since engineering audit `af27e5d` / Dec 11 remediation

Closed (source + tests / prior remediation tables): Play `stop()` finally, frame error isolation, WebGL context guard, atomic binary writes for asset APIs, shell-free CLI spawn, safer entity ids, geometry boundary move, plugin splits, editor quad FPS re-measure (docs).

Still open by design: runtime animation/ragdoll; character schema re-stamp.

### Since full-system `b179960` (2026-12-08)

Added/advanced: rendering Phases 0–6, asset dependency graph, Whiteboard, Wizards, Local AI, Particles V2, Tripo Studio, AI Assets UX polish, test count 2903 → **3579**, `main` ~2.25 → **2.70** MB.

Unchanged mission blockers: four gameplay placeholders; static-mesh Play characters; Phase 2G reserved.

---

## 10. Prioritized engineering recommendations

Do **not** treat as permission to open World Map / Visual Scripting / Dialogue / UI Editor / Phase 2G.

1. **Add minimal CI browser smoke** — editor boot + `player.html?level=…` canvas assert (extends this pass). Highest verification ROI. (**Important**)
2. **Split Meshy/Tripo session & preview modules** before they hit 1500 lines. (**Important**)
3. **Atomic write** for Meshy job JSON sidecars (`meshyApi.js`). Small, clear defect. (**Minor→Important** consistency)
4. **Decide Characters-in-Play scope** before Visual Scripting — otherwise gameplay graphs have nothing solid to drive. (Product gate; engineering depends on it)
5. **Measure multi-preview WebGL** and document caps or share a thumbnail renderer. (**Important** risk reduction)
6. When shipping a player build: consume `assets:deps` closure instead of copying all assets. (Designer deferred; still correct)

No rewrite. No boundary redesign without a demonstrated break (none found).

---

## 11. Production readiness assessment

| Question | Answer |
| --- | --- |
| Ready as a **level / content / AI production** tool for a single machine? | **Yes**, with hygiene debt (dangling fixtures, Engine→Project, lint noise, unverified paid paths). |
| Ready to **ship a finished interactive game** from this tool alone (logic, dialogue, HUD, multi-location, animated characters)? | **No**. |
| Ready for **unattended public hosting** of the Vite/dev API? | **No** — localhost/dev trust model by design (`isLocalDevHost`, `127.0.0.1`). |
| Architecture ready to **extend** under designer approval? | **Yes** — boundaries and patterns are coherent. |

---

## 12. Security and data integrity (summary)

| Control | Status | Evidence |
| --- | --- | --- |
| Loopback + Origin / Sec-Fetch-Site CSRF guard | Present | `fsSafety.js:245-260` source-verified; tests in suite |
| Path containment | Present | `resolveContainedPath` |
| Safe entity ids | Present | `requireSafeEntityId` / `devApiIdSafety` |
| Atomic writes (levels/assets) | Present | `atomicWriteFile` |
| Atomic writes (Meshy job JSON / Drive tokens / Tripo sidecars) | Present | §16 remediation (`fsAtomicWrite` / `atomicWriteJson`) |
| Shell-free CLI | Present | `resolveSpawn.js`; no `shell: true` |
| Spend confirmation | Present | confirmSpend on Meshy/OpenArt/Tripo/ElevenLabs/OpenAI/LLM chat; HDRI/ffmpeg intentionally ungated |
| Level schema gate | Strong | `LevelDeserializer.js:126-192` |
| Character schema | Gate + migrate hook | §17 (`assertSupportedCharacterSchemaVersion`) |

Dev APIs are **not** a multi-tenant security boundary. Correct for a local tool; incorrect if exposed. Requests without `Origin` on loopback remain allowed by design (curl / local tools).

---

## 13. Performance (measured vs suspected)

**Measured (documentation-only this pass; prior machine runs):**

- Phase 5 shadow gate: `test-room` CPU render 4.0 → 2.2 ms; draws 2361 → 420 (`docs/perf/RENDER_OPTIMISATION_2026-12-13.md`).
- Lensflare character occlusion fix: 22.9 → 5.6 ms CPU (status docs).
- Editor four-pane clean load ~60 FPS claimed 2026-12-11 (status docs).

**Suspected / unverified this pass:**

- Multi-preview context pressure.
- Modest-GPU 60 FPS mission target.
- Low/Medium quality preset numbers still estimates (status docs).

**Bundle (execution-verified):** `rapier` 4.33 MB dominates player download; editor `main` 2.70 MB.

---

## 14. Source inspection coverage and blind spots

**Inspected / exercised:** git baseline; architecture boundary tests (via suite + dedicated 14/14 re-check); GameRuntime stop; webgl guard; fsSafety; resolveSpawn; LIVE_WORKSPACES / placeholders; AnimationMixer absence; particle/planar runtime presence; lensflare bake-vs-asset-id path; largest-file inventory; assets:deps; full unit/lint/build/audit; limited editor + player browser smoke.

**Blind spots:** Full interactive Play/Stop; mansion acceptance walkthrough; every vite-plugin HTTP path; paid generation; ffmpeg export; GPU timer re-baseline; whole-graph import-cycle DFS; exhaustive dead-code pass; listener leak recount; levels that store `lensflareAssetId` without baked elements (behavior not exercised).

**Follow-up passes folded in (same commit, read-only):** [Architecture boundary evidence](dd00c3eb-666a-435f-83df-12f3d695fbb8), [Security and integrity evidence](02eafb29-e67b-4fd6-b688-241b0402f7dd), [Systems inventory from source](ddd9b6bd-82fd-477e-9bfe-40fe0d3c656c).

---

## 15. Conclusion

Grid Works’ **engineering foundation is trustworthy**: clear layers, strong automated gates, hardened Play and local APIs, and a real player that loads levels. Its **product spine for finishing games is incomplete**, and its **automated verification still under-samples the browser/GPU**. Neither of those facts requires an architectural rewrite; both require deliberate next work under designer authority.

*— End of read-only audit. Remediation follow-up recorded in §16.*

---

## 16. Remediation (2026-12-15, post-audit)

Scoped fix pass against Important/Minor findings 6, 7, 9, 12, 14 (and Meshy sidecar consistency with #6). No new product features; no roadmap phase opens.

| Finding | Status | Evidence |
| --- | --- | --- |
| #7 Lensflare `lensflareAssetId` | **Resolved** | `createThreeLight.js` `resolveLensflareElements`; `lightEnvironmentVisuals` + editor `assetResolver.getLensflareDefinition`; player `createStaticAssetResolver.getLensflareDefinition`. Baked elements preferred. Tests: `batch3Lighting`, `standalonePlayer`, `assetBrowserProviderWiring`. |
| #6 / #9 Non-atomic Drive / Tripo / Meshy JSON | **Resolved** | `src/dev/fsAtomicWrite.js`; Drive tokens + libraries; Tripo / Tripo MCP / Meshy job + `latest.json`; `meshyApi.js` uses `atomicWriteJson`. Tests: `fsAtomicWrite`. |
| #12 Import patterns + cycles | **Resolved** | Comment-aware relative/`require` extraction; `findRelativeImportCycles` on production `src/`; broke cycle via `canvasMenuLabels.js`. Tests: `architectureBoundaries`. |
| #14 `LIVE_WORKSPACES` `'materials'` | **Resolved** | Removed from `WorkspaceNav.jsx`; asserted in `materialEditorWindow`. |
| #1–5, #8, #10–11, #13, #15–16 | See §17 | Second remediation pass addressed several; animation/ragdoll + packaging remain out of scope. |

**Verification (remediation pass):** `npm test` **3587/3587**; `npm run lint` exit 0 / **121** warnings; `npm run build` success (~0.9 s). Architecture cycle test green after label extract. **Not claimed:** interactive editor Play/Stop soak or GPU visual confirm of asset-id-only lensflares in the browser.

---

## 17. Remaining remediation (2026-12-15)

| Finding | Status | Evidence |
| --- | --- | --- |
| #5 Engine→Project / dangling | **Resolved** | `scripts/promoteEngineProjectDeps.mjs` same-id promote (25) + 10 Engine Test Fixture stubs; `assets:deps` **0 / 0**; `assetDependencies` tests require empty. |
| #8 Character/animation schema | **Resolved** | `assertSupportedCharacterSchemaVersion` / animation twin; migrate hook; API rejects invalid. Tests: `characterSchema`. |
| #1 Browser smoke | **Partial** | CI `smoke:software`; `browserSmokeAcceptance.js`; **GPU visual:** standalone `acceptance-lensflare-asset-id` shows Lensflare (scene probe + screenshot). Editor Play/Stop soak not automated in CI. |
| #13 Placeholder copy | **Resolved** | `PlaceholderWorkspace.jsx` + manual §1.1. |
| #10 Lint | **Partial** | **115** warnings (was 121); only clear `fpsOverlay` escapes fixed. |
| #3 Near-cap modules | **Outstanding** | Reviewed; no arbitrary split. |
| #2 Animation/ragdoll | **Outstanding** | Designer-gated; out of scope. |
| #4 / #15 / #16 Packaging | **Outstanding** | Designer deferred. |

**Prior §16 fixes re-checked:** lensflare resolve, atomic sidecars, cycle detector, LIVE_WORKSPACES — still green in suite.

**Verification:** `npm test` **3594/3594**; lint **115**; build pass; `smoke:software` pass; `assets:deps` 0/0; architecture cycles green; standalone player GPU lensflare visual **performed**.
