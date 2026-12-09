# BloodBound3D: Full system audit

| Field | Value |
| --- | --- |
| Audited commit | `b179960` (`main` = `origin/main`), working tree clean for tracked files at audit start |
| Audit date | 2026-12-08 |
| Scope | Whole product as a **game-creation tool** (`docs/MISSION.md` / `AGENTS.md`): workspaces, shared data model, runtime, AI pipelines, standalone player. BloodBound game content is not scored. |
| Method | Fresh `npm test` / `npm run lint` / `npm run build` / `npm audit`; workspace and architecture surveys against prior engineering audits (`af27e5d` pass2, `fa2957b`); targeted file reads for open findings. No paid AI calls; no WebGL / browser smoke in this pass. |
| Companion UI | Canvas: workspace `canvases/full-system-audit.canvas.tsx` |
| Code changes | None (audit-only). Docs: this file; `TECHNICAL_STATUS.md` / `TEST_MAP.md` verification pointers. |

Verification tags:

- **[V]** verified defect (seen in code)
- **[P]** potential / partial (improved or needs measurement)
- **[D]** intentional or documented design decision
- **[I]** incomplete feature (designed as not yet built)

---

## 1. Overall assessment

**Could someone make a complete game start to finish without leaving the tool? Not yet.**

The authoring and production floor is strong: Level Editor foundation (C1–C6, Phase 2F), materials/surfaces, AI → Content Browser pipelines with spend gates, Project Art, Lensflare/Skybox, Video Editor (authoring), Create/Open Project, and a shared `GameRuntime` that powers both editor Play and `player.html`.

The game-finishing spine is incomplete: World Map, Visual Scripting, Dialogue and UI Editor are placeholders; Characters/Animation reach Play as **identity + static mesh**, not clip playback or ragdoll; Phase 2G map generation is reserved and unstarted.

Engineering health is good for this stage: **2903 / 2903** tests, **120** lint warnings (0 errors), build green, **0** `npm audit` vulnerabilities, **0** import cycles across ~788 `src/` modules, layer boundaries test-enforced (including `src/dev` vs `src/providers` and standalone player closure). Remaining defects are local; none justify a rewrite.

Placeholders and reserved work are reported as status only — not scored.

---

## 2. Verification (this audit)

| Check | Result |
| --- | --- |
| Branch / HEAD | `main` @ `b179960` — *Add Reflective materials, Reflection Probes, and SSR floor reflections.* |
| `npm test` | **2903 / 2903** pass (309 files), ~20.5 s |
| `npm run lint` | exit 0 · **120** first-party warning lines · 0 errors |
| `npm run build` | pass (~1.25 s); largest: `rapier` 4.33 MB (gzip 1.67), `main` 2.25 MB (gzip 0.61), `three` 1.53 MB (gzip 0.46) |
| `npm audit` | **0** vulnerabilities (136 dependencies) |
| Browser / WebGL | **Not re-run** this pass |
| Paid AI / real ffmpeg | **Not run** |

### Source inventory (approx.)

| Area | Files | Lines (`src/`, excl. tests) |
| --- | --- | --- |
| editor | 421 | ~76.8k |
| runtime | 93 | ~20.3k |
| dev | 34 | ~11.6k |
| ui | 54 | ~7.8k |
| tutorials | 49 | ~6.0k |
| providers | 12 | ~2.1k |
| player | 9 | ~0.6k |
| Other core/assets/geometry/… | — | ~16k |
| **`.git` pack** | — | ~422 MB |

Largest first-party files (newline counts; `fileSizeBudget` only allows `helpContent.js` over 1500): `helpContent.js` (budget 1640), `meshySession.js`, `assetFileApi.js` (vite-plugins), `previewRagdoll.js`, `PostProcessingController.js`.

---

## 3. Mission scorecard

### 3.1 Workspace readiness

Live set from `LIVE_WORKSPACES` in `src/editor/layout/WorkspaceNav.jsx` (Materials is a docked editor window, not a top-bar workspace).

| Workspace / capability | State | Player / Play | Mission note |
| --- | --- | --- | --- |
| Level Editor | Foundation done (C1–C6, 2F); manual acceptance + perf remain | Yes | Strongest pillar |
| Materials / Textures | Substantial (docked editors); Reflective + Reflection Probe + SSR (2026-12-07) | Authored data plays | Some restore / browser gaps remain |
| Project Art | Live | Editor-only authoring → disk assets | Bridge into AI / Face Texture |
| AI Assets | Substantial (OpenArt, Meshy, Tripo, ElevenLabs, local image/video tools) | Editor / localhost only | Spend gates present; some paid paths unverified |
| Lensflare | Live v1 | Yes (on lights) | Designer-approved |
| Skybox | Live v1 | Yes | Designer-directed |
| Video Editor | Live v1 | **No** — export mp4 only; player ignores sequences | Correct for authoring tool |
| Characters | Partial | Play binds character `play`/`pawn` + **static** mesh (3P/ISO) | Mesh/anim/ragdoll preview still editor-heavy |
| Animation | v0 | No runtime clip playback | No state machines |
| World Map | Placeholder | — | Blocks multi-location game |
| Visual Scripting | Placeholder | — | Blocks gameplay logic |
| Dialogue | Placeholder | — | Blocks conversation games |
| UI Editor | Placeholder | — | Blocks HUD/menus |
| Phase 2G map gen | Not started | — | `generatorIntegration.js` only; needs approval |

### 3.2 Mission axes (state, not scores)

| Axis | State |
| --- | --- |
| Level Editor foundation | C1–C6 + 2F complete; residual manual acceptance + perf |
| Asset / AI production | Live pipelines + cost gates; some unpaid/paid paths unverified |
| Play + standalone player | Shared `GameRuntime`; character anim / ragdoll not in runtime |
| Gameplay authoring suite | World Map, Visual Scripting, Dialogue, UI Editor are placeholders |
| Architecture / neutrality | Boundaries enforced; known Three exceptions contained |
| Reliability / tests | 2903 tests; no real WebGL smoke |

### 3.3 Style reuse (FP / TP / isometric)

Controllers and `PlayerPawn` already support all three. Side-scroll / 2D correctly deferred. The incomplete Characters/Animation play path is the main style-reuse hole, not the controller model.

---

## 4. Prior engineering findings — status at `b179960`

Re-check of `AUDIT_ENGINEERING_ARCHITECTURE_af27e5d_pass2.md` (and related fa2957b remediations).

| ID | Was | Now | Notes |
| --- | --- | --- | --- |
| H-1 Characters/anim/ragdoll | [I] | **[P]** | Runtime/player: character doc + static mesh. No `AnimationMixer` / ragdoll in `src/runtime` or `src/player`. |
| M-1 Char/anim write ids | [V] | **[V]** | Create still trusts `body.id`; read rejects `..` `/` `\`. Localhost-only. |
| M-2 Skybox create id | [V] | **[V]** | `createSkyboxAsset` still takes client `id`; controllers intentionally strip it. |
| M-3 Meshy `shell: true` | [P] | **Fixed** | `resolveSpawn.js` always `shell: false`; `.cmd` → Node entry. |
| M-4 Play lifecycle | [V] | **[P]** | Pending-edit gate fixed (`isPlayActive` / `playStarting`). `stop()` still lacks `try/finally`; Play `_update` branch still unguarded. |
| M-5 Sidecar schemaVersion | [V] | **[V]** | Levels gated; character/animation normalize re-stamps version. |
| M-6 Fall damping | [V] | **[V]** | `setLinearDamping(4)` in `playerPhysics.js` — confirm feel in browser. |
| M-7 Per-slot clones | [D] | **[D]** | Needs design call (selection highlight). |
| M-8 WebGL context loss | [V] | **[V]** | 0 handlers; ~12 `WebGLRenderer` sites under `src/`. |
| M-11 Test blind spots | [V] | **[V]** | Better wiring nets since pass2; still no real WebGL / player loop smoke. |
| L-5 Binary writes | [V] | **[V]** | JSON atomic; GLB/PNG still `fs.writeFile`. |

---

## 5. Findings (this pass)

Undone / reserved work is listed as status, not as a defect score.

### Not started / incomplete — [I] / [P]

1. **World Map, Visual Scripting, Dialogue, UI Editor** — placeholders (`PlaceholderWorkspace` / excluded from `LIVE_WORKSPACES`). Needed for a conventional complete game; not started until approved.
2. **Runtime animation / ragdoll** — still missing from Play and the player (H-1 remainder).
3. **Characters-in-Play** — binding and static mesh exist; animated gameplay character does not.
4. **Phase 2G** — not started (reserved; needs approval).

### Design / deferred — [D]

5. Material sharing / draw-call structure still blocked on design (M-7).
6. Player ship model: full `public/` copy; manifest-driven player build deferred by designer.
7. Repo weight (~422 MB `.git`); LFS/history rewrite deferred by designer.
8. Academy Practice Homestead rewrite pending designer approval.

### Verified engineering leftovers — [V] / [P]

9. Dev-API id validation uneven (M-1, M-2).
10. Play `stop()` / frame-guard edges (M-4 remainder).
11. Sidecar `schemaVersion` policy (M-5).
12. No `webglcontextlost` handling; many preview contexts (M-8).
13. Non-atomic binary asset writes (L-5).
14. Quad-view FPS under 30 target (architectural; deferred).
15. Several paid AI / ffmpeg paths unit-tested with mocks but not verified live on this machine.
16. Lint debt: 120 warnings, mostly intentional mutable-world / refs patterns; overrides for `provider/**` and `useViewport*`.
17. Dirty tracking still serializes the whole world (debounced).

---

## 6. What is strong

- Engine-neutral core + schema-validated levels; atomic level writes; Play/Stop snapshot model with pending-edit gates.
- Architecture boundaries: core ↛ runtime/editor; runtime ↛ editor; player ↛ editor/ui/tutorials/React; browser ↛ `src/dev`; `src/providers` stays plain data — all test-enforced.
- AI spend culture: estimate → approve → generate across OpenArt, Meshy, Tripo, ElevenLabs, OpenAI; localhost Host/Origin/Sec-Fetch-Site guards on routers.
- Large-file discipline: recent splits (Viewport, EditorContext, PhysicsWorld, OpenArt, Project Art, AssetBrowser); `fileSizeBudget` ratchet.
- Shared Play controllers for first / third / isometric; standalone player is a real product surface, not a demo stub.

---

## 7. Recommended focus (not a queue — designer decides)

Do **not** start Phase 2G, World Map, Visual Scripting, Dialogue, or UI Editor without explicit approval.

1. Finish Level Editor manual acceptance + re-measure the 60 FPS single-view target (mission open decision 5; record machine/GPU).
2. Close remaining Materials / AI Assets gaps (stated priority after Level acceptance).
3. Decide Characters-in-Play / Animation state-machine scope before gameplay workspaces — Visual Scripting needs something solid to drive.
4. When pursuing “whole game,” the hard blockers are Visual Scripting, Dialogue, UI Editor, then World Map (order still **[CONFIRM]** in `MISSION.md`).
5. Opportunistic engineering: M-1/M-2 id hardening, `stop()` `try/finally`, sidecar schemaVersion gates, WebGL context-loss on main viewport.

---

## 8. Verification limitations

**Automated this pass:** tests, lint, build, audit, static finding re-checks, workspace/AI/player surveys.

**Not verified this pass:**

- Browser Play/Stop, Gothic mansion walkthrough, multi-preview WebGL context pressure
- Player fall feel (M-6)
- Paid OpenArt video / Tripo / paid upscale; real ffmpeg Video Editor export
- Quad vs single FPS on Jeff-5080 vs laptop (discrepancy in `MISSION.md` still unexplained)

---

## 9. Conclusion

BloodBound3D at `b179960` is a **credible, well-tested level and content production suite** with a real standalone player and strong AI safety habits. Measured as the mission’s whole-game tool, it is **not finished**: four gameplay-shell workspaces are empty, and play-time Characters/Animation stop at static mesh. Fix local engineering leftovers opportunistically; do not treat this audit as permission to open a new workspace phase.
