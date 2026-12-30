# BloodBound3D — Mission and Scope

**Status: DRAFT for designer review.** Derived from the designer's workspace list and the nine workspaces
already defined in `src/editor/layout/layoutPrefs.js`. Items marked **[CONFIRM]** are open decisions —
do not treat them as approved.

## Mission

BloodBound3D is a **full-suite, AI-assisted game creation tool**: a system for making a whole game inside a
single tool. The goal is that one person can take a game from concept to finished product in one place, with
AI helping at every stage: concept art, textures, 3D models and rigs, sound, video, and the writing and
planning around them.

**It makes games in different styles, not one genre.** First-person, third-person and isometric are the
styles in scope now (the Play controllers and the PlayerPawn model already support all three). **Side-scrolling
is treated like 2D: a later goal.** Nothing for either is started and both need designer approval first, but
data models, runtime and workspaces should not close the door on them. Prefer designs where the view style is
a setting of the game, not something baked into levels, characters or tools.

**The project is the tool, not a game.** BloodBound is the first game made with it, and it is the proof that
the tool works. It is not the goal. Do not judge the work by how much of BloodBound exists; judge it by how
complete, reliable and reusable the tool is for making any game of this kind.

**How to read goals, audits and status against this:**

- The deliverable is the system: workspaces, shared data model, runtime, AI pipelines, standalone player.
  Game content (levels, story, characters, art for BloodBound) is output made with the system and is not
  measured here.
- A missing or placeholder workspace (Visual Scripting, Dialogue, UI Editor) is a gap in the
  system, because a whole game needs it. It is not a gap in BloodBound.
- Work on AI-assisted production (generation, editing, asset pipelines) is core to the mission, not scope
  creep. Judge it on reliability, cost safety, and whether its output flows into the shared data model.
- "Is this ready for BloodBound?" is a secondary question. The primary one is "could someone make a complete
  game with this, start to finish, without leaving the tool?"
- Saved data and APIs must be generic enough for other games and other view styles (first-person,
  third-person, isometric, later side-scrolling and 2D), not shaped around BloodBound specifics or a first-person assumption.
- Judge a workspace by whether it serves every in-scope style. A feature that only works in first-person is
  incomplete for the tool even if BloodBound uses nothing else.

It is an integrated, browser-based game-production suite. One tool, one project, one shared data model:
levels, characters, animation, logic, dialogue, UI, art, audio and video are authored in dedicated workspaces
and play back in the same runtime (Three.js render, Rapier physics). Content is stored as engine-neutral JSON
so it can move to another engine later.

The tool must be able to finish a game without leaving it: authoring, AI generation, assembly, playtest, and
a standalone player that runs the result without the editor.

## Governing rule

A capability is built **because making a whole game with this tool needs it** (BloodBound is the first real
test), not because Three.js offers it. The Three.js
capability catalog (`THREEJS_CAPABILITY_INVENTORY.md`) is a reference, not a backlog.
New work starts from a workspace goal below and needs designer approval before implementation.

## Workspaces (the product)

| # | Workspace | Goal | Status |
|---|-----------|------|--------|
| 1 | Level Editor | Final manual acceptance and targeted performance fixes | Foundation done (C1–C6); manual acceptance + perf fixes remain |
| 2 | Procedural Map Generation (Phase 2G) | Rule-based level generation | Not started; `generatorIntegration.js` ready |
| 3 | World Map | Locations, connections and transitions | Not a workspace. Designer 2026-12-23: a world map will be created in the UI Editor. |
| 4 | Characters | Character definitions, models, skeletons and rigging | Body/rig library (mesh, height, ragdoll, Test/*). Top-bar label **Avatars**. Each Character keeps its file and owns a Prefab. Play and `player.html` bind `characterId`, then instantiate the Prefab. NPC clips and NPC ragdoll run in Play. Optional player locomotion clips play when Character JSON has `settings.locomotion`; there is no Avatars UI for those slots yet. A mesh can parent to a Prefab socket. **2026-12-21:** floating dockable window over Level Editor, Project Art, AI Assets, or Whiteboard. Prefabs 2026-12-21. |
| 5 | Animation | Animation library, preview, retargeting and state machines | v0: TTM + clip library + preview on target character; no state machines yet. Top-bar label **Motion Shop**. **2026-12-21:** floating dockable window over the current fullscreen shell. |
| 6 | Materials | PBR extraction and remaining material capabilities | Substantial; extraction/remaining items open |
| 7 | Visual Scripting | Gameplay logic, events, triggers and interactions | Placeholder |
| 8 | Dialogue | Conversation trees, conditions and branching | Placeholder |
| 9 | UI Editor | HUD, menus and interface authoring | Placeholder |
| 10 | Project Art | Bridge-style concept/reference library; float preview, region crop, Face Generate Texture handoff | Live; full workspace + tool dock (2026-12-14) |
| 10b | Canvas | Work board / mindmap: Project Art thumbs, sticky notes, connectors; save/load `Project Content/Canvases/` | Live v1 (2026-12-14); full workspace + tool dock — see `ACCEPTANCE_CANVAS.md` |
| 11 | AI Assets | OpenArt + Meshy Asset Generation (incl. Accept to Face); ElevenLabs sound generation; Wizards for Room / Location, Prop, Character (concept→3D→assemble, no chain spend); local image and video edit tools | Substantial; full workspace + tool dock (2026-12-14). **2026-12-15:** OpenArt Meshy-style Reference stage at top; Meshy/Tripo Results Import/Discard on toolbar only; Appearance → Show notice dialogs. ElevenLabs, the OpenAI sky/ask integrations and the ffmpeg / Real-ESRGAN tools are not in open decision 4 below **[CONFIRM]** |
| 12 | Lensflare | Named lensflare stacks (Lensflares/ assets); Texture Editor–style authoring; Apply / Details Load preset | Live (v1); floating tool editor (2026-12-17, same Materials/Skybox path); approved 2026-11-29 |
| 13 | Skybox | Skybox assets, sky scenes, Skybox actor per level | Live (v1); floating tool editor (Materials pattern, 2026-12-17); designer-directed 2026-12-01. Each Skybox owns `<id>-scene`. Sky Works edits that map in its own world. |
| 14 | Video Editor | Multi-track timeline; ffmpeg export to `Videos/` | Live (v1); top-bar label **Movie Works**. **2026-12-21:** floating dockable window over the current fullscreen shell. Designer-approved 2026-12-06. Authoring tool only: the player does not load sequences |
| 15 | Particle Editor | Named particle systems (`Particles/` assets); floating Level dock; Particle Emitter actor + Play | Live **V2** (2026-12-13); multi-emitter, curves, flipbook fields, offline random generate, 60 samples; designer-approved — see `ACCEPTANCE_PARTICLE_EDITOR.md` |

Rows 13 and 14 were added to this draft on 2026-12-07 to match `ROADMAP.md` and the top bar; the Materials row (6) is an editor window rather than a top-bar workspace. Row 15 (Particle Editor) was added 2026-12-11 as a floating asset editor. V2 expanded 2026-12-13. On 2026-12-14 full editors stayed top-bar workspaces; each hosted a **tool dock** so Image Editor / Materials / Textures / Particles could float or dock beside them without bouncing to Level. On 2026-12-17 Skybox left the top bar and became the same kind of floating tool editor. **2026-12-21:** Level Editor, Project Art, AI Assets, and Whiteboard are the fullscreen shells. Avatars, Motion Shop, and Movie Works open as floating dockable windows over the current shell and can dock into it. Placeholder tabs stay placeholders. Statuses refreshed 2026-12-21 (not a priority order).

The list order is the designer's listing, **not a confirmed priority order** **[CONFIRM sequence]**.

## Shared foundations every workspace must reuse

- Actor / Component model and the component registry
- Engine-neutral JSON with `schemaVersion` and strict validation on load
- Undoable commands (`HistoryStack`) for every authored edit
- Asset registry and Content Browser for all referenced assets
- Dirty tracking, save/load, Play/Stop snapshot-restore
- Editor units: 100 editor units = 1 meter

A new workspace must not create a parallel save format, asset store or undo system.

## Not building (until the designer says otherwise)

- Side-scrolling and 2D game support (sprites, tilemaps, 2D physics, 2D editors, a side-scroller controller)
  until the designer approves it. Both are stated future goals, not current scope.
- WebGPU / TSL, replacing Three.js, a custom engine
- A backend, accounts or cloud hosting (dev-only localhost APIs for files and AI providers are the exception)
- Gameplay content, story or game design decided by the implementer
- Features justified only by "Three.js can do this"

## Open decisions **[CONFIRM]**

1. ~~Product vs toolchain~~ **DECIDED (designer):** both. The tool is a system for making a whole game with AI
   assistance in one place; BloodBound is the first game made with it. BloodBound is built entirely inside this
   tool, and the tool may be released later. Implication: the runtime must be able to run a finished game from tool-authored
   data, without the editor.
2. Priority order of the workspaces above. **Partly decided (designer):** after Level Editor final acceptance and
   performance fixes, finish the already-started Materials and AI Assets first. Order of the remaining workspaces
   is not yet stated. **Designer answer "dcb", interpreted (unconfirmed) as:**
   (1) finish the already-started Materials and AI Assets, (2) content: Procedural Map Generation,
   (3) gameplay: Characters, Animation, Visual Scripting. Dialogue and UI Editor position not stated.
3. ~~Another engine as export target~~ **DECIDED (designer):** yes, design data for export to another engine, but
   the target engine is **not yet chosen**. Implication: keep all authored JSON engine-neutral and avoid
   Three.js-specific concepts in saved data; do not tailor schemas to any one engine (e.g. Unreal) until chosen.
4. ~~AI providers in scope~~ **DECIDED (designer):** keep all three: OpenArt, Meshy and the Google Drive library.
5. ~~Performance target~~ **DECIDED (designer):** 60 FPS in the single perspective view on the integrated test
   level; the four-pane view only needs to be usable. Proposed refinement **[CONFIRM]:** 60 FPS in the standalone
   player and editor Play, 30 FPS floor for the four-pane view, judged by frame time (budget 16.7 ms) on a modest
   machine, not on the fastest one. Frame rate is limited by the display's refresh rate (vsync), not by the app.
   Earlier docs (C6, DPR 1.5, 671×507, editor): 29.8 FPS single, 9.0 quad.
   Measured 2026-11-27 in the standalone player on the integrated level, 2439×1899 canvas: CPU render cost
   2.6 ms per frame (2,839 draw calls, 101,810 triangles). Shadows are about 70% of it (3 shadow lights, 174
   casters = 2,652 of the draw calls); shadows off = 0.8 ms. GPU time on that machine (strong GPU): 0.3–0.6 ms
   per frame, so it does not show weak-GPU behavior.
   Measured the same day in the real editor with the C6 harness (`runC6FoundationAcceptance`, 671×507, DPR 1.5):
   integrated level **59.9 FPS single (vsync-limited), 37.2 FPS four-pane**; Gothic 59.9 / 60.2. Four-pane is
   CPU-bound (~26.7 ms submit, 1,692 draw calls). These differ greatly from the earlier 29.8 / 9.0, which the designer
   says were measured on a different, fast machine. **The discrepancy is unexplained.** Possible causes to check:
   which GPU the browser used (integrated vs discrete), driver/power settings, other load, or editor state. Run the
   same harness on that machine and record the GPU renderer string with the result. Also re-measure on a modest
   machine before treating the target as met.

## Development machines (for interpreting measurements)

- **Desktop (hostname Jeff-5080):** RTX 5080-class GPU. Measured 2026-11-27: integrated level 59.9 FPS single,
  37.2 FPS four-pane in the editor.
- **Laptop:** RTX 5070 Ti (laptop GPU). Earlier docs recorded 29.8 / 9.0 FPS here. Laptops often run the browser
  on the integrated GPU or throttle under power limits, so check Windows Graphics settings (High performance for
  Cursor and the browser), AC power, and `chrome://gpu` before comparing.

Always record which machine produced a measurement.

## Related documents

- [`ROADMAP.md`](./ROADMAP.md) — phase history and approved decisions
- [`TECHNICAL_STATUS.md`](./TECHNICAL_STATUS.md) — verification and known debt
- [`PROJECT_CLEANUP_2026-11.md`](./PROJECT_CLEANUP_2026-11.md) — what the November 2026 clean-up changed and what is still open
- [`AUDIT_LEVEL_EDITOR_FOUNDATION.md`](./AUDIT_LEVEL_EDITOR_FOUNDATION.md) — foundation audit
- [`audits/AUDIT_FULL_SYSTEM_b179960.md`](./audits/AUDIT_FULL_SYSTEM_b179960.md) — full system audit (2026-12-08)
- [`audits/AUDIT_FULL_SYSTEM_7940e30.md`](./audits/AUDIT_FULL_SYSTEM_7940e30.md) — full system audit (2026-12-15)
