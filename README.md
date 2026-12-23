# BloodBound3D

A full-suite, AI-assisted game creation tool: a system for making a whole game in a single browser-based tool, in different styles (first-person, third-person, isometric; side-scrolling and 2D are later goals). The project is the tool, not a game: BloodBound is the first game made with it and the proof that it works. It combines a **level editor** with asset, art, audio and video tooling and AI generation, and a shared **runtime** for Play-in-Editor and a standalone player. Levels are engine-neutral JSON; Three.js renders them and Rapier simulates Play mode. Scope and priorities are in [`docs/MISSION.md`](docs/MISSION.md).

Project state, verified findings and known debt are tracked in [`docs/TECHNICAL_STATUS.md`](docs/TECHNICAL_STATUS.md).

## Stack

- Vite + React 19 (editor UI), dockview for the dockable panel layout
- Three.js (rendering adapter)
- Rapier 3D (`@dimforge/rapier3d-compat`, Play mode physics)
- JSON level serialization (engine-neutral, `schemaVersion` 2; **3** when a level contains a ConvexBrush)
- vitest (tests), oxlint (lint)

## Scripts

```bash
npm install
npm run dev      # editor at http://localhost:5173 (also: run-server.bat on Windows)
npm test         # vitest run
npm run lint     # oxlint
npm run build    # production build (the level/asset file APIs are dev-only)
```

## Units

| Concept | Value |
| --- | --- |
| Editor units per meter | 100 |
| Default construction grid | 25 editor units (1, 5, 10, 25, 50, 100 selectable) |
| Standard wall module | 300 × 300 × 20 |
| Floor / ceiling thickness | 20 |

Authored JSON and the inspector use **editor units**. Three.js and Rapier convert to **meters** at the engine boundary (`src/core/units.js`).

## What the editor does today

- **Actors and components.** An `Actor` has a local `Transform`, an optional `parentId` and an optional prefab link. Components: `Brush`, `ConvexBrush`, `Ramp`, `Stair`, `Column`, `Arch`, `CurvedWall`, `Light`, `StaticMesh`, `PlayerSpawn`, `Cell`.
- **Level construction.** Additive and subtractive brushes, wall openings (doors, windows, arches), wall joins/miters, ramps, straight and curved stairs, columns, arches, curved walls, multi-level building and ceilings.
- **Snapping.** Structural geometry (brushes, floors, walls, …) snaps its **edges and faces** to the grid. Props, lights and meshes snap by **pivot**.
- **Hierarchy.** Cells and parenting; the outliner, reparenting and per-actor visible/locked flags.
- **Prefabs and assets.** Content Browser with materials, textures, meshes and prefabs (dev file API writes under `public/assets`); prefab instances with overrides and source updates.
- **Materials and surfaces (Phase 2E).** Local UV density at 100 eu; Surface / Align tools; UV Edit mode (`U`: on-face widget or face drag / arrow-key scroll, rotate and scale of a face's or object's texture, grid-aware; see `docs/ACCEPTANCE_UV_EDIT_MODE.md`); per-surface materials and UV; Material Editor window with Save/Cancel drafts; persistence through save/load, prefabs, undo and Play/Stop. Production acceptance level: `acceptance-gothic-mansion.json` (see `docs/ACCEPTANCE_GOTHIC_MANSION.md`).
- **Editable convex brushes (Phase 2F complete).** Explicit Convert to Convex Brush; Face / Edge / Vertex select/move; extrude and plane clip/split; Rapier convex-hull collision; materials/UVs preserved. Multi-viewport / orthographic / marquee (**2F.6**): shared scissor panes, default quad Perspective/Top/Front/Right — see `docs/ACCEPTANCE_MULTI_VIEWPORT.md`. Spec: `docs/PHASE_2F_SPEC.md`.
- **Editing.** Every edit is a command on a 100-step undo/redo stack. Selection, move/rotate/scale gizmos, duplicate, delete.
- **Play / Stop.** Play snapshots the authored level and runs Rapier with the world's play controller (first-person, third-person or isometric). Stop restores the snapshot. See *Editing safety* below.
- **Workspace.** Dockable panels with named layouts, UI scale, the Midnight palette, Edit → Settings (camera, viewport colors, play look), hover help, keyboard-shortcut reference, 32 in-app tutorial lessons (Academy), and a session recorder.
- **Workspace tabs** (top bar order): the Grid Works mark, then *Level Editor*, a separator, the **Tools** cluster (*Materials*, *Textures*, *Image Works*, *Visual FX*, *Sky Works*, *Light Works*), then *Avatars*, *Motion Shop*, *Movie Works*, *Project Art*, *AI Assets*, *Whiteboard*, then the placeholder tabs *Visual Scripting*, *Dialogue*, *UI Editor*. Level Editor, Project Art, AI Assets, and Whiteboard are fullscreen shells. Avatars, Motion Shop, and Movie Works open as floating windows over the current shell and can dock into it. Level Editor, Avatars, Motion Shop (v0), Movie Works (v1), Project Art, AI Assets (OpenArt, Meshy, ElevenLabs), Whiteboard, and the Tools windows are live. **Visual Scripting, Dialogue and UI Editor are placeholders.** A world map will be created in the UI Editor. Per-workspace state is in [`docs/TECHNICAL_STATUS.md`](docs/TECHNICAL_STATUS.md).
- **Standalone player.** `player.html?level=<name>` runs a finished level with the shared runtime and no editor (`src/player/`).

### Editing safety

- **Unsaved changes.** The editor compares the world with its last loaded/saved state. A `•` after the file name in the menu bar marks unsaved edits. Undoing back to the saved state clears it; Play/Stop does not change it. Loading another level or reloading asks for confirmation when there are unsaved edits, and closing the tab triggers the browser's leave-page prompt. A failed save never clears the marker.
- **Dialogs** (alerts, confirms, prompts) never reload or replace the level.
- **Deleting an actor deletes all of its descendants.** Undo restores them with their IDs, transforms, hierarchy links, prefab metadata and original order.
- **Play/Stop** keeps the authored world, the editor camera pose and the undo/redo history. Only one Play session can run at a time; Rapier worlds are freed on Stop.
- **Level files** declare a `schemaVersion`. Versions 1–3 load; anything newer (or malformed) is rejected with an explicit message. Saves write version 2 unless the level contains a ConvexBrush (then 3).
- Failed texture/mesh loads are not cached, so a later request retries.
- Rendering pauses while the browser tab is hidden and resumes when it is visible.

## Using it

1. `npm run dev` and open the editor. `test-room.json` loads on startup.
2. Select with **LMB**; **W / E / R** switch move / rotate / scale; **F** focuses; **Del** deletes; **Ctrl+D** duplicates; **Ctrl+Z / Ctrl+Y** undo/redo; **RMB** orbits, **WASD / Q / E** free-flies, **MMB** pans.
3. **Save** (Ctrl+S) writes `public/assets/Levels/<name>.json` through the Vite `/api/levels` middleware, not `localStorage`. File → Open lists the other levels.
4. **Play** runs Rapier with WASD and mouse look (click the viewport to capture the pointer; Esc releases). **Stop** restores the authored level.

## Layout

```
src/core/           Actor, Component, World, Transform, hierarchy, math, units
src/components/     Component types + registry
src/serialization/  Level serialize / deserialize (schema gate)
src/runtime/        GameRuntime, SceneView, PhysicsWorld, PlayerController, geometry generators
src/editor/         EditorContext, command history, factories, dirty tracking, Viewport, layout/ (dock panels)
src/prefabs/        Prefab definitions and operations
src/assets/         Asset registry / catalog
src/materials/      Material definitions
src/tutorials/      Lesson definitions and runner
src/ui/             Dialogs, themes, hover help, shared controls
src/io/             Dev level/asset file API clients
src/player/         Standalone player (player.html, play-window.html): no editor or React
src/dev/            Dev-server side only: CLI runners, sessions, acceptance harnesses (Node; browser code must not import it)
src/providers/      Plain provider data shared by the dev server and the editor UI (option lists, validation, argv builders; no Node, React or Three.js)
src/geometry/       Engine-neutral geometry layouts and solids (no Three.js)
src/rules/          Pure rule/maths modules (UV edit, skybox actor rule, ...)
src/skybox/ src/lensflare/ src/animation/ src/characters/   Domain data and helpers for those workspaces
src/tests/          vitest suites
vite-plugins/       Dev-only level and asset file middleware
public/assets/Levels/      Authored levels (tutorials/ holds lesson starters)
public/assets/      Registry, materials, textures, meshes, prefabs
scripts/            Asset/level generator scripts
```

## Boundaries worth knowing

- `World`/`Actor`/`Component` and the serializer have no Three.js or React dependency.
- `SceneView` is the Three.js adapter. It no longer imports editor modules; `src/tests/architectureBoundaries.test.js` enforces that core and runtime stay editor-free and that `src/player` stays free of editor, UI, tutorial and React code.
- The file APIs in `vite-plugins/` exist only in `npm run dev`. Do not expose the dev server to untrusted networks.
