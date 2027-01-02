# BloodBound3D Roadmap

Approved product/technical roadmap. Implementation status is recorded here as phases complete; see also [`TECHNICAL_STATUS.md`](./TECHNICAL_STATUS.md) for audit findings and debt, and [`AUDIT_LEVEL_EDITOR_FOUNDATION.md`](./AUDIT_LEVEL_EDITOR_FOUNDATION.md) for the Level Editor foundation consolidation audit.

## Baseline

Stabilized repository at Phase 2D completion (`91bc115` and successors). Actor/component model, editor units (100 = 1 m), and level serialization (`schemaVersion` **1–3**; write 2 or 3) are frozen constraints. Production dependencies remain lean (`three@0.187`, React 19, Rapier, postprocessing, dockview, uuid). Subtractive World Solid product cap is **512** solids (historical evals at **64** are superseded — preserve those measurements as history).

## Workspaces (navigation order)

Recorded from `WORKSPACES` in `src/editor/layout/layoutPrefs.js`:

1. Level Editor  
2. Characters *(body/rig live; top-bar label **Avatars**; **2026-12-21:** opens as a floating dockable window over Level Editor, Project Art, AI Assets, or Whiteboard. Each Character keeps its Character file and owns a Prefab at `characters/prefabs/<prefabId>.json`. Avatars edits that Prefab. Selecting a Character shows the Prefab hierarchy with Add Static Mesh, Skeletal Mesh, and Socket. Play and `player.html` still bind `characterId`, then instantiate the Prefab. A mesh can parent to a Prefab socket. A Character Prefab socket can name a body bone; attached meshes follow that animated bone in Avatars, Motion Shop, Play, and `player.html`. **2026-12-31:** a compatible skeletal extra follows the body animation from the original rest pose. An incompatible extra stays in bind pose and the inspector warns. Zero authored offset overlays the seated body. Save/reopen of a socket-parented Character Prefab, Level save of a placed instance, and `player.html` playback of that saved level work. **2026-12-31:** Avatars Controller play and pawn stay on a draft until Save. Character Prefab and Controller keep independent histories and one action bar. The active document follows selection, property focus, or editing. Selecting a Prefab hierarchy element activates Prefab. Focusing Controller properties activates Controller. The Save label names the active document. Save, Cancel, Undo, Redo, and shortcuts target that document only. Preview uses the draft. Play and `player.html` use the saved Controller. Character Play, Height, and Ragdoll still save immediately. See `ACCEPTANCE_CHARACTER_MAP.md` and `ACCEPTANCE_AVATARS_CONTROLLER_DRAFT.md`)*  

3. Animation *(v0 live — top-bar label **Motion Shop**; **2026-12-31:** Target is Character or Weapon. A staged Weapon previews even with no clip assigned. The hierarchy selects parts, the existing gizmo poses them, and Record / Replace / Delete write keys at the playhead. New clips start from the Weapon rest pose. Save / Undo / Redo cover the clip draft. Prefab rest poses and Player attachment stay unchanged. Character clips keep the Target character preview. **2026-12-21:** floating dockable window over the current fullscreen shell. TTM + clip library + Meshy Auto-rig… for characters missing meshyRigTaskId (e.g. Tripo); preview IK inspector (feet/hands/look-at + horizontal strength sliders; not on bar); center-column editor under preview (Library/Inspector full height) transport + Trim / Recommend loop / Match ends / Speed / Reverse / Strip root; inspector top bar holds Duplicate / Save As / Rename; Blend + Speed are scrub fields; scrubber loop/In–Out marks + Loop seam Good/Fair/Poor; In–Out playback range; Show lists Rig / Weights / Grid / Grid snap / Orbit / Sky / Measuring; View chip sets Wireframe; World/Local on the Motion Shop window bar when Level toolbar is hidden; Level-like preview camera + ViewHelper (Show → Orbit restores classic LMB orbit); Mixamo→Tripo preview remap+scale; Show → Measuring on every 3D display; hover help + Encyclopedia; Characters = body/rig; see `ACCEPTANCE_ANIMATION_V0.md`)*  
4. Movie Works *(live v1 — designer-approved 2026-12-06 as Video Editor; top-bar label **Movie Works** 2026-12-19; **2026-12-21:** floating dockable window over the current fullscreen shell. Premiere-style timeline, `Timelines/` sequences, ffmpeg Export mp4 → `Videos/`; see `ACCEPTANCE_VIDEO_EDITOR.md`)*  
5. Project Art *(live — Phase 2H.1E; float preview, Face Generate Texture; **2026-12-24:** Level Editor Content Browser shows Project Art under the folder tree, default on)*  
6. AI Assets *(substantial implementation — Phase 2H.1C–1E; OpenArt Accept to Face + video/shot modes → `Videos/`; ElevenLabs Sound Generation; Tripo + Tripo Studio MCP (Mode parity: generate/process/rig) with quality Presets; shared import-folder dialog; **Wizards** 2026-12-14 — Room / Location, Prop, Character (concept→3D→assemble, no chain spend); **2026-12-24:** editor start checks stored provider logins (no Log in, no spend) and Help → AI Usage shows remaining credits or the official usage page; see `ACCEPTANCE_ENVIRONMENT_WIZARD.md`, `ACCEPTANCE_AI_USAGE.md`)*  
7. Canvas / Whiteboard *(live v1 — designer-approved 2026-12-14; top-bar label **Whiteboard**; work board / mindmap; full workspace + tool dock; `Project Content/Canvases/` save/load; see `ACCEPTANCE_CANVAS.md`)*  
8. Visual Scripting *(placeholder)*  
9. Dialogue *(placeholder)*  
10. UI Editor *(placeholder — a world map will be created here later; designer 2026-12-23)*  

Materials *(substantial implementation — Phase 2E.4)* is a floating tool window, not a workspace tab. Prefabs *(2026-12-27)* is also a floating tool window: Prefab Editor, schema 2 parent/child inheritance, Engine Content Weapon parent and Pistol child. **2026-12-28:** the Prefab Editor and Sky Works share one scene viewport, hierarchy panel and set of shortcuts, which no longer act on the open level. **2026-12-29:** prefabs can carry Health with the same inherit/override path as Weapon. Play and `player.html` keep independent runtime Health for each placed instance. Weapon hits apply that instance’s Health and ragdoll an NPC only on death. **2026-12-31:** Health is one Enabled field plus one Health value. Disabled Health and Health 0 ignore damage. Project Content ships Enemy (`prefab_a26e649f-4535-4e41-af22-814527ae38f7`) with Health 50 and regeneration off. Test level `combat-test-room` places two Enemy instances. Engine Content Pistol overrides damage to 25. **2026-12-29:** Prefab Editor can add an NPC Character to a blank prefab and assign character and animation. Create Prefab From Selection writes Project Content/Prefabs. **2026-12-29:** Engine Content ships Player (`prefab_player`) with Health 100, first-person Controller, Pistol, and identity weapon attachment. Prefab Editor authors those assignments and attachment transforms with the same inherit/override/reset path as Health. **2026-12-29:** PlayerSpawn can assign a Player prefab. Play and `player.html` use that prefab’s Controller, Character, Health, and starting Weapon. **2026-12-29:** Prefab Editor New Instance of an Engine Content parent writes Project Content/Prefabs. Project Content parents keep their folder, and an explicit Engine Content destination is kept. **2026-12-29:** first-person Play and `player.html` draw the equipped Weapon prefab actors on a camera hold node using Player `weaponAttach`. Project Content ships Blockout Pistol and Weapon Test Player; `combat-test-room` assigns that Player. Third-person weapon rendering is later. **2026-12-29:** Prefab Editor First Person preview positions that hold on applicable Player prefabs with the Play camera, Fit / 16:9 / 16:10 aspects, and the existing gizmo. The normal Prefab preview stays available. **2026-12-29:** first-person Play, `player.html`, and that preview draw the weapon after the world pass with a depth clear, so level geometry no longer cuts through the weapon. **2026-12-29:** Weapon prefabs can bind a Fire animation clip. Blockout Pistol plays a short Fire clip with recoil and slide/sight travel on Play, `player.html`, and Prefab First Person. `weaponAttach` stays on the hold. **2026-12-29:** Blockout Pistol also binds Equip, Reload, and Holster clips. Equip plays when the first-person weapon attaches. Reload and Holster play from Prefab First Person buttons. Play and `player.html` use **R** to reload and **H** to holster or draw. **2026-12-29:** First Person Controller settings add optional Gun Lag, Gun Sway, and Head Bob. All three default off. Lag and sway move an identity `weaponMotion` parent of the weapon hold. Head Bob offsets the camera from the restored eye pose. **2026-12-29:** Weapon prefabs store `idleAnimationId`. Blockout Pistol loops a subtle Idle clip after Equip, Fire, and Reload. Holster stops Idle; drawing resumes it after Equip. Prefab First Person preview plays the same loop. **2026-12-29:** Prefabs can store optional `sockets[]` (name, parent, position, rotation, scale). Prefab Editor lists sockets in the hierarchy, draws helpers, and moves them with the gizmo. Blockout Pistol ships Grip, Muzzle, and Mag. Play and `player.html` place the weapon so Grip meets the hold, then apply `Player.weaponAttach`. Motion Shop previews Weapon clips on that gun. First Person stays a play check. **2026-12-30:** Avatars, Prefab Editor, and Sky Works left hierarchy toolbars are Add, then Folder or Category, then Collapse All. Prefab Editor and Sky Works Add lists the Level Editor primitives and Prefab sockets. Avatars Add lists Socket and the collision shapes. Avatars Controller pawn edits stay on the Controller draft until Save. **2026-12-30:** Prefab Editor and Sky Works right inspectors use search, collapsible sections, and Collapse All last. Weapon sounds, animations, and hit decals use asset pickers. Sky Works Save writes the look and the sky scene; Save sky scene is gone. Browser-checked 2026-12-30; verification edits were restored. **2026-12-30:** Prefab schema 3 lets a mesh actor parent to a socket. Avatars and Prefab Editor hierarchy drag and Asset Viewer mesh drops snap the mesh to the socket, then Location / Rotation / Scale edit as usual. Attachments survive save/reopen, undo, duplicate, prefab instantiate, and instance id remap. Weapon Grip attach is unchanged. Bone binding, animation sync, IK, and Controller changes stay later. **2026-12-30:** Prefab Editor, Avatars and the Sky Works sky scene use the Level `cameraOrbitFloatiness` damping setting. Zero stops pan and orbit with the mouse. **2026-12-30:** Edit → Settings → Camera has one Camera Damping slider for every interactive editor 3D view. Default is 0. Preview view lag is gone. **2026-12-30:** Weapon prefabs store `walkAnimationId`, which replaces the Gun Sway settings. The Walk clip blends in while walking on the ground and keeps playing under Fire and Reload. Gun Lag gained Overshoot, so the gun swings past rest when a turn stops, and ships on for the built-in First Person controller. The Blockout Pistol Idle clip moves about four times further. **2026-12-30:** Holding the right mouse button aims down sights on weapons with an Aim socket, with per-weapon Aim zoom and Aim time. Blockout Pistol gained a rear sight and full draw and holster clips. **2026-12-30:** Weapon prefabs can play a muzzle flash effect and a synced light at the Muzzle socket on each shot. **2026-12-30:** The built-in First Person controller ships with a stronger Head Bob on. **2026-12-31:** Prefab Editor Undo/Redo covers Weapon and Health with Player, sockets, and owned-map edits. Each committed numeric edit, scrub, checkbox, or selection is one operation. Override Reset is undoable and keeps earlier actor and socket history. Returning to the saved draft clears dirty status. **2026-12-31:** Avatars Controller play and pawn use a separate draft and history until Save. **2026-12-31:** Enemy foundation (Phase 1A): Engine Content Enemy sits beside Player; Project Enemy is a child of that parent; Play and `player.html` spawn independent Enemy capsules that face and approach the player. Browser-checked on `combat-test-room`. **2026-12-31:** Enemy weapons (Phase 1B): Keeper RightHand socket, Project Enemy Blockout Pistol, world-space weapon attach, shared fire-rate cooldowns, facing / range / line of sight / Player Health hits. Player and Enemy convert Weapon range with the same editor-unit conversion. Blockout Pistol range is 2000 and fireRate is 2. When fireRate is 0, Enemy Fire Interval spaces shots; Player click-to-fire stays unlimited. **2026-12-31:** Player death and encounter restart: enabled Player Health at 0 shows You Died — Press Enter to Restart, freezes gameplay input, and restarts from the original Play-start snapshot in editor Play and `player.html`. HUD, checkpoints, death animations, IK, and pathfinding stay later. **2026-12-31:** Enemy Prefab Editor AI section and Drop Weapon on Death. Defaults are Accuracy 40%, Movement Speed Multiplier 0.7, Reaction Time 0.5 s, Fire Interval 1 s, Detection Range 2000, Stop Distance 180. Reaction starts when the Player is in range and visible, and resets on loss of sight. Accuracy is aim deviation. Missed shots still fire. Dropped weapons collide with world geometry only. Project Enemy Health is 50. Accuracy 40 hit frequency at 1.8 m / 5 m / 10 m is recorded before any balance change. **2026-12-31:** Player hitscan uses character mesh bounds so parked muzzle-flash particles and held weapons cannot enlarge Enemy or NPC pick boxes.

**Tool docks in full workspaces (2026-12-14):** Project Art, AI Assets, and Canvas stay **full top-bar workspaces**. Materials / Prefabs / Textures / Image Works / Visual FX / Sky Works / Lensflare open as floating tool windows in the current workspace’s tool dock (or the Level dock when on Level) and can be dragged onto a strip to dock beside that workspace’s content. **2026-12-18:** top bar shows them in a tool cluster (not workspace tabs); the current workspace stays highlighted while a tool window is open. **2026-12-19:** those tools sit after Level Editor; placeholder tabs sit at the end; top-bar icons are larger. **2026-12-29:** the strip has no **Tools** heading and no horizontal scrollbar. **2026-12-21:** the Grid Works mark sits at the left of the workspace bar. Level Editor stays first among the tabs. A separator sits between Level Editor and the Tools cluster. Top-bar labels: **Image Works**, **Visual FX**, **Sky Works**, **Movie Works**. **2026-12-21:** Avatars, Motion Shop, and Movie Works open as floating dockable windows over Level Editor, Project Art, AI Assets, or Whiteboard. Those four are the fullscreen shells you can dock into. Placeholder tabs sat at the end. **2026-12-23:** the World Map tab left the bar; a world map will be created in the UI Editor. **2026-12-21:** the Measuring Rig bar scrolls with the mouse wheel and a visible thin scrollbar. The workspace strip stays one row and does not scroll. **2026-12-21:** workspace tabs and panel shells no longer show mouse-over help cards; control-level tips stay, including panel dropdown headers such as Character and Controller. **2026-12-26:** every editor panel shows a compact icon and title, using the same glyphs as the top bar, so the open editor stays readable when a float tab shows the asset name. Works windows with a right-hand details panel put that title at the top of the right panel. Sky Works and Movie Works right panels gained Collapse All. **2026-12-26:** floating editor save/create/undo/cancel actions use the same compact icon bar as Materials, at the top of the details panel. Movie Works Undo and Redo sit on that top bar. **2026-12-26:** those bars share one order: Save, Save As, Undo, Redo, Cancel, then New and Duplicate. Textures, Light Works, Sky Works, Image Works, and the Avatars Prefab gained the Undo and Redo buttons they were missing. **2026-12-26:** World Settings → Scene Lighting gained Skybox **Rotation**, **Objects offset**, and **Sky offset** for this level. Rotation adds to the Skybox asset yaw. Objects offset raises or lowers sky-scene objects and the cloud sphere. Sky offset raises or lowers the image sky and keeps the horizon level. Sky offset 0 keeps the Sky Works panorama. **2026-12-26:** closing a dirty asset editor asks Save / Don't Save / Cancel and writes the asset only when Save is chosen. Whiteboard no longer writes the canvas when you leave.

Lensflare *(live v1 — approved by the designer 2026-11-29; Soft/Generate/Smooth scrub + wall occlusion ray; **2026-12-17:** floating tool editor like Materials/Skybox — Level → Open Light Works + Asset Viewer double-click; not a full workspace; see `ACCEPTANCE_LENSFLARE_WORKSPACE.md`)*

Sky Works *(live v1 — designer-directed 2026-12-01 as Skybox; top-bar label **Sky Works** 2026-12-19; **2026-12-17:** floating tool editor like Materials/Particles — top-bar button + Asset Viewer double-click; not a full workspace. Skybox assets; also selectable in World Settings; Skybox actor per level with Export to level; procedural sky is a dome with look fields (Part C, partial: PNG/JPG sky images flagged per texture; crop to 2:1 in the editor; sky generation is done through the OpenArt panel or the Skybox **Generate sky** section (OpenAI, estimate → approve → one request, cost proxy until verified); **Download HDRI** (Poly Haven / ambientCG) and **Convert to HDR** (LDR→`.hdr`) into Project Content; **2026-12-26:** click the Sky image to see the picture from before crop or HDR conversion; **2026-12-26:** Skybox cloud texture, opacity, and scroll speed draw a scrolling alpha cloud sphere inside the sky and behind sky-scene buildings; right-click the cloud image to send it to OpenArt; Asset Generation gained a Transparent Clouds template; Part D: sky scene backdrop at Play; **2026-12-26:** placed sky objects stay fixed in the sky while the player looks around; **2026-12-26:** the Level Editor image sky uses the same panorama mapping as Sky Works; **2026-12-26:** the inner cloud sphere fades to clear at the top and bottom poles; **2026-12-26:** a 2:1 cloud texture wraps once around that sphere so the cloud shapes keep their proportions; **2026-12-26:** World Settings Objects offset raises sky-scene objects and clouds, and Sky offset raises the image sky; **2026-12-27:** World Settings Top fade and Bottom fade set how far the image sky fades at the zenith and the nadir; **Part E (2026-12-20):** each Skybox owns `<id>-scene`; Sky Works edits that map in its own world so the Level editor stays on the game map; Duplicate/Save As copy the map; sky-scene Preview keeps look spheres + wireframe sky dome; opening Sky Works on a sky that already has a sky scene shows that editor scale before a mesh drop, as one perspective pane with the layout chips still able to switch the other viewports; **2026-12-30:** the hierarchy pane and sky-scene viewport appear as soon as the skybox is known to have a scene, and the actors fill in when the scene file loads; see `ACCEPTANCE_SKYBOX_WORKSPACE.md`)*

## Current development sequence

1. **Foundation consolidation** — **C1–C6 complete** (`ACCEPTANCE_CONSOLIDATION_C6.md`)  
2. **Phase 2G** rule-based map generator *(reserved — not started; requires approval)*

Materials and AI Assets already received substantial implementation. World Map is not a workspace; a world map will be created in the UI Editor later.

### Line Producer (2026-12-27, designer-directed) — Phase 4B implemented; both content roots 2026-12-28

**Tools → Line Producer** reviews Project Content and Engine Content assets. Phase 2 adds per-project naming and folder rules, destination-folder name-group numbering, deterministic proposals, and existing-versus-new conflict review. Phase 3A applies checked display-name changes after confirmation, with live revalidation, dirty-editor protection, a project-local journal, and **Undo Last Apply**. Phase 3B applies checked folder moves, creates missing destination folders, and undoes the combined batch. Hidden selections, Selected only numbering, and Conflicts-tab agreement with Apply were fixed on 2026-12-27. Phase 4 added metadata-only **Generate AI Suggestions**. Phase 4A makes that pass independent of Generate Proposals, sends allowlisted descriptive evidence, maps short request ids, and adds cancel, timeout, and progress. Phase 4B adds **Identify Visually** for assets that already have a usable preview, using a vision-capable model, the same review table, and the same Apply path. The preview image is attached to the provider request. Live visual accuracy is unverified until a vision model is installed. **2026-12-28:** Scan Project lists both content roots, keeps them separate with a root filter, starts Project Content unlocked and Engine Content locked, and can lock or unlock every eligible asset in one root. Unlocking allows a move between Project Content and Engine Content. See `ACCEPTANCE_LINE_PRODUCER.md`.

### Modular Piece Editor (2026-12-24, designer-directed) — done

**Tools → Modular Piece Editor** builds dimensioned blockout pieces with saved labeled measuring textures and exports them as prefabs. The Material dropdown lists Solid Color, Measure 128, Measure 256, Measure 512, Measure 1024, Measure 2048, Measure 4096, and Measure 1M, and each Measure choice shows the saved map. Those maps live in Engine Content → Modular Pieces → Textures. Each mixed Measure map keeps its own color. Nested 50 eu boxes hold 25 eu boxes, and those hold 5 eu boxes, each a shade of that color. Measure 1M is the 16 × 16 checkerboard map, and each labeled cell stays 1 m. The window opens narrow. The list has no Color control, and Material sits under Name. The editor list reads the saved prefabs in Engine Content → Modular Pieces and Project Content → Modular Pieces. The building-set starter prefabs ship in Engine Content → Modular Pieces on Measure 2048. Controls show mouse-over help. AI generation or replacement of pieces is not part of it and has not been started. See `ACCEPTANCE_MODULAR_PIECES.md`.

### Content Browser two roots (2026-12-22)

Content Browser roots are only **Project Content** and **Engine Content**. Leftover pre-split folders were removed from the tree; stranded project materials, canvases, and the Sheet mesh moved under Project Content with the same ids. See `ACCEPTANCE_PROJECT_ENGINE_CONTENT.md`.

### Level Editor Project Art rail (2026-12-24)

The Level Editor Content Browser panel shows Project Art under the folder tree when **Show Project Art under Content Browser** is on (default). The rail title is **Project Art**, with **New** on that bar, and **All Assets**, **Recent**, and **Favorites** sit under it as one compact row. **Gallery** beside Collapse All turns that gallery off or on. The Content Browser stays wide enough for Folders, New, Category, Collapse All, and Gallery. **Gallery** and **Size** sit above the thumbnails; Size changes the thumbnail size, and the largest Size fills the panel with a single image. Left-panel title bars use a darker blue bar with the bright heading color. Drag an image anywhere in the Level Editor to open the existing Project Art floating preview at the drop point. Dragging the preview header can move the window toward the bottom of the screen; the title bar stays reachable. The rail uses the Project Art right-click menu so images can go to OpenArt, Meshy, Tripo, or Whiteboard. The floating preview has the same branch-out buttons: Use as Reference, Send to OpenArt, Send to Meshy, Send to Tripo, and Send to Whiteboard. Right-click the preview image for the Project Art menu unless Select Region or Edit Region is on. It has no zoom slider and opens at half the image size. More than one preview window can stay open; opening the same image again raises that window. See `ACCEPTANCE_PROJECT_ART_LIBRARY.md`.

### Panel search and type filters (2026-12-23)

Asset Viewer **Filter** lists every object type beside search. Scene Outliner search stays, and **Filter** lists actor types. Content Browser, Details, World Settings, Layers, Checklist, Academy, Motion Shop library, Avatars hierarchy, the Avatars, Motion Shop, Prefab Editor, and Sky Works inspectors, and the Project Art folder tree have search at the top.

### Living manual (2026-12-12)

Editable Grid Works editor manual lives in [`docs/manual/`](./manual/INDEX.md) (user guide, screenshots, consistency audit). Published PDF: `reference/Grid-Works-Editor-Manual.pdf`. Export command: `node scripts/export-grid-works-manual.mjs` (`npm run manual:pdf`). Keep Markdown/images as source of truth; regenerate the PDF whenever the manual changes. **2026-12-12:** Surface edge-outline selection, Selected Surface Reflection (face material override), Reflective planar slabs (no PP) / optional SSR documented in the user guide + audit; PDF regenerated. **2026-12-13:** manual corrected for Planar Reflector actors replacing the Reflective checkbox, plus the `acceptance-rendering` level; PDF regenerated. **2026-12-22:** remaining product-name leftovers renamed to Grid Works; script, PDF filename, and PDF regenerated.

### Rendering stabilization (designer-approved plan, 2026-12-13)

Lighting, materials and rendering architecture stabilization, phased: **Phase 0 baseline (done 2026-12-13)**: `renderStats` + `renderBaselineRunner`, first measurements in [`docs/perf/RENDER_BASELINE_2026-12-13.md`](./perf/RENDER_BASELINE_2026-12-13.md). **Phase 1** explicit Planar Reflector actors (assisted placement, auto-migration of legacy Reflective floors) and reflection decoupling, plus SSR quality (reflect characters, no sparkle): **1a to 1e done 2026-12-13** (actor type, conversion of legacy floors, `reflective` no longer gates IBL / probes / SSR, per-frame planar interval, SSR graded by roughness with clamp, edge fade and no NaN speckle); **Phase 2** environment hygiene: **done 2026-12-13** (probes default to Once with a Recapture button and a shared realtime capture cap, cheaper probe assignment, dead `perspectiveOnly` control removed, World Settings is the single owner of tone mapping and exposure, which also fixes exposure being ignored under the composer, shared material preview look); **Phase 3** quality presets, Rendering Settings dialog, Game Settings Default Quality and `?quality=` in the player: **done 2026-12-13** (fixed engine presets; High equals the previous Play budget and Ultra the previous editor budget; Low and Medium numbers still to be measured); **Phase 4** material instances: **done 2026-12-13** (same asset kind with `parentId` and sparse `overrides`, one level; Material Editor New Instance / Convert / reset, Selected Surface edits fork into an instance, player resolves through the parent; usage counts across levels and prefabs not done); **Phase 5** measured optimisations: **done 2026-12-13** (one shadow update per frame plus a static shadow cache, and a quality-driven planar redraw interval; `test-room` CPU 4.0 to 2.2 ms, draws 2361 to 420; SSR beauty reuse, granular resync and a material cache were measured and not needed, see [`docs/perf/RENDER_OPTIMISATION_2026-12-13.md`](./perf/RENDER_OPTIMISATION_2026-12-13.md)); **Phase 6** acceptance level and docs: **done 2026-12-13** (`acceptance-rendering` Engine Content level, per-preset numbers, [`ACCEPTANCE_RENDERING.md`](./ACCEPTANCE_RENDERING.md), [`RENDERING_ARCHITECTURE.md`](./RENDERING_ARCHITECTURE.md), manual and PDF updated). Open: reference minimum hardware (Low and Medium budgets are estimates), designer hand checks in the editor. (Material usage counts across levels and prefabs are now answered by Find References, below.)

### Asset dependency tracking and audit remediation (2026-12-13)

**Done 2026-12-13.** One derived dependency graph (`src/assets/assetDependencies.js`, never stored) with a localhost scan API, **Find References…** on every asset kind plus Characters and Animation, warn-before-delete for levels, characters and animations, `npm run assets:deps` (dangling, Engine-to-Project, unused, closure for packaging), and a fix so renaming or deleting the Starting Map level updates Game Settings. Same pass: a measured per-frame bottleneck fixed (characters no longer raycast by lens flare occlusion: 22.9 to 5.6 ms in `test-room` with a character), planar migration verified complete for every shipped level, dead exports removed. See [`ACCEPTANCE_ASSET_DEPENDENCIES.md`](./ACCEPTANCE_ASSET_DEPENDENCIES.md) and [`perf/RENDER_DYNAMIC_SHADOWS_2026-12-13.md`](./perf/RENDER_DYNAMIC_SHADOWS_2026-12-13.md). **Packaging step done 2026-12-18** (`npm run package:game`, consumes the hard-reference closure; see [`ACCEPTANCE_GAME_PACKAGING.md`](./ACCEPTANCE_GAME_PACKAGING.md)). **2027-01-01:** Tools → Package Game runs that same build and packager from the editor, after Save/Cancel for unsaved work and a folder picker for any safe destination. Each package includes **Play.bat**, which starts a local server and opens the game. The Package Game window shows a progress bar while it builds. **2026-12-31:** `--entry` packages set the packaged Starting Map to that entry so `/` boots without `?level=`; the player URL helper is runtime-safe and no longer pulls the editor asset API client. **Next (needs designer approval):** an unused-asset cleanup UI, project-scoped characters and animations, Engine Content that no longer depends on Project Content, and the `PlayerController.js` removal (a test port).

### Local AI Authoring (Ollama) — done 2026-12-14

Shared multi-provider chat (`openai` / `ollama`) with estimate → confirmSpend (Generate/Refine click; no native OK dialog); Settings → Local AI; reusable **AI Authoring** on Particles, Materials, World Settings, Content rename, Characters, Animation, and Level Details (command-plan → HistoryStack). **2026-12-31:** World Settings AI Authoring covers every editable control in that panel, including fog, exposure, shadows, bloom, and god rays. **2027-01-01:** Fog light shafts through openings are `scene.fog.volumetricLight`; god rays stay the look-at-sun post effect. Dialogue / UI Editor AI stays gated until those workspaces exist. See [`ACCEPTANCE_LOCAL_LLM.md`](./ACCEPTANCE_LOCAL_LLM.md).

### Academy content (pending designer approval)

Tour/lesson rewrite as continuous **Practice Homestead** expert demo (core path + electives; build into main + steps + annex). Script: [`ACADEMY_PRACTICE_COTTAGE.md`](./ACADEMY_PRACTICE_COTTAGE.md). Do not implement until the open checks in that doc are answered.

### Three.js capability expansion

Batches **1–9** and pivot editing (**Batch 7.1**) are **complete**. See [`THREEJS_CAPABILITY_INVENTORY.md`](./THREEJS_CAPABILITY_INVENTORY.md). Outstanding deferred items (encode authoring, VideoTexture, TextureHelper, brush displacement tessellation, mansion FPS re-measure) remain inventoried there — do not treat Unverified/Deferred rows as freshly re-proven.

**Asset → Details (2026-11-28):** single-click Asset Viewer selection shows identity + type-specific editors in the Details panel (`ACCEPTANCE_ASSET_VIEWER_INSPECTOR.md`); not a separate Asset Viewer window.

**Play controllers (2026-11-30):** World Settings → Play / Camera authors `world.play` (First / Third / Isometric). Runtime uses an extensible PlayerPawn hierarchy with editable **Collision** shape series (procedural low-poly capsule = Play colliders). Controllers are creatable JSON (`play`+`pawn`); Characters defaults to Controllers / First Person. See `ACCEPTANCE_PLAY_CONTROLLERS.md`, `ACCEPTANCE_CONTROLLER_DEFAULT_SETUP.md`. **2027-01-01:** combat aims from the shooter in all three controllers (third-person over the shoulder; isometric cursor aim and character facing). Third-person / isometric weapon visuals and gamepad fire are not built.

**Audit fix pass (2026-12-01):** play-window build entry, protected Content Browser disk folders, boomLag floor, Play-pending edit gate, Stop restores `world.play`, stronger architectureBoundaries import parse. Pass 2 (2026-12-01) closed the remaining High items (controller asset binding + Apply contract, character mesh in Play, `move-asset` disk relocate) plus the Medium/Low cleanup. Pass 3 (same day): neutral layers are Three-free and test-enforced, Content Browser level open/rename/delete, kind-bucket casing aligned on disk, Play window reports unsaved assets, texture clones no longer force re-uploads. Still open (needs a design call): material sharing / draw-call structure (blocked by per-slot selection highlight). Status per finding: `docs/audits/AUDIT_ENGINEERING_ARCHITECTURE_fa2957b.md` ("Remediation status"); manual checks in `ACCEPTANCE_AUDIT_FA2957B_FIXES.md`.

**Characters-in-Play — NPC ragdoll fire (2026-12-16):** Minimal combat slice closed F-CHA-02/03 for placeable NPCs: `NpcCharacter` actors loop a Characters/Animation clip in Play; DOM crosshair + Force + LMB hitscan shove into runtime ragdoll (shared with Characters preview via `src/runtime/ragdoll/`). Test level `ragdoll-test-room`. **2026-12-21:** Base human hinge axes and knee / hip caps keep Play limps from folding both legs shut. Pose-aware shoulder limits let death arms drop beside the body instead of crossing. The limp is loose enough that a T-pose death no longer holds the arms out stiff. Hand bones always simulate with the arms, so wrists follow the limp even when a saved character had hands switched off. Play / player limps copy the level’s static colliders so a shoved body hits walls and rebounds instead of falling through. `ragdoll-test-room` also has collidable crate, pillar, low barrier, and corner-block obstacles. Walls and prop tops use low friction, and a limp that stalls draped on a crate or piled on a wall gets a slide-off so it settles on the floor. Play skinned NPC meshes stay drawn when the camera walks off the spawn point, so a settled corpse does not vanish. Out of scope: weapons inventory, health UI, AI, VS hooks, player self-ragdoll. See `ACCEPTANCE_PLAY_NPC_RAGDOLL.md`.

**Player Character locomotion animation (2026-12-18):** Optional `settings.locomotion` on a Character drives idle / walk / run / jump / fall / land on the player mesh in third-person and isometric Play (same mixer path as NPCs; no root motion; first person still hides the body). No Characters UI for the slots yet; no player ragdoll. See `ACCEPTANCE_PLAYER_ANIMATION.md`.

**Visual Ragdoll Editor (2026-12-16; panel 2026-12-21):** Characters → **Edit ragdoll** fine-tunes in the Ragdoll inspector on the main character preview — Height / Build / Weight + joint bend limits (arcs) + collision helpers / overlap highlights. Default preset is the play-tested limp (Force 0.68, aim forward, target hips, damping 0.45 / 1.55, friction 1.05 / 0.95, settle 2.75 s). Saved on the character for Test limp and Play NPC. Hands stay on; saved `includeHands: false` is ignored. See `ACCEPTANCE_RAGDOLL_EDITOR.md`.

**Disk-mirrored Content Browser (2026-11-30):** Content Browser folders mirror `public/assets/` on disk; Controllers are real JSON files; Levels live under Levels buckets with a default level icon — see `ACCEPTANCE_DISK_MIRRORED_CONTENT_BROWSER.md`, `ACCEPTANCE_LEVELS_CONTENT_BROWSER.md`.

**Project / Engine Content split (2026-12-07):** Game/working assets live under `public/assets/Project Content/`; tool defaults (controllers, skyboxes, lensflares, tutorials, acceptance/verify fixtures) under `public/assets/Engine Content/`. View → Hide/Show Engine Content. New imports default to Project Content. See `ACCEPTANCE_PROJECT_ENGINE_CONTENT.md`.

**Create Project (2026-12-07; file browser 2026-12-22):** File → Create Project… asks for a name and parent folder (Grid Works file browser Browse…; default `projects/`), creates `<parent>/<slug>/` with Engine Content kit + empty Project Content, and switches the editor onto that root; Open Project / Open Level / Save Level As / New Level save use the same in-app picker (navigator, search, New folder). After a switch (and on editor startup), the last level from Open Recent is restored when it still exists; otherwise the editor boots the default controller + starter lighting empty session. **2026-12-29:** editor startup shows a loading bar until the registry and definitions, the restored level, the first world build, and that level’s meshes are ready. Other workspaces, thumbnails, unused assets, and Rapier keep loading afterward. Player still ships `public/assets` in v1. See `ACCEPTANCE_CREATE_PROJECT.md`.

**Launch Game / Starting Map (2026-12-09):** Game Settings stores Starting Map in project `game-settings.json`. **2027-01-01:** Game Settings moved from the Level menu to **Edit → Game Settings…**. Toolbar / Level → **Launch Game** opens `/player.html` (same URL with the editor closed); Play In Editor still uses the open map. No silent map substitute when unset or missing. **2027-01-01:** `/player.html` and the Play window show a loading bar and wait for the Starting Map’s assets, level, world, meshes, and play actors before the game appears. After loading, a Start screen waits for a click or key so a blocked level song can begin before mouse capture.

**Material hit decals (2026-12-27):** Materials → Hit decal stores Weapon, hole, variation, and rotation. Weapon lists Weapon and Pistol. Default is the Pistol shot with Bullet Hit 01, Fixed, and no rotation.

**Material hit particles (2026-12-27):** Materials → Hit particle defaults to Spark Burst, Dust Puff, and Debris Chips. Empty plays that set on a Play or player shot. A named particle replaces the set. None leaves the hit without particles. The default hit is a short burst with a brief spark. NPC Character → Material defaults to Enemy Flesh, whose Hit particle is Blood Spray. An NPC shot plays that material’s hit particle.

**Material gameplay sounds (2026-12-27):** Materials → Sounds stores Footstep, Body hit, Object hit, and Wall. Play and the player play those ids from the hit surface. Walking into a wall stays silent; Wall plays on a shot. The Pistol plays Engine Content Pistol Shot on every Play or player shot. `ragdoll-test-room` surfaces use Engine Content Ricochet Bullet for wall and prop hits.

**Choose parent material (2026-12-27):** Materials → Choose parent material opens a thumbnail list of parent materials.

**World Settings song (2026-12-27):** World Settings → Song picks a level song, with No music and a Loop checkbox. Engine Content Sounds holds Scary Strings.

**Sky Works scene sky (2026-12-27):** Sky Works opens on the sky already used by the loaded level.

---

## Phase 2E — Materials & Surfaces

### Approved design decisions

| Decision | Choice |
| --- | --- |
| Texture density | Retain **local** mapping at **100 editor units** per default texture repeat (`TEXTURE_TILE_EDITOR_UNITS`). |
| Materials workspace | Build a dedicated Materials workspace by **reusing** the existing material editor, asset registry, and preview components. |
| Per-surface UV | Support per-surface **offset, scale, and rotation**. |
| Material asset edits | Explicit **Save / Cancel**, separate from level command history. |
| Cross-surface alignment | Explicit **Align to Neighbor** (not automatic world-space projection). |
| Surface identity | Stable **semantic surface IDs**, not transient triangle indices. |
| Compatibility | Preserve existing materials, levels, and prefabs (additive schema; identity defaults must not change authored look). |

### UV composition contract (Phase 2E.0 / 2E.2)

Layers compose; none replaces another:

1. **Geometry / actor / surface UV** — Structural generators tile by surface size ÷ 100, then apply the actor component’s `uv` (`scale` → `rotation` → `offset`), then optional `faceUVs[surfaceId]` with the same transform order.
2. **Material UV** — `MaterialDefinition.uvScale` / `uvOffset` / `uvRotation` apply on the Three.js texture (`repeat` / `offset` / `rotation`) when the material is built.

Identity defaults on every layer (`scale` 1, `offset` 0, `rotation` 0) leave existing authored materials and levels visually unchanged. Missing `faceUVs` entries inherit actor UV only.

### Sub-phases

| Phase | Goal | Status |
| --- | --- | --- |
| **2E.0** | Correct texture density and UV inconsistencies across structural geometry; document/implement the composition contract. | **Done** |
| **2E.1** | Individual surface selection and material assignment (semantic surface IDs; viewport pick; start with brush faces). | **Done** |
| **2E.2** | Per-surface UV offset / scale / rotation bound to selection; undoable actor state. | **Done** |
| **2E.3** | Explicit Align to Neighbor for adjoining architectural surfaces. | **Done** |
| **2E.4** | Materials workspace (reuse existing editor/registry/preview); Save/Cancel for asset edits. Later replaced by the Material Editor tab (top-bar Materials button). | **Done** |
| **2E.5** | Persistence audit: save/load, prefabs, undo/redo for surface + material actor fields. | **Done** |

**Phase 2E is complete.** Do not begin the next development phase until directed.

### Phase 2E.1 notes

- Tool: **Surface** (toolbar) — separate from Select; Esc returns to Select.
- Semantic IDs live in `src/geometry/surfaces.js`; stored as `component.faceMaterials[surfaceId]`.
- Actor `materialId` remains the fallback when a surface has no override.
- Viewport highlight is a **face fill** tint on the clicked face / hit mesh (`meshUuid` + `surfaceId`), not every piece sharing that surface id or material.
- Supported: brush faces (incl. openings/cut solids), mitered walls, ramps, straight/curved stairs, columns, arches, curved walls.
- Acceptance level: `public/assets/Levels/acceptance-surfaces.json`.

### Phase 2E.2 notes

- Stored as `component.faceUVs[surfaceId]` → `{ scale, offset, rotation }` (identity entries omitted).
- Details → Selected Surface exposes Scale U/V, Offset U/V, Rotation, and **Reset Surface UV**.
- Selected Surface → **Reflection** (Reflective, Env Map Intensity, Roughness, Metalness) appears only when a surface material override is set.
- Actor-level and material-level UV controls remain unchanged.
- Same geometry coverage as 2E.1; acceptance level demonstrates independent surface UV transforms.

### UV Edit mode (2E follow-up, designer-requested)

- Tool: **UV** (toolbar or `U`). Click a face to put a UV widget on it. Drag the face, or the widget handles, to scroll / rotate / scale its texture; arrow keys for precise steps that follow the grid and snap settings.
- Target switch: **Face** edits `faceUVs[surfaceId]`; **Object** edits the actor `uv`. Scroll / Rotate / Scale are the on-face widget (T / E / R and Tab); Face | Object appear on the viewport while UV is on. No new saved fields.
- Rules in `src/rules/uvEditOps.js`; face frame in `src/runtime/uvFrame.js`; one undoable command per gesture.
- Limitations and acceptance: `docs/ACCEPTANCE_UV_EDIT_MODE.md`. This does not reopen Phase 2E.

### Phase 2E.3 notes

- Tool: **Align** — click reference surface, then target; only target `faceUVs` is written (undoable).
- Rules in `src/rules/alignSurfaces.js`: coplanar adjoining **Brush** AABB faces; matches composed UV at the shared contact (accounts for actor transforms / UV layers).
- Rejects without mutation: non-coplanar/corners, gaps, mitered prisms, curved/column/arch/stair/ramp, opposite faces.
- Preserves local density mapping — no world-space projection or triplanar.
- Limitations: corners, curved surfaces, and non-coplanar geometry are out of scope for this tool.
- Acceptance: `Align Wall A` / `Align Wall B` in `acceptance-surfaces.json` show seamless `pz` continuity across different wall sizes.

### Phase 2E.4 notes

- Workspace: **Materials** — Material Library + Texture Library (folder auto-sections + optional categories); New / Duplicate materials; draft editor; 3D preview (sphere / cube / plane).
- Reuses `MaterialDefinition`, asset registry / Content Browser APIs, `MaterialDefinitionForm`, and `MaterialPreviewCanvas`.
- Explicit **Save / Cancel**; drafts do not write the persistent asset until Save. Leave / switch warns when dirty.
- Material asset edits are separate from level undo/redo and level dirty tracking.
- After Save, placed instances refresh via asset revision + `resyncWorld` (no level reload).
- Details panel material fields also use Save/Cancel (with a Materials… shortcut).
- **2026-12-07 follow-up:** Reflective flag + Reflection Probe chrome sphere (`ACCEPTANCE_REFLECTION_PROBE.md`).
- **2026-12-07 follow-up:** World Settings PP **SSR** for Reflective + low-roughness materials (`ACCEPTANCE_SSR.md`). **2026-12-12:** Reflective **floors / ceilings / ramps** use a **planar blended Reflector** (keeps albedo; no PP; walls skipped; Play budget 3); SSR is optional with safer defaults + whole-mesh firefly gate. Test Room fog/mist/soft flares/SSR stay on (calm). Mirror remains for opaque planar mirrors. Selected Surface Reflection requires a face material override.
- Out of scope: shader graphs, procedural textures, AI integration.

### Phase 2E.5 notes

- Persistence audit for the full 2E materials/surfaces pipeline (no new features).
- Verified: level save/load (`acceptance-surfaces.json`, schema 1→2), brush resize retention, prefab create/instantiate/override/sync for `faceMaterials`/`faceUVs`, undo/redo (assign, UV, Align), Play/Stop snapshot restore, material asset Save/Cancel drafts, shared-asset draft contract.
- History apply paths normalize `faceMaterials` / `faceUVs`; editor surface assign/UV uses `patchFaceMaterial` / `patchFaceUv`.
- Regression suite: `surfacePersistence.test.js` (plus prior 2E.0–2E.4 tests).
- Known 2E limitations remain: Align is coplanar Brush faces only; no world-space / triplanar projection; Materials workspace is the only non-level workspace completed in 2E.

### Dependencies

```
2E.0 → 2E.1 → 2E.2 → 2E.3
2E.0 → 2E.4 (can parallel after 2E.0)
2E.1–2E.4 → 2E.5
```

### Out of scope for 2E

- Automatic world-space UV projection
- Incremental scene sync (audit M6)
- Runtime/editor dependency split (M8)
- Static-mesh collider redesign (M10)

---

## Phase 2F — Geometry Editing

Approved design: [`PHASE_2F_SPEC.md`](./PHASE_2F_SPEC.md). TrenchBroom-style convex brush editing
inside the existing editor. Parametric construction tools and all existing levels are preserved;
editable geometry is a separate `ConvexBrush` component reached by explicit conversion.

### Approved design decisions

| Decision | Choice |
| --- | --- |
| Brush representation | New **`ConvexBrush`** component (vertex/face B-rep); do **not** overload `Brush.size` |
| Conversion | Explicit, undoable **Convert to Convex Brush**; parametric Brush/Ramp/Stair/Column/Arch/CurvedWall unchanged |
| Element modes | Face / Edge / Vertex (independent of Actor and Surface); Move only in 2F.0–2F.5 |
| Validation | Reject invalid/ambiguous edits; never silently drop unselected vertices or face material/UV maps |
| Subtract / openings / miters | Subtract + openings not convertible; mitered walls (no openings) convertible; cutter∩ConvexBrush prevented or explicitly reported |
| Collision | Rapier `convexHull` matching rendered vertices |
| Schema | Level `schemaVersion` **3** only when a ConvexBrush is present; otherwise continue emitting **2** |
| Prefabs | ConvexBrush (including nested) must round-trip; geometry overrides are atomic |
| Extrude | New prism brush from face (Face Move covers same-brush pull) |
| Marquee selection | Deferred to **2F.6** |
| Map generation | **Not** in 2F — reserved as **Phase 2G** |

### Sub-phases

| Phase | Goal | Status |
| --- | --- | --- |
| **2F.0** | Editable convex brush architecture (data model, convert, render, collision, persistence) | **Done** |
| **2F.1** | Face editing | **Done** |
| **2F.2** | Edge editing | **Done** |
| **2F.3** | Vertex editing | **Done** |
| **2F.4** | Extrusion and clipping | **Done** |
| **2F.5** | Integration and persistence verification | **Done** |
| **2F.6** | Multiple viewports and orthographic editing | Not started (appended; does not renumber 2F.0–2F.5) |

### Phase 2F.0 notes

- New `ConvexBrush` component + `src/geometry/*` (validate, hull, convert, UV projection, cutter intersection).
- Details → **Convert to Convex Brush** (undoable). Blocked for subtractive brushes, openings, and overlapping cutters.
- Rapier `convexHull` collider; SceneView grouped surface mesh; Surface tool works via component-aware face IDs.
- Level writer emits `schemaVersion` 3 only when a ConvexBrush is present; otherwise remains 2.
- Cutter ∩ ConvexBrush intersections are reported (create subtract after convert).
- Regression: `convexBrush.test.js`; browser harness `public/dev/phase2f0Acceptance.js`.
- Face / edge / vertex editing, extrude, clip, and multi-viewport (2F.6) are **not** in 2F.0.

### Phase 2F.1 notes

- Toolbar **Face** mode (`tool === 'geometry'`, `geometryMode === 'face'`); Edge/Vertex disabled until 2F.2/2F.3.
- `geometrySelection` UI state with transition table; face pick/highlight overlays; Move gizmo + face-normal handle.
- `moveVertices` (fast path + rehull + lineage) via `SetConvexGeometryCommand`; invalid edits leave authored geometry unchanged.
- Grid-snapped world-space anchor moves; multi-actor atomic face moves; one drag = one undo step.
- Acceptance: `public/assets/Levels/acceptance-face-editing.json`; harness `public/dev/phase2f1Acceptance.js`; `convexFaceEditing.test.js`.
- Edge / vertex / extrude / clip / multi-viewport are **not** in 2F.1.

### Phase 2F.2 notes

- Toolbar **Edge** mode (`geometryMode === 'edge'`); derived edge keys `vA|vB`; screen-space pick with depth check + Alt x-ray.
- Edge highlight via Three.js `Line2`; moves reuse `moveVertices` / `SetConvexGeometryCommand` / geometry drag pipeline.
- Acceptance: `public/assets/Levels/acceptance-edge-editing.json`; harness `public/dev/phase2f2Acceptance.js`; `convexEdgeEditing.test.js`.
- Vertex / extrude / clip / multi-viewport are **not** in 2F.2.

### Phase 2F.3 notes

- Toolbar **Vertex** mode (`geometryMode === 'vertex'`); screen-space pick + Alt x-ray; sphere handles; Move only.
- Rejects interior / coincident (VERTEX_MERGE) / invalid topology without mutating authored geometry.
- Degree ≥ 4 apex moves covered (pyramid acceptance actor); marquee deferred to 2F.6.
- Acceptance: `public/assets/Levels/acceptance-vertex-editing.json`; harness `public/dev/phase2f3Acceptance.js`; `convexVertexEditing.test.js`.
- Extrude / clip / multi-viewport are **not** in 2F.3.

### Phase 2F.4 notes

- Face extrude creates a new convex prism sibling (`"<name> Extrusion"`); source brush unchanged; front cap inherits face material/UV.
- Clip by three grid-snapped points or selected face plane; modes keep-front / keep-back / split; preview before Enter; Esc cancels.
- Surviving face IDs/materials preserved; new caps get new IDs and actor material fallback (Q3).
- Eligible plain Brush auto-converts inside the same undo step (Q11); multi-brush clips are atomic.
- Acceptance: `public/assets/Levels/acceptance-extrusion-clipping.json`; harness `public/dev/phase2f4Acceptance.js`; `convexExtrusionClipping.test.js`.
- Integration verification / multi-viewport are **not** in 2F.4.

### Phase 2F.5 notes

- Integrated acceptance level `public/assets/Levels/acceptance-convex-brushes.json` covers convert, face/edge/vertex, extrude/clip, hierarchy, transformed actors, cutter conflicts, and parametric preservation.
- Harness `public/dev/phase2f5Acceptance.js`; report `docs/ACCEPTANCE_CONVEX_BRUSHES.md`; unit suite `convexBrushIntegration.test.js`.
- Gothic mansion regression re-verified unmodified (no ConvexBrush injected).
- Prefab create/override/sync/nested, schema 1–3, Play/Stop, and undo/redo covered by unit + browser passes.
- Phase 2F geometry editing (2F.0–2F.6) is complete. **2F.7A–2F.7G** complete the stabilization track.

### Phase 2F.6 — Multiple Viewports and Orthographic Editing

**Done** (2026-11-24). Shared SceneView scissor multi-pane; default quad Perspective/Top/Front/Right;
ortho cameras + grid plane; per-pane display modes; marquee; maximize/restore; prefs persistence;
single vs quad frame timing in harness.

- Acceptance: `docs/ACCEPTANCE_MULTI_VIEWPORT.md`; harness `public/dev/phase2f6Acceptance.js`
- Units: `viewportPrefs.test.js`, `viewportCameras.test.js`, `marqueeSelection.test.js`, `multiViewport.test.js`
- **2026-12-22:** Level panes gained a per-pane **Show** menu (helpers, collision, selection bounds, plus the existing Grid / Game / Fog / Flare / PP flags). See `ACCEPTANCE_MULTI_VIEWPORT.md`.
- **2026-12-22:** Level pane **Grid / Game / Fog / Flare / PP** shortcut chips were removed; those flags live on **Show**. **2026-12-22:** Measuring also lives on **Show**; the Measuring chip is gone.

### Phase 2F.7A — Subtractive Map Mode

**Done** (2026-11-24). File → New Level → Subtractive activates subtractive construction. World Solid is
an invisible substrate; only faces bordering carved empty space render (outer hull + internal AABB
partitions hidden). Additive maps and the additive geometry pipeline are unchanged. World Solid
auto-grows to shell subtract volumes.

- Acceptance level: `public/assets/Levels/acceptance-subtractive.json`
- Units: `subtractiveMapMode.test.js`, `worldSolidFit.test.js`, `brushBoolean.test.js` (face hide)
- Report: `docs/ACCEPTANCE_SUBTRACTIVE.md`

### Phase 2F.7B — Asset Lifecycle and GPU Resource Hardening

**Done** (2026-11-24). Actor-local visual epochs stop single-brush edits from cancelling unrelated
asset loads. Shared vs instance-owned GPU resources prevent cache corruption on dispose. Preview
canvases release abandoned loads safely. Additive/subtractive geometry unchanged.

- Units: `gpuResources.test.js`, `assetLifecycleEpochs.test.js`
- Report: `docs/ACCEPTANCE_ASSET_LIFECYCLE.md`

### Phase 2F.7C — Incremental Scene Synchronization

**Done** (2026-11-24). Ordinary editor mutations use fingerprint-based incremental sync
(`syncIncremental`) instead of full-world reconstruction. Full `syncFromWorld` remains for
load / Play restore / asset refresh / recovery. Phase 2F.7B epochs and ownership preserved.

- Units: `incrementalSceneSync.test.js`; bench `scripts/bench-incremental-sync.mjs`
- Report: `docs/ACCEPTANCE_INCREMENTAL_SYNC.md`

### Phase 2F.7D — Code Cleanup and Maintainability

**Done** (2026-11-24). Removed dead legacy editor UI; moved World Solid fit into runtime to cut
runtime→editor coupling; cleared unused-import/var lint warnings. No feature or geometry changes.

- Report: `docs/ACCEPTANCE_CODE_CLEANUP.md`

### Subtractive face-clip hotfix (pre-2F.7E)

**Done** (2026-11-24). World Solid rendering clips faces to empty-adjacent patches instead of
center-sample whole-face hide/show (fixes textured strips across carved rooms). Additive pipeline
and collision solids unchanged. **2026-12-14:** surface pick groups floor/ceiling clip rects to the
pre-cut plane; wall panels stay per clip rect. Actor Select prefers the largest overlapping room
cutter. Toolbar Icons / Subtract Opacity and Settings Selection opacity use horizontal scrub fields.

- Report: `docs/ACCEPTANCE_SUBTRACTIVE_FACE_CLIP.md`, `docs/ACCEPTANCE_SUBTRACTIVE.md`

### Phase 2F.7E — Persistence and Data Integrity Hardening

**Done** (2026-11-24). Strict level validation (ids, parents, cycles); atomic validated level writes;
Play/Stop restores `mapMode`/`ambient`; CompositeCommand/HistoryStack failure integrity; World Solid
exact-fit for undo; prefab duplicate instanceIds + history-safe auto-overrides.

- Units: `dataIntegrity.test.js`
- Report: `docs/ACCEPTANCE_DATA_INTEGRITY.md`

### Phase 2F.7F — Physics and Collision Hardening

**Done** (2026-11-24 / 25). Fixed 60 Hz physics with capped catch-up; brush/opening/parent-scale
collision agreement; StaticMesh boxes use asset bounds + center; grounded jump edge + stair-assist
probe (final stabilization).

- Units: `physicsCollision.test.js`, `playerGroundingStairAssist.test.js`
- Report: `docs/ACCEPTANCE_PHYSICS.md`

### Phase 2F.7G — Final Regression, Profiling and Stabilization

**Done** (2026-11-25). Full regression across additive/subtractive/convex/materials/prefabs/Play;
small/medium/large profiling; lifecycle stress (Play/Stop×50, level switches, create/delete,
materials, asset preview); CI workflow; technical baseline before 2G.

- Units: `acceptanceLevelStability.test.js` (+ Play/Stop×50 in `gameRuntimeLifecycle.test.js`)
- Harness: `public/dev/phase2f7gAcceptance.js`
- CI: `.github/workflows/ci.yml`
- Report: `docs/ACCEPTANCE_STABILIZATION.md`

### Phase 2F.7H — Independent Audit Corrections

**Done** (2026-11-25). Source-level audit fixes: subtractive carve invalidation under
incremental sync; shared GLB texture ownership; visual-epoch high-water; dispose-once;
finite transform validation; world-space parented player spawn.

- Units: `auditCorrectionsCarveEpochs.test.js`
- Report: `docs/ACCEPTANCE_AUDIT_CORRECTIONS.md`

**Phase 2F.7 complete** (including 2F.7H).

### Phase 2G prerequisite corrections

**Done** (2026-11-25). Audit defects D1 (additive carve invalidation), D2 (subtractive
complexity validation on load / save / Play) and D3 (geometry payload validation) only.
**Map generation has not started**; other audit items (carve broadphase, draw calls, floor
seams, player damping) remain open.

- Units: `geometryValidationCarve.test.js`
- Report: `docs/ACCEPTANCE_PREREQUISITES.md`

### Phase 2G subtractive scalability evaluation

**Done.** Measured solid capacity at caps 64–1024 and room counts 25–200.
Product limit raised to **512** after rendering integration. See
`docs/EVAL_SUBTRACTIVE_SCALE.md` and `docs/ACCEPTANCE_SOLID_LIMIT_512.md`.
**Do not begin map generation** until the designer directs it.

### Phase 2G subtractive rendering optimization

**Integrated.** World Solid batching and shared cutter materials are product defaults.
Picking, clipped face UVs, indexed UV double-apply, and cutter overlay z-fighting
corrected. Stairs unbatched by design. See `docs/ACCEPTANCE_SUBTRACTIVE_RENDERING.md`
and `docs/EVAL_SUBTRACTIVE_RENDERING.md`.

### Phase 2G solid limit

**Done.** `MAX_SUBTRACT_SOLIDS` raised **64 → 512**. Enforcement on load / save / edit /
Play unchanged aside from the new budget. See `docs/ACCEPTANCE_SOLID_LIMIT_512.md`.

### Dependencies

```
2F.0 → 2F.1 → 2F.2
2F.0 → 2F.1 → 2F.3
2F.0 → 2F.1 → 2F.4
2F.1–2F.4 → 2F.5 → 2F.6 → 2F.7A → … → 2F.7G → 2F.7H
```

### Out of scope for 2F

- Rule-based map generation (**Phase 2G**)
- General polygon / Blender-style modeling; concave meshes; true CSG / full BSP
- Replacing parametric construction tools
- New npm dependencies for hull building

---

## Foundation consolidation (pre-2G)

Authoritative audit: [`AUDIT_LEVEL_EDITOR_FOUNDATION.md`](./AUDIT_LEVEL_EDITOR_FOUNDATION.md).

| Pass | Goal | Status |
| --- | --- | --- |
| **C1** | Documentation reconciliation; oxlint ignore `public/vendor`; safe unused cleanup; consolidate `folderForKind`; remove dead Component `onStart`/`onUpdate`/`onStop` | **Done** — `ACCEPTANCE_CONSOLIDATION_C1.md` |
| **C2** | Architectural boundaries: M8/F2 (runtime↛editor) + F20 (core↛runtime PP) | **Done** — `ACCEPTANCE_CONSOLIDATION_C2.md` |
| **C3** | EditorContext property gestures + Set*Properties consolidation (F1 partial, F21) | **Done** — `ACCEPTANCE_CONSOLIDATION_C3.md` |
| **C4** | Geometry / collision / spatial scalability (F4, F11 clear, F14, F16–F19, F24) | **Done** — `ACCEPTANCE_CONSOLIDATION_C4.md` |
| **C5** | GPU lifecycle + performance measurement integrity (F3 measure, F8) | **Done** — `ACCEPTANCE_CONSOLIDATION_C5.md` |
| **C6** | Final Level Editor foundation acceptance (persistence, API safety, C5 gaps, 2G readiness) | **Done** — `ACCEPTANCE_CONSOLIDATION_C6.md` |
| Post-C6 | Further EditorContext domain extraction; DetailsPanel/Viewport; etc. | **Not started** — requires explicit approval |

Do **not** begin Phase 2G without approval. Foundation consolidation C1–C6 is complete.

## Phase 2G — Rule-Based Map Generation (reserved)

Reserved. Not started. Prerequisites D1–D3 and solid limit **512** are in place; true CSG remains out of scope. Do not begin until the designer directs work to start after foundation consolidation. See Phase 2F non-goals, `PHASE_2F_SPEC.md`, and the foundation audit Phase 2G readiness section.

---

## Phase 2H — OpenArt Media Integration

### Phase 2H.1A — OpenArt PoC

**Done.** Official OpenArt CLI adapter, estimate → explicit approve → generate →
staging → texture import → material. Dev-only `/api/openart`. No generation UI yet.
See `docs/ACCEPTANCE_OPENART_POC.md`.

### Phase 2H.1B — OpenArt Editor Integration

**Done.** OpenArt generation panel in Content Browser / Asset Viewer (+ optional dock).
Dynamic models/params from CLI; estimate + explicit spend approval; import texture /
create material; status persists across panel switches. See
`docs/ACCEPTANCE_OPENART_EDITOR.md`. No automatic paid generation; no other providers.

### Phase 2H.1C — AI Assets Workspace

**Done.** Consolidated AI generation under the AI Assets workspace (provider nav /
controls / results). OpenArt is the live provider; ComfyUI and Meshy are Coming Soon.
Standalone OpenArt Content Browser folder and Window dock entry removed. See
`docs/ACCEPTANCE_AI_ASSETS_WORKSPACE.md`.

### Phase 2H.1D — Concept Library and Prompt Database

**Done.** Concept Library section in AI Assets: areas (≤10 concepts), import/generate
concepts, editable metadata, reusable prompt DB, Generate Asset seeding into OpenArt.
Project-local JSON + images under `concept-library/`. OpenArt vision unsupported —
manual metadata + extension point. See `docs/ACCEPTANCE_CONCEPT_LIBRARY.md`.

### Phase 2H.1E — Project Art Library

**Done.** Evolved Concept Library into Adobe Bridge–style **Project Art Library**:
filesystem browser under `project-art/`, collections, multi-select Generation References
tray, Generate Asset Prompt (template composition; OpenArt vision still unsupported),
Send to Asset Generation handoff without auto-spend. Legacy concept-library migrates
when project-art metadata is empty. Project Art is now its **own top-level workspace**
(not an AI Assets tab); AI Assets is Asset Generation only. Floating preview supports
Select Region on any workspace. **Face Generate Texture** (face RMB → region → OpenArt
Estimate → Accept to Face) assigns an OpenArt material to the brush face. Flat surface
templates (wall / floor / ceiling / full wall) ask OpenArt to straighten leftover
perspective. **Edit Region** (2026-12-24) moves the four corner points so a crop can
follow a skewed item; a skewed quad is perspective-warped into a rectangle. Prompt
templates include Interior and
Outdoor Environment Concept plus production framing for every category; OpenArt Result
**Save to Project Art** always saves into the handoff folder or library root (legacy
Save Concept gate removed); a second Generate re-estimates so spent estimates are not
reused. See `docs/ACCEPTANCE_PROJECT_ART_LIBRARY.md` and
`docs/ACCEPTANCE_FACE_GENERATE_TEXTURE.md`.

**Folder drag (2026-12-09, designer-requested):** gallery images drop onto **Projects** tree
folders and **gallery folder tiles** (local move); Google Drive images drop onto Projects
folders to **copy** into Project Art (no folder prompt). **Reference drag (same day):** gallery
images (local or Drive) drop onto the Generation References tray and onto OpenArt / Meshy /
Tripo reference stages. **2026-12-15:** OpenArt Reference image matches Meshy (large stage at
the top of Generation Settings; Select Region; tray only when pinned). Meshy/Tripo Results
drop the greyed RMB popup — Import / Discard stay on the Results bar; Discard restores the
goblin seed. See acceptance docs above.

### Phase 2H.1F — ElevenLabs Sound Generation

**Done (code + manual generation).** AI Assets → Sound Generation → ElevenLabs
(Speech / Music / SFX / Dialogue / Speech-to-Speech / Audio Isolation) via the
official CLI; Result Preview adds waveform/trim/fade (local) and Transcribe /
Forced Align (CLI, estimate → approve). STS / Isolation source from local upload
or Sounds/. No Dialogue workspace binding / Studio embed. Generation modes
manual PASS 2026-12-04; Result-tools manual still pending. **2026-12-27:** Music
compose sends the prompt as `--json` so CLI 1.17 accepts it. See
`docs/ACCEPTANCE_ELEVENLABS_AI_ASSETS.md`.

### Phase 2H.1H — Tripo and shared import folders

**Done (code).** AI Assets → Meshes → Tripo uses the installed `tripo-cli`
(API credits; a Studio subscription does not pay the CLI). Mode lists the CLI
generation, processing, and animation tools with the full settings surface
(topology, PBR/quality, convert/decimate, rig/retarget) plus Object/Character
quality Presets (High / Medium / Low / High Quad; readable texture_prompt; no
Stylized). Separate **Tripo Studio** MCP provider uses Studio credits with Mode
parity (generate / texture / export / remesh / UV / segment / complete / rig /
retarget) and the same Preset pattern on mesh generate. Estimate, then approve,
then one generate. Result **Auto-rig…** on both providers (CLI still does free
Rig check first). Import and Save on OpenArt, Meshy, ElevenLabs, and Tripo ask
for a folder, can make a new one, and can target an AI Assets folder. A model
and its textures share one package name. Paid Tripo / Studio generate / Auto-rig
is not verified. **2026-12-11:** Tripo CLI + Studio character GLB bake consolidated
onto Meshy facing/pivot/height (`bakeTripoCharacterGlb`; idempotent wrappers);
see `ACCEPTANCE_TRIPO_MESHY_FACING.md`. **2026-12-13 / 2026-12-15:** Meshy / Tripo /
Studio Connect default Results to the tracked goblin from
`public/assets/fixtures/3d-api-seeds/` until a generate exists (0 credits). Toolbar
**Discard** restores that seed (no RMB Discard menu on the preview stage).

### Phase 2H.1G — OpenArt video + shot modes

**Done (code).** AI Assets OpenArt Mode lists text2video / image2video /
element2video / preview-shot-plan / generate-shot-video when the catalog
exposes them. CLI 0.1.1 submits only text2video + image2video (`generate video`);
other modes Estimate-only. Import to `Videos/` (`video` kind). Manual video
generate/import still pending. Local video edit tools (trim + fades, speed,
audio, join, frame → reference) added 2026-12-06 on the dev machine's ffmpeg;
the OpenArt CLI itself has no editing. See `docs/ACCEPTANCE_OPENART_VIDEO_MODES.md`.

**Image edits on OpenArt results (2026-12-06, designer-requested):** an edit strip under the result
(rotate, flip, crop to shape, resize, adjust, Edit…, Revert to Original). Both upscales moved into the Edit
Image window (2026-12-06, designer-requested): a **free local AI upscale 2× / 4×** via Real-ESRGAN on the dev
PC that replaces the working picture, and **Upscale with OpenArt (paid)…**, which only sets up a paid Image to
image run (Estimate → Generate… still decides the spend). Right-click **Edit Image** also covers textures and
Project Art images. See `docs/ACCEPTANCE_IMAGE_EDIT.md`.

**Image Editor window (2026-12-07, designer-requested):** Edit Image is now a floating, dockable window (a Level Editor dock panel) with an **Image Editor** tab in the top bar after Textures, instead of a modal dialog. The window also has **Send to OpenArt** and **Send to Meshy** (stage the edited picture in OpenArt as the Image to image reference, or in Meshy as the Image-to-3D reference; nothing is estimated or spent). **Send to Sky Works** crops the picture to a 2:1 sky panorama, saves it as a sky image, creates a new sky, and opens Sky Works. See `docs/ACCEPTANCE_IMAGE_EDIT.md`.

**Texture / Material Windows-style docking (2026-12-09, designer-requested):** Texture Editor and Material
Editor open as floating tool windows (one tab bar with min / max / close) by default; drag onto a dock strip to tab beside
the Viewport, tear off to float again. Re-open floats a docked editor (old tabbed layouts) and focuses an
already-floating one.

**Particle Editor + Emitter (2026-12-11, designer-approved; V2 2026-12-13):** floating Level dock panel (Materials-style) for
engine-neutral `particle` assets under `Particles/` (schemaVersion 2, multi-emitter, shapes, ranges, lifetime curves,
flipbook fields, seeds, local/world space). Live Points preview with the same Cam / View / Show / layout / Reset / Maximize pane chrome as Avatars and Motion Shop, draft Save/Cancel, New/Duplicate, estimate-gated NL
generate/refine. Random generate **Refine** keeps the current particle and applies the Hint. Generate, Refine, and Re-roll keep the preview camera. **Particle Emitter** actor via Environment toolbar and Asset Viewer drag; Play / `player.html`.
Quality budgets `particleMax` / `particleEmitterMax`. See `ACCEPTANCE_PARTICLE_EDITOR.md`.
**Kenney particle textures (2026-12-13):** Engine Content → Textures / Particles (`tex_particle_*`, CC0 Kenney pack; `npm run assets:kenney-particles`).
**RPicster VFX textures (2026-12-19):** 17 CC0 glows, ray bursts and flipbook sheets — single-frame sprites in Engine Content → Textures / Particles, sheets in Textures / Particles / Flipbooks (`tex_particle_rp_*`; `npm run assets:rpicster-vfx`).
**Unity Labs VFX flipbooks (2026-12-19):** 28 CC0 Unity Labs Paris sheets in Engine Content → Textures / Particles / Flipbooks / Fire, Smoke and Gas, and Combat (`tex_particle_unity_*`; `npm run assets:unity-labs-flipbooks`). Flame 02 Temperature and Flame 03 Hollow play as 16×5. Small Flame 01, Mini, and Smaller play as 15×4.
**Lensflare particle copies (2026-12-19):** 15 still copies of the Engine lensflare textures in Engine Content → Textures / Particles / Flipbooks / Magic (`tex_particle_flare_main` …). Originals stay in Engine Content → Textures for Light Works. Random Generate Emitter can pick the copies.

**Flipbook engine samples (2026-12-19):** Engine Content → Particles ships `fx_sample_floaty_flipbook` (Floaty 128, 7×7, 12 fps) and `fx_sample_star_flipbook` (Random Selection, 3×1, 1.5 fps). Each is one stationary particle.
**Unity Labs engine FX (2026-12-19):** Engine Content → Particles ships one stationary effect per Unity Labs sheet (`fx_sample_unity_*`). Random Generate Flipbook uses those sheets. The Visual FX list and Asset Viewer mark flipbook particles.
**Flipbook size (2026-12-20):** Engine Content flipbook samples and Random Generate flipbooks scale with camera distance.
**Preview pivot (2026-12-20):** Visual FX preview has a **Pivot** checkbox that shows RGB axes and a gold mark at the effect origin. The gold mark stays a small point as the camera moves closer. Off by default.
**Flipbook pivot (2026-12-20):** Flipbooks whose art stays on the bottom of every frame stand on the effect pivot. The solid base stays on the pivot as the camera moves closer. Centered sheets stay centered on the pivot.
**Visual FX OpenArt (2026-12-20):** paid **OpenArt Generate** beside offline Random generate. The **Generate** category sits at the top of the Visual FX sidebar. At the top of **Generate**, an **Emitters** dropdown and a **Flipbook** dropdown list categorized effects. Random generate and OpenArt sit below those dropdowns. Emitters fills Random generate Hint, including looping or burst wording, and an OpenArt stills prompt that asks for a lot of variations of the sprite on the sheet, with each cell a different still of the same sprite, and sets Emitter. Flipbook fills Random generate Hint, including looping or one-shot wording, and a prompt that animates that effect as one continuous game particle flipbook, and sets Flipbook. OpenArt is Emitter or Flipbook, not both. The top dropdowns set the OpenArt type. The OpenArt Prompt writes the subject once, and the job prompt does not repeat Size or Chaos language. Emitter fills a 4×4 stills sheet at 1K (`fps` 0); a larger image adds stills and uses every cell. OpenArt Emitter shows a **Sprite sheet template** box for that stills grid. OpenArt prompts ask for empty transparency and forbid a painted checkerboard. Flipbook prompts ask for one continuous animation with chaotic motion, with each frame continuing the previous frame and a clearly different silhouette. Shared Chaos motion is not flame-specific. Cluster effects such as Floating Embers ask Emitters for one small particle still and Flipbook for drifting particles with no flame body. OpenArt has no Emitter Loop box. Imported AI sheets have a plate or painted checkerboard knocked out so the art sits on transparency. Leftover blue-tinted checker squares around the art are knocked out too, and fully transparent pixels keep no plate colour. The Sprite sheet and Flipbook templates draw a transparency checkerboard, then show the imported OpenArt sheet after generate. Under the Flipbook sheet, an animation preview plays the frames. Sample particles keep the numbered grid. Playback currently shows one still per emitter, same as other fps 0 sheets. OpenArt Flipbook **cols / rows / fps** (default 8 / 8 / 12) go into the prompt, imported `meta.spriteSheet`, and playback. A **Flipbook template** box under **OpenArt Generate** shows the grid, the used cell count, and the pixel size OpenArt should draw. Gold numbers mark the cells cols / rows will use. **Display controls** starts off and turns the grid, pan, and zoom on. Cols / rows / fps are the 1K sheet; a larger image adds cells and keeps that cell size, and extra cells stay empty. That size follows Aspect ratio and Resolution, including `1k` / `2k` / `4k`. OpenArt **Greyscale** (off by default) adds greyscale language to the OpenArt prompt. OpenArt **Style** defaults to Game VFX and can add Pixel art, Realistic, Painted / illustrated, or Cartoon / stylized language to the OpenArt prompt. Estimate then confirm; assemble is undoable and does not save. Visual FX keeps the last OpenArt generate after reload only for the particle that owns that unsaved generate. A saved particle such as fireball loads from its saved file. A **Refine prompt** edits the current sheet with image-to-image after Estimate and spend confirm. If OpenArt returns a 1K picture for a 2K request that kept 64 used frames, playback uses the 8×8 grid so each frame is a whole cell. OpenArt **Chaos** runs 0–200 (default 200) and **Size** runs 0–100 (default 60). Both change the next generate or refine prompt. Chaos 200 asks for wilder motion than 120. A progress bar under **OpenArt Generate** shows Estimate and Generate waits.

**Sprite-sheet flipbooks (2026-12-19, done):** one `meta.spriteSheet` record per texture; Edit Image → Sprite Sheet (grid overlay, Detect grid, loop preview, Save sheet); Visual FX copies the grid on texture pick with Use texture grid; Random Generate has Emitter and Flipbook checkboxes, each with a Loop checkbox (Emitter Loop off is one burst; Flipbook Loop off plays the sheet once and holds the last frame): Flipbook adds stationary sheet emitters with a size range and a random grow or shrink over life, and Emitter can be turned off for flipbooks alone; the hint reads texture names, sample-style words, colours, and look or motion words, including multicolored and rainbow; Emitter and Flipbook each have a colour-palette slider and a Random checkbox; AI authoring sets flipbooks from the record. Fixed fps only — random-frame-per-particle and over-lifetime playback are not built (designer choice). See `docs/ACCEPTANCE_SPRITE_SHEETS.md`.
**Particle sample library (2026-12-13):** 60 Project Content effects in Fire / Smoke and Gas / Combat / Magic / Environment (`npm run assets:particle-samples`; second batch of 30 the same day).

**Asset Viewer click (2026-12-14, designer-requested):** single click selects / highlights for Details and
assigning; double-click opens the asset in its editor (texture → Edit Image, material → Material Editor,
particle → Particle Editor, video → Video Editor, skybox → Skybox Editor, lensflare → Lensflare Editor, level → open it, skeletal mesh → Avatars, others → preview).
Shift / Ctrl / Alt + click multi-select. (Earlier 2026-12-06 “plain click opens” behaviour superseded.)
