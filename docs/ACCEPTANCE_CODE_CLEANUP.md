# Phase 2F.7D — Code Cleanup and Maintainability

## Baseline

- Merged `phase-2f7c-incremental-sync` → `main` (`0bf3b38`).
- Confirmed **581 / 581** tests before cleanup.

## Removed

| Item | Reason |
| --- | --- |
| `src/editor/Toolbar.jsx` | Dead legacy UI (superseded by `layout/LevelToolBar.jsx` / AppMenuBar) |
| `src/editor/Hierarchy.jsx` | Dead legacy UI (superseded by `SceneOutliner.jsx`) |
| `src/editor/Inspector.jsx` | Dead legacy UI (superseded by `DetailsPanel.jsx`) |
| `src/editor/layout/ResizeHandle.jsx` | Orphan (zero importers; Dockview owns panel resizing) |
| `src/editor/worldSolidFit.js` | Moved to runtime (see below) |
| Unused `writePng` in `scripts/generateHallTextures.mjs` | Superseded by `writePngBuffer` |
| Unused imports / locals across tests, tutorials, Viewport, LayoutContext, archGeometry, wallEndpoints, etc. | Lint-correct cleanup; no behavior change |

## Extracted / relocated responsibilities

| Change | Why |
| --- | --- |
| `src/runtime/worldSolidFit.js` | World Solid auto-fit is used by `SceneView` and `GameRuntime`; lived under `editor/` and forced runtime→editor imports. Canonical `WORLD_SOLID_SHELL` now lives here; `newMapFactory` re-exports it for editor callers. |

Public factory surface preserved: `WORLD_SOLID_SHELL` still importable from `editor/newMapFactory.js`.

## Lint

| Metric | Before (approx.) | After |
| --- | ---: | ---: |
| `no-unused-*` warnings | 25 | **0** |
| Total oxlint warnings | 112 | **87** |

Remaining warnings are mostly React hooks/`refs-during-render` / `only-export-components` in large UI modules. Those need intentional API/structure work (not silent suppression) and are deferred to avoid behavioral risk in this pass.

## Verification

| Check | Result |
| --- | --- |
| `npm test` | **581 / 581** |
| Lint | exit 0 |
| Production build | Pass |
| Browser: Gothic Mansion | Load OK; incremental transform OK |
| Browser: `acceptance-subtractive.json` | Load OK; World Solid present; runtime `worldSolidFit` OK |
| Browser: `acceptance-convex-brushes.json` | Load OK; 6 ConvexBrush; incremental OK |

## Intentionally not done (remaining debt)

- Splitting `EditorContext.jsx` / `SceneView.js` / `DetailsPanel.jsx` / `Viewport.jsx` by line count alone.
- Moving brush/ramp/stair factory imports out of `SceneView` (placement preview still editor-coupled — M8).
- Fixing all React hooks exhaustive-deps / refs-during-render warnings (risk of render loops without dedicated pass).
- Consolidating duplicated test `FakeSceneView` / `makeCanvas` helpers (low leverage).
- Phase **2F.7E** not started.

## Dead code removal (2026-12-22)

- [ ] File, Open Level and Save Level As still open the editor's file browser and load or save the chosen level.
- [ ] Every workspace looks as before: no unstyled or collapsed controls.

Automated: full test suite, build, software smoke. The stylesheets were compared rule by rule: only selectors needing a
class that no code produces were removed. In a browser, each workspace was opened and none of the removed class names
were on screen. Dialogs and menus that need a click to open were not visited.

## Quality limits (2026-12-22)

- [ ] `npm run lint` fails when there are more than 111 warnings.
- [ ] A new test that reads a source file and asserts on its text fails `testQualityBudget` once the budget is used up.
- [ ] The CI run for the pushed commit passes every step, including the WebGL smoke test.
- [ ] Open and close Avatars and Motion Shop a few times: previews look as before, and their View and Show menus
  open on top of the other preview controls.
