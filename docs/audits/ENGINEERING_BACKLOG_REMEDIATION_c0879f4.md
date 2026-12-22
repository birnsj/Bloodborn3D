# Engineering backlog remediation (`c0879f4`)

**Date:** 2026-12-18. **Branch:** `main`. **Tip:** `c0879f4`.

Closes the remaining Technical Director engineering backlog for Grid Works / BloodBound3D in seven independently reversible commits. This note classifies every backlog item and records what was measured. Living status: `docs/TECHNICAL_STATUS.md`. Acceptance notes are linked per phase.

## Commits

| Phase | SHA | Summary |
|---|---|---|
| 1 Test quality | `53a2a83` | Source-text blocks 248 → 231; behavioural replacements |
| 2 WebGL smoke | `e1e73f3` | `smoke:webgl`; fixed production shared-chunk crash |
| 3 Lint | `016c357` | 115 → 113; ledger of remaining warnings |
| 4 Bundle / startup | `58569f4` | Lazy workspaces + editor Rapier; −57% initial JS |
| 5 Repo hygiene | `3e42b9b` | Inventory tool; ignore `test-results/` / `dist-*/` |
| 6 Game packaging | `4e19873` | `package:game` / `package:verify`; 328.7 → 75.0 MB |
| 7 Player animation | `c0879f4` | Locomotion clips on the player Character mesh |

## Classification of original backlog items

| Item | Status | Evidence |
|---|---|---|
| Replace source-text tests with behavioural tests | **PARTIAL** | 248 → 231 blocks (`npm run test:quality`). Remaining blocks are mostly large-UI wiring; listed by `--list`. |
| Automated WebGL verification (three levels clear) | **RESOLVED** | `smoke:software` / `smoke:webgl` / `browserSmokeAcceptance.js`. Final `smoke:webgl` 10/10, `hardwareGpuVerified=false`. |
| Never represent software WebGL as hardware | **RESOLVED** | Report field + docs. |
| Never silently skip failed WebGL init | **RESOLVED** | Smoke fails hard; Play/Stop path in acceptance script fixed. |
| Lint → zero legitimate warnings | **PARTIAL** | 115 → 113. Remaining documented in `docs/LINT_WARNING_LEDGER.md` (classes A/B/E need EditorContext architecture approval). No global disables, no raised thresholds. |
| Editor bundle / startup (measure, lazy-load, compare) | **RESOLVED** | Initial JS 9.53 → 4.67 MB gzip 3.13 → 1.35 (−57%); cold start 2186 → 1322 ms (−40%). Player Rapier kept static. |
| Preserve Dockview / workspaces / player isolation | **RESOLVED** | Lazy host + error boundary; player still static Rapier; architecture tests pass. |
| Repo hygiene (inventory, no history rewrite / LFS / force push) | **RESOLVED** | `repo:inventory`; 6.6 MB disposable ignored cleanup; 0 git-pack savings (by design). |
| Do not delete legitimate unused assets for size | **RESOLVED** | Left for packaging exclusion instead. |
| Dependency-based game packaging | **RESOLVED** | `package:game` + `package:verify`; dry-run, reasons, missing-as-error, filtered registry, 77.2% smaller than `dist/`. |
| Runtime player Character animation | **PARTIAL** | Runtime + deps + packaging hooks done. No Characters UI for locomotion slots; no player ragdoll (NPC ragdoll unchanged). |
| Final automated gates | **RESOLVED** | test 3754, lint 113, build, `assets:deps`, `smoke:software`, `smoke:webgl` 10/10, packaging verify, player-anim verify. |

## Final gate results (2026-12-18)

| Gate | Result |
|---|---|
| `npm test` | 3754 pass / 417 files |
| `npm run lint` | 113 warnings, 0 errors |
| `npm run build` | ok (~1.2–1.5 s) |
| `npm run assets:deps` | 475 nodes, 0 dangling, 0 Engine→Project |
| `npm run smoke:software` | ok (HTML/chunk only) |
| `npm run smoke:webgl` | 10/10, software WebGL, `hardwareGpuVerified=false` |
| `npm run package:verify` | PASS (test-room + ragdoll-test-room vs full build) |
| `npm run verify:player-anim` | PASS (dev + packaged; files restored after) |

## Cursor Auto verification checklist (manual / hardware)

These were **not** claimed from the automated runs:

- [ ] Physical GPU pass of `public/dev/browserSmokeAcceptance.js` against `npm run dev`
- [ ] First click on each deferred workspace tab on a slow connection (loading / failure UI)
- [ ] Author a Character with real idle/walk/run clips in `settings.locomotion`, bind it on Player Start, Play in third person in the editor and judge feel
- [ ] Hardware look at packaged `dist-game/` (audio, frame rate, large meshes)
- [ ] Confirm no regression on Skybox / ViewHelper / preview Reset after the earlier TD cleanup (spot check)

## Leftover technical debt (not in this backlog, or blocked)

- Lint classes A/B/E (`EditorContext` mutable world + refs) — needs designer-approved architecture change.
- Remaining ~231 source-text test blocks on large React surfaces.
- Characters workspace UI for locomotion slots.
- Player ragdoll (only `suspend()` exists).
- WebGL context-loss recovery (audit R-1 / F-RND-07) — still open; not part of this seven-phase backlog.
- Unused-asset cleanup UI; Engine Content that still had known Project links was already at 0 at final gate.
