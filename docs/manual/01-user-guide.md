# 1. User guide

Grid Works (formerly Jedi-T) is a browser-based game-production suite (Three.js + Rapier + React). BloodBound is the first game made with it; the tool itself is the product. Units: **100 editor units = 1 meter**.

## 1.1 Shell

- **Menubar:** File, Edit, Level, View, Window, Help. The **Grid Works** logo appears at the upper right, before the active project / level name.
- **Workspace tabs:** Level Editor, Characters, Animation, Movie Works, Project Art, AI Assets, Whiteboard. Placeholder tabs sit at the end: World Map, Visual Scripting, Dialogue, UI Editor. After Level Editor, a **Tools** cluster opens Materials, Textures, Image Works, Visual FX, Sky Works, and Lensflare as editor windows (they can also sit in a workspace tool dock).
- **Hover help:** Control-level tips only (fields, buttons, checkboxes). Panels, docks, tabs, and section chrome do not show hover cards. Help → Encyclopedia… is the concept glossary. Help → Keyboard Shortcuts lists live hotkeys.
- **Layouts:** Dockview panels; named layouts; UI scale in Edit → Settings.
- **Cascade:** Window → Cascade stacks the open floating windows on the current workspace so each title bar stays visible.
- **Floating windows:** Undocked editor windows open centered and large, with the dock still visible around them. Maximize fills the workspace; restore returns the previous size. Panel tabs sit on the strip as raised tabs; the selected tab is lighter.
- **Local AI:** Edit → Settings → **Local AI** detects Ollama, sets the default provider and model for Ask and **AI Authoring** panels (Particles, Materials, World Settings, Content rename, Characters, Animation, Level Details). Local chat is $0; clicking **Generate** / **Refine** runs the call (no second OK popup). Use a real local model tag with Ollama — not a leftover cloud id. Pull downloads models only after you confirm. Official installer: [OllamaSetup.exe](https://ollama.com/download/OllamaSetup.exe). When Local AI / AI Authoring shows Offline, a Download link opens that installer. Dialogue / UI Authoring wait until those workspaces exist.

**Placeholders (not live):** World Map, Visual Scripting, Dialogue, UI Editor — reserved panels with no fabricated tools; Level Editor and the other live tabs remain the authoring surfaces.

## 1.2 Level Editor

Build rooms with brushes (box, wall, floor, ceiling, ramp, stairs, column, arch, curved wall), convex brushes, subtract cutters, lights, meshes, and Player Spawn.

- **Toolbar:** Save, Undo/Redo, Select, Surface, Align, UV Edit, Geometry Face/Edge/Vertex, Pivot Edit, Move/Rotate/Scale, grid/snap, Play.
- **Game View (`G`):** Hides light icons, the construction grid, and other editor helpers (Unreal-style). Selection stays — gizmo, bounds, object tint, and selected-face tint remain so you can keep editing. Press `G` again to restore helpers. `Shift+G` toggles grid snap.
- **Outliner:** Actor hierarchy; folders; categories; hide/lock.
- **Details:** Selection properties, materials, collision, face UV, Selected Surface.
- **Content Browser / Asset Viewer:** Disk-mirrored Project Content and Engine Content under `public/assets` (or a Create Project root).
- **Layers:** Floating Layers panel for authoring layers. Open it from the **Layers** button on the Level Editor toolbar, or Window → Show Layers.
- **Play:** Windowed playtest with First / Third / Isometric controllers from World Settings → Play / Camera.

See figures in Part 2 for overview, quad viewport, Play, Layers, pivot, and materials.

### Find References and safe deletes

Right-click any asset in the Content Browser (texture, mesh, material, material instance, prefab, particle, lens flare, skybox, controller, level) and choose **Find References…**. The same item is in the Characters and Animation workspaces. The window lists, for that asset:

- **Used by:** every asset or level that uses it, how many places (a material on 40 walls is one asset in 40 places), and which field (Material, Face material, Normal map, ...). Click a name to jump to its folder.
- **Uses:** what the asset itself needs (a material's maps, a level's meshes, materials, skybox, characters).
- **Missing:** references to assets that no longer exist.
- A note when the asset is **unused**, and a warning if an **Engine Content** asset depends on **Project Content**.

The list is read from the files on disk each time, so it is right after a save, rename, duplicate, move or project switch. If the open level has unsaved changes, those count. Deleting a level, a character or an animation first tells you what still uses it (for example "Hall is used by Game Settings"). Deleting or renaming the level that is the **Starting Map** now updates Game Settings automatically (renamed: it follows; deleted: the Starting Map is cleared). Characters and animations are shared by every project, so an asset that points at a mesh from another project shows that mesh as missing.

Command line: `npm run assets:deps` prints dangling references and Engine → Project dependencies (must stay empty for Engine independence); `-- --unused` lists Project Content nothing uses; `-- --closure <level>` lists every file a level needs (the basis for packaging a game); `-- --who <assetId>` shows one asset. Shared hall materials / acceptance meshes that Engine levels need live under Engine Content (same asset ids); Project levels may still reference them.

![Find References window](./images/12-find-references.png)

![Delete warning listing what still uses a level](./images/13-delete-warning.png)

### Surface selection

Use the toolbar **Surface** tool (Esc returns to Select) to pick structural faces — brush, ramp, stair, column, arch, curved wall, or **World Solid** on a subtractive map.

- The viewport shows a **fill tint** on each selected face. Faces that share the same material are not all highlighted.
- **Shift+click** adds or removes faces from the selection (Ctrl+move orbits the camera, so Ctrl is not used for face multi-select). Right-click any face in that set for **Assign Material** / **Assign UV** (and Face Texture scale / fit / reset) on **all** selected faces; Get Material / Get UV / Edit Material still use the clicked face.
- **Details → Selected Surface** lists the primary (last-clicked) face id, surface material, face UV, and (when a surface material is set) **Reflection**.
- Assign a per-face material in Selected Surface, or drag a material from the Asset Viewer onto the face. Empty surface material inherits the actor material. Right-click a face for **Get Material** / **Assign Material** and **Get UV** / **Assign UV** (session clipboard: get on one face, assign on another or on the multi-select set).
- On **World Solid**, floors and ceilings select as the whole pre-cut plane (clip rects grouped). Wall panels stay separate when a doorway splits them.
- **Align** matches face UVs between neighboring coplanar brushes; **UV Edit** (`U`) scrolls / rotates / scales textures by eye.

### Subtractive maps

- File → **New Level → Subtractive** starts with a locked **World Solid**. Subtract brushes carve rooms.
- **Select** on a carved wall picks the **room cutter** (largest overlapping volume), not whole-level World Solid. Nested doorways do not steal room-wall clicks. **Alt+click** selects World Solid. Toolbar **Subtract** / **Edges** / **Opacity** (horizontal scrub) control the cutter fill visual only.
- **Edit → Settings → Viewport → Selection opacity** is a horizontal scrub (percent) for selection tint strength.

### Materials and Reflection

- Open **Materials** from the top bar (or Level menu) to edit a project material asset: shading model, maps, and the **Reflection** category (Env Map Intensity, Roughness, Metalness).
- **Starter materials:** Engine Content → Materials holds ready-made starting points (untextured, tuned for the studio lighting): metals (steel, brushed steel, gold, copper, aluminium, iron), plastic and rubber, fabric and leather, car paint, iridescent, frosted glass, jade, crystal, concrete, brick, tile, painted wall, emissive neon and water, plus the older Standard / Metal / Glass / Clearcoat / Sheen / Toon / Matcap / Basic set. Duplicate one or make an instance of it, then add a texture set. Glass, crystal and water thumbnails look dark because they are transparent over a dark thumbnail background. `mat_verify_wall` is also in the Materials root. The other texture and UV test materials live in the **Test Fixtures** subfolder.
- **Material instances:** a material can inherit from a standalone parent and override only some fields. In the Material Editor, **New Instance** creates one from the open material, and **Convert to Instance...** turns an existing material into one: pick the parent, check the list of fields that would become overrides, then confirm. An instance shows an overrides list; **Reset** puts one field back to the parent and **Reset all to parent** clears them. Everything not listed follows the parent, so editing the parent changes every instance that has not overridden that field. An instance always uses its parent's shading model. The parent must be a normal material, not another instance. If the parent is missing, the instance shows default values and a warning. Instances share textures but still draw one material each, so they save authoring time, not frame time. In the Content Browser, right-click a material and choose **Create Material Instance**.
- **Env Map Intensity** sets how much the material samples the environment map and nearby **Reflection Probes** (0 = none). There is no per-material Reflective switch any more; assets that had it off load with intensity 0 and look the same.
- **Live character reflections on a surface** come from a **Planar Reflector** Environment actor bound to that face. Do not place or align it by hand: pick the **Planar Reflector** tool and click a face, or use **Selected Surface → Reflect this surface**. Floors, ramps, ceilings and walls all work because the plane comes from the face. Its Details fields are Enabled, Target, Surface, Mix, Resolution, Update every N frames and Cull distance. Old levels convert automatically on load (status bar message, Undo reverts; also Level → Convert Reflective Floors to Planar Reflectors…). Optional **SSR** (World Settings → Post Processing + viewport PP chip) helps other glossy meshes whose roughness is under Max Roughness. A new Planar Reflector is parented under the actor it reflects on (it shows under the floor in the Scene Outliner, and Delete, hide and moving the floor affect it too); older ones keep whatever parent they had. Use a **Mirror** Environment actor only for true opaque planar mirrors.
- A **Reflection Probe** captures a local cube map once (default **Once**) and has a **Recapture** button in Details: press it after you move lights or props. **Realtime** re-captures continuously (six scene renders per capture, only one probe captures per frame), so use it sparingly.
- **Exposure and tone mapping** are set once, in World Settings → Renderer. They apply the same with or without Post Processing; Post Processing no longer has its own exposure or tone mapping controls.
- **Render quality** (Level → Rendering Settings…) lists what the four presets, Low, Medium, High and Ultra, cap: pixel ratio, shadow map size, planar reflectors, screen-space reflections, realtime probe captures and anti-aliasing. A preset only lowers what the renderer spends; the level keeps its authored values. **Preview quality** there sets the editor viewport and Play (Auto is Ultra while editing, High in Play); the **Quality** button in the top bar next to Record is the same setting. The game's own default is **Level → Game Settings → Default Quality**, which Launch Game and the standalone player use; the player URL also accepts `?quality=low|medium|high|ultra`.
- From **Selected Surface**, Reflection controls appear only after you set a **surface material** override. That edits the face material asset — not the actor material on every other face. To change the whole brush, use the actor Material field or the Material Editor.

### Particles

- Open **Particles** from the top bar (or Level menu) for the floating Particle Editor. Assets live under **Project Content → Particles** (sample categories: Fire, Smoke and Gas, Combat, Magic, Environment). Engine Content → **Particles** holds the flipbook samples. The particle list adds **· Flipbook** when an effect plays a sprite sheet and the name does not already say Flipbook.
- The preview toolbar has a **Pivot** checkbox. Turn it on to see RGB axes and a gold mark at the effect origin. The gold mark stays a small point as you move closer. It starts off and is not saved with the effect. A flipbook whose art sits on the bottom of the frame stands on that pivot, including when the camera is close. A centered sheet stays centered on the pivot.
- An effect can have **several emitters**. Each has its own shape, speed/lifetime ranges, lifetime curves (size / color / opacity / velocity), texture, optional flipbook grid, and local or world simulation space. Seed makes the spray reproducible.
- Engine Content → **Textures → Particles** holds Kenney CC0 sprites (`tex_particle_*`) for the Texture picker. Flipbook sheets sit under **Textures → Particles → Flipbooks**: RPicster sheets in the Flipbooks folder, and Unity Labs sheets in **Fire**, **Smoke and Gas**, and **Combat**. Flame 02 Temperature and Flame 03 Hollow are 16×5 sheets. Small Flame 01, Mini, and Smaller are 15×4 sheets. **Magic** holds still copies of the lensflare textures for particle emitters. The original lensflare textures stay in **Textures** for Light Works.
- **AI Authoring** (shared panel) uses Edit → Settings → **Local AI** / OpenAI provider + model. The prompt box is tall and resizable. **Generate** / **Refine** run on click (status shows cost; local is $0 / Local) and **apply on success** (Ctrl+Z undoes). Parse failures show the raw model reply. Particle replies are validated JSON (not code).
- **Generate** is the first collapsible category in the Visual FX sidebar, above AI Authoring. At the top of **Generate**, an **Emitters** dropdown and a **Flipbook** dropdown list categorized effects. **Random generate** and **OpenArt** sit below those dropdowns. **Emitters** fills Random generate Hint, including looping or burst wording, and an OpenArt prompt that asks for a lot of still variations of that sprite on the sheet, and sets Emitter. Cluster effects such as Floating Embers ask for one small particle still. **Flipbook** fills Random generate Hint, including looping or one-shot wording, and a prompt that animates that effect as one continuous game particle flipbook, and sets Flipbook. Cluster flipbooks ask for drifting particles. Floating Embers, Metal Sparks, and Falling Ash forbid a flame, campfire, or fire body. Shared Chaos motion talks about shape change, not flame tongues. OpenArt uses Emitter or Flipbook, not both. OpenArt has no Emitter Loop box. OpenArt prompts ask for empty transparency and forbid a painted checkerboard. Flipbook prompts ask for one continuous animation with chaotic motion, with each frame continuing the previous frame and a clearly different silhouette. Imported AI sheets have a plate or painted checkerboard knocked out so the art sits on transparency. Leftover tinted checker squares around the art are knocked out too, and fully transparent pixels keep no plate colour. Random generate has its own text box and **What to generate** Emitter / Flipbook / Loop / colour rows. OpenArt has its own Prompt. The top dropdowns set OpenArt Emitter or Flipbook. OpenArt then shows one type row with Flipbook Loop when Flipbook is selected, the colour bar, and Keep colours. Those boxes choose the next generate; they do not edit the open particle. Random generate can check Emitter and Flipbook together. Random generate keeps a **Random** colour checkbox. OpenArt uses **Keep colours**. While that checkbox is on, the colour bar stays grey. OpenArt also has a **Chaos** slider (0–200, default 200) and a **Size** slider (0–100, default 60). Chaos sets how sharply neighboring frames or stills differ. 200 asks for wilder motion than 120. Size sets how large the effect is drawn inside each cell. Moving a slider updates an unedited preset prompt. Estimate again after moving a slider. OpenArt also has a **Greyscale** checkbox (off by default). On, the OpenArt prompt asks for greyscale white and grey art with no colour. OpenArt also has a **Style** dropdown next to Greyscale. **Game VFX** is the default and keeps the current look. **Pixel art**, **Realistic**, **Painted / illustrated**, and **Cartoon / stylized** add that look to the OpenArt prompt. Changing Style updates an unedited preset prompt. Style is not saved on the particle. Estimate again after changing Style. OpenArt Flipbook has **Flipbook cols / rows / fps** (default 8 / 8 / 12). Under **OpenArt Generate**, a **Flipbook template** box shows the grid on a transparency checkerboard, the used cell count, and the pixel size OpenArt should draw. After generate, that box shows the generated flipbook sheet, and an animation preview under it plays the frames. **Display controls** starts off: the generated sheet shows the picture without the grid, pan, or zoom. Turn it on for the numbered grid, gold numbers, left-drag pan, and mouse-wheel zoom. With no generated sheet, the empty numbered grid stays visible. Default 8×8 at 1:1 1K is 64 cells on 1024×1024. Cols / rows / fps are the 1K sheet. A larger image adds cells and keeps that cell size, so 2K is 16×16 with 64 used cells at the same fps. Extra cells stay empty. The size follows Aspect ratio and Resolution, including models that list `1k` / `2k` / `4k`. Set those before Estimate so the drawn sheet and playback match. OpenArt Emitter fills a 4×4 stills sheet of random sprite variations; a larger image adds more stills. Under **OpenArt Generate**, Emitter shows a **Sprite sheet template** box for that stills grid on the same transparency checkerboard, with the same **Display controls** button. A note beside **OpenArt Generate** repeats the current type. Random generate **Hint** is optional and stays offline — Generate / Re-roll with Kenney textures. **OpenArt Prompt** is required. Pick Model / Aspect ratio / Resolution (defaults nano-banana-2, 1:1, 1K), click **Estimate**, then **OpenArt Generate** and confirm the spend. A progress bar under **OpenArt Generate** shows the wait. Import does not create a material. The draft updates in place and is not saved until you click Save. Visual FX keeps that last OpenArt generate after reload only for the particle that owns that unsaved generate. A saved particle such as fireball loads from its saved file. If OpenArt returns a 1K picture for a 2K Flipbook request that kept 64 used frames, playback uses the 8×8 grid so each frame is a whole cell. When an OpenArt sheet is on the draft, a **Refine prompt** appears under the OpenArt Prompt. Fill it, click **Estimate**, then **OpenArt Generate** and confirm the spend to edit that sheet. Leave Refine prompt empty to generate a new sheet. After a generate, each layer shows as a row in the Emitters list (name, on/off, Spray or Flipbook). Click a row to edit the grouped emitter settings. AI Authoring **Prompt** is a separate local/chat LLM path and does not draw pictures.
- Random generate details: The hint reads texture names, sample-style words, colours, and look or motion words such as big, slow, or falling. A colour word such as red tints the spray. `multicolored` or `rainbow` uses several hues. A named sprite such as Smoke 04 uses that texture. Rain uses Circle 01. **Emitter** is on by default and adds spray layers from the particle sprites, including the lensflare copies in Flipbooks → Magic. **Loop** beside Emitter (on by default) keeps the spray going; turn it off for one burst. Each of Emitter and Flipbook has a colour-palette slider and a **Random** checkbox (on by default). Leave Random on to use the hint or a random family colour. Slide through the palette to turn Random off and use that colour without typing a colour in the prompt. Check **Flipbook** to add stationary sprite-sheet emitters from the shipped sheets, including the Unity Labs sheets, with a size range and a random grow or shrink over life. Those flipbooks scale with camera distance. **Loop** beside Flipbook (on by default) repeats the sheet; turn it off to play once and hold the last frame. Uncheck **Emitter** to generate flipbooks alone. **Refine** keeps the current particle and Loop, and applies the Hint to it. An empty Hint lightly varies size, speed, and life, and keeps the textures. **Re-roll** replaces the whole effect. No model required. Undo still works on the draft.
- Place a **Particle Emitter** from Environment on the creation toolbar, or drag a Particles thumbnail into the viewport. Playback matches edit, Play, and Launch Game. Render quality presets clamp how many particles and emitter layers draw.

## 1.3 Characters

Owns **body and Play controllers**, not motion prompting.

- **Controller** dropdown on the Measuring Rig bar loads PlayerPawn hierarchy + collision (default First Person).
- **Character** dropdown in Details picks a skeletal character (skinned / Auto-rigged mesh only).
- **Bar overlays:** Show Rig, Show Weights, Wireframe, Sky, Camera view, Measuring rig, Controllers, grid/snap, World/Local. Preview camera matches Level (RMB look, Ctrl+orbit, MMB pan, ViewHelper). Inspector **Preview IK** (not the bar): Plant feet / hands / look-at with horizontal strength sliders.
- **Inspector:** Collision, Play / Camera, Mesh, Preview, Rig check (Test/Idle, Wave, Look, Run), Settings (height), Ragdoll (Test ragdoll Aim mode arms the session and picks the hit bone; Force / Apply / Reset; Sim length = settle wait before Auto reset).
- **Material maps** under the preview start collapsed.

Create characters from Meshy / Tripo after Auto-rig → Import Model → Create Character (name prompt).

## 1.4 Animation

Owns **motion**: Text-to-Motion, clip library, preview on a Target character, and the bottom **Animation Editor**.

- **Layout:** Left library | center preview + Animation Editor | right inspector. Side panels stay full height; the editor sits under the preview.
- **Bar:** Show Rig, Show Weights, Wireframe, Show Grid, World/Local, Measuring rig (no Sky / Snap on this bar).
- **Preview camera:** Same as Level perspective — **RMB** look, **LMB+RMB** strafe / up-down, **Ctrl+move** orbit, **MMB** pan, wheel zoom, **WASD/QE** after clicking the preview; corner **ViewHelper** axes (click to snap). LMB does not orbit.
- **Library:** Engine-neutral clip JSON under `public/animations/` (tracks only). Categories + RMB menus.
- **Text to Motion:** Paid Meshy flow; Estimate → approve; Add to library extracts tracks. If the target character has no Meshy rig task id (e.g. Tripo-only), use **Meshy Auto-rig…** in Text to Motion first (paid; imports Meshy-rigged mesh and stores the real task id).
- **Animation Editor:** Play / pause / stop / step / scrub / Loop; Duplicate, Save as, Rename; grouped tools — Set In / Out (or drag flags) → Recommend → Match ends; Speed + Apply / Reverse / Strip root; **Stop** clears marks, **Okay** bakes In–Out (edits confirm then overwrite the saved clip; Recommend only sets marks). **Blend** and **Speed** are scrub fields (drag the number sideways, or click to type) — not range sliders. Match ends morphs Out toward In over the Blend window and adds frames there for a stronger morph (In stays put). Speed bakes the rate into track times when you click Apply. With In and Out set, Play stays in that range (Loop wraps In→Out), and **Save as / Duplicate** crop the new clip to that region. Stop (clear marks) first for a full-clip copy. Scrubber shows loop-end ticks when Loop is on, In/Out marks, and a Loop seam Good/Fair/Poor score (0↔end or In↔Out). Selecting a library clip starts playback from 0. No keyframe timeline yet.
- **Preview IK:** Own inspector section (not the bar) — stacked blocks: Plant feet, Plant hands, Look at camera. Each has a horizontal strength slider (enabled when checked); feet also get L/R and Floor offset. Optional CCD while clips play. Editor only — not in the player yet.
- **Rig readout:** Mixamo / Tripo native / Other from bone names. Preview remaps Mixamo clip names onto Tripo-native bones and rescales positions; Spec = Mixamo still binds cleanest.

## 1.5 AI Assets

Providers: **OpenArt** (images/video), **Meshy** and **Tripo** (meshes), **ElevenLabs** (sound). ComfyUI is marked Soon.

- Always **Estimate → approve spend** before Generate.
- Import lands in Project Content via the shared folder dialog.
- Meshy / Tripo: Category Character unlocks Pose, **Character Age** (Adult / Teenager / Child), and **Height (m)**. Age scales the Results preview so eyes sit on the Measuring rig marks (Edit → Settings can override the Adult / Teenager / Child eye heights). A typed Height wins until you change Age, Category, or Preset. Tripo Results has Skeleton spec next to Auto-rig (default Mixamo).
- Viewport Fog / Flare / PP chips are per pane; Fog off in an ortho pane hides fog without rebuilding the scene. **Mist** is authored in World Settings → Fog & Atmosphere and always previews when enabled. **Flare** toggles lensflare preview for that pane (perspective only; Play always shows authored flares).
- OpenArt: **Reference image** stage at the top of Generation Settings (drop / Import Image… / Select Region — same pattern as Meshy); prompt templates; tiling checkboxes; Import Texture / Create Material / Save to Project Art / Accept to Face.
- Meshy / Tripo Results: **Import Model** and **Discard** are on the Results bar under the preview (no right-click menu on the 3D stage). Discard restores the default goblin.
- If Image Editor or another tool tab covers Generation Settings, click **AI Assets** again to bring it forward.

## 1.6 Whiteboard

Work board / mindmap (top-bar **Whiteboard**). Boards save under **Canvases/**. Image Editor / Materials / Textures / Particles can float or dock beside the board without leaving the workspace.

- **Board:** pan (Hand / middle mouse), zoom (wheel), Select / Sticky / Label / Frame / Connect; **Board** color is saved with the canvas. Drag Project Art thumbs onto the board; double-click an image to open Image Editor in the tool dock.
- **Send to Whiteboard:** right-click an image (Project Art, Content Browser textures, OpenArt results) to place a card and open Whiteboard.
- **AI node** (toolbar **AI**): For / API / Mode / prompt / Link image / Wizard / Generate live on the card. **For** keeps the full purpose list when linking or switching API.
- **Object List:** **Generate** expands the list with OpenAI / Local AI (Generate = spend confirm; linked images need OpenAI vision). Check items, then **Sheet** for OpenArt on the board (progress meter; saves to Project Art / AI Assets). Switch **API** to Tripo or Meshy for 3D.
- **Tripo / Meshy:** **3D** scope **Whole sheet** (linked image → one mesh) or **Each checked** (Tripo only; one mesh per checked Object List item). Generate shows orbit previews on the board plus Project Art mesh thumbs (`AI Assets/Mesh Thumbs`) connected for layout — thumbs are **not** used as generation references. **Save meshes** folder-picks and imports only that node’s session previews into Project Content.
- **Wizard:** opens Room / Prop / Character with Brief + linked images (no spend).

## 1.7 Project Art, Skybox, Lensflare, Video Editor

- **Project Art:** Concept/reference library; float preview; Select Region; handoff to OpenArt / Meshy; **Send to Whiteboard**; mesh-result thumbs under AI Assets / Mesh Thumbs.
- **Skybox:** Skybox assets; World Settings sky; Download HDRI (Poly Haven / ambientCG); Convert to HDR.
- **Lensflare:** Named stacks under **Lensflares/** (Soft, Bright, Star, Sci-Fi, …). Author in the Lensflare Editor float (top-bar tool button after Skybox; preview left; Library / Identity / Elements / Apply right). **Spread**, **Smooth**, Size, Distance, Opacity, and Falloff are scrub fields. **Generate…** bakes a procedural shape + Smooth blur into a soft PNG; Import adds your own texture. **Apply** to selected lights, **Load preset…** in Details, or drag a library asset onto a light. Soft discs use white RGB + alpha textures; a light with lensflare on shows a **starburst** world icon instead of the bulb. Flares hide in orthographic panes. When a wall or ceiling sits between the camera and the light, the whole flare is hidden (camera→light ray — soft sprites do not depth-test, so they would otherwise draw through geometry). The viewport **Flare** chip toggles preview per pane; Play always shows authored flares.
- **Video Editor:** Multi-track timelines in `Timelines/`; ffmpeg Export mp4 → `Videos/`.

## 1.8 Standalone player

`player.html?level=<name>` runs a finished level with the shared runtime and **no editor**. Anything the game needs at play time must work there.

## 1.9 Help and Academy

- Hover over individual controls for tips (when Help → Show Hover Help is on).
- Edit → Settings → Appearance → **Show notice dialogs**: off keeps Notice popups on the status bar only (Confirm / spend / prompt dialogs still appear).
- Help → Encyclopedia… for concepts (Surface, Face material / UV, Material, Building set, Character scale, Skeleton spec, Animation Editor, Lensflare asset, Whiteboard, Whiteboard AI node, Number fields (scrub), …). Numeric settings use scrub fields (drag sideways or click to type); view controls such as zoom stay sliders.
- **Rendering acceptance level:** open `acceptance-rendering` (Engine Content → Levels) to see every reflection and material path side by side: eight material spheres (matte stone, polished wood and two wood material instances, rough and polished metal, glossy marble, glass), a polished floor with a Planar Reflector, a Mirror, two Once probes, one light of each type, the studio HDRI, SSR, two characters and five camera bookmarks (1 to 5). Press Play and walk around: the moving subject is the player. Switch the quality preset to see what each preset drops. Details are in `docs/ACCEPTANCE_RENDERING.md`; the design is in `docs/RENDERING_ARCHITECTURE.md`.
- Academy: **Surfaces & Align**, **Materials**, and **Material Shading Models** cover face paint, Selected Surface Reflection, and Planar Reflector / SSR behavior.
- Academy tutorials highlight quiet targets; they are not hover cards.
