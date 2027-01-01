/**
 * Curated BloodBound editor/game glossary for Help → Encyclopedia…
 * Concept definitions — not a dump of hover-help control tips.
 */

/** @typedef {{
 *   id: string,
 *   term: string,
 *   category: string,
 *   body: string,
 *   seeAlso?: string[],
 *   diagram?: string,
 *   diagrams?: string[],
 * }} EncyclopediaEntry */

/** @type {readonly EncyclopediaEntry[]} */
export const ENCYCLOPEDIA_ENTRIES = Object.freeze([
  {
    id: 'actor',
    term: 'Actor',
    category: 'Editor shell',
    body: 'A placeable object in the level: brushes, lights, meshes, cells, spawns, and other components live on actors. The Outliner lists actors; Details edits the selection.',
    seeAlso: ['component', 'outliner', 'details'],
  },
  {
    id: 'additive-map',
    term: 'Additive map',
    category: 'Geometry',
    body: 'A level that starts empty. You build by placing additive brushes that contribute solid geometry. Map mode is chosen when creating the level and shown in Details → Level and the status bar.',
    seeAlso: ['subtractive-map', 'brush', 'world-solid'],
  },
  {
    id: 'subtractive-map',
    term: 'Subtractive map',
    category: 'Geometry',
    body: 'A level that starts with an invisible World Solid substrate. You carve rooms with subtract brushes; the walls you see are cut faces of that solid, not the cutter boxes themselves. Default click selects the room cutter (largest overlapping volume); Alt+click selects World Solid.',
    seeAlso: ['world-solid', 'subtract-brush', 'additive-map', 'surface'],
  },
  {
    id: 'world-solid',
    term: 'World Solid',
    category: 'Geometry',
    body: 'The locked, invisible solid that fills a subtractive map. It cannot be moved like a normal brush but still accepts materials and Face Texture (including Generate Texture…). Subtract cutters carve air out of it. Surface pick groups floor/ceiling clip rects into the pre-cut plane; wall panels stay separate when a doorway splits them.',
    seeAlso: ['subtractive-map', 'subtract-brush', 'face-generate-texture', 'surface'],
  },
  {
    id: 'brush',
    term: 'Brush',
    category: 'Geometry',
    body: 'Structural CSG volume used for architecture (box, wall, floor, ceiling, ramp, stairs, column, arch, curved wall). Additive brushes add solid; subtract brushes carve. Values use editor units.',
    seeAlso: ['subtract-brush', 'convex-brush', 'editor-units'],
  },
  {
    id: 'subtract-brush',
    term: 'Subtract brush',
    category: 'Geometry',
    body: 'A cutter volume that removes overlapping solid from additive brushes (including World Solid). Cutters are editor visuals for carving; they do not generate play-time colliders. On a carved wall, Select prefers the largest overlapping room cutter so nested doorways do not steal the click.',
    seeAlso: ['brush', 'world-solid', 'collider', 'subtractive-map'],
  },
  {
    id: 'convex-brush',
    term: 'Convex Brush',
    category: 'Geometry',
    body: 'Editable convex solid with face/edge/vertex tools. Parametric brushes can convert to Convex when you need freeform face moves, extrude, or clip.',
    seeAlso: ['brush', 'extrude-clip', 'geometry-edit'],
  },
  {
    id: 'geometry-edit',
    term: 'Geometry edit',
    category: 'Selection',
    body: 'Face, Edge, and Vertex modes for ConvexBrush selection and Move. Marquee or click picks; the Move gizmo edits the selection. Tab / Shift+Tab switch between the three modes. Parametric brushes convert first when needed.',
    seeAlso: ['convex-brush', 'surface'],
  },
  {
    id: 'extrude-clip',
    term: 'Extrude / Clip',
    category: 'Geometry',
    body: 'Face extrude grows a new prism sibling from a selected face. Clip keeps front, back, or splits a ConvexBrush with a cutting plane and preview. Enter commits; Esc cancels.',
    seeAlso: ['convex-brush', 'geometry-edit'],
  },
  {
    id: 'surface',
    term: 'Surface',
    category: 'Selection',
    body: 'A semantic face on structural geometry (wall, ramp, stair, column, arch, curved wall, brush, World Solid). Surface mode picks one face (fill tint) for per-face material and UV in Details → Selected Surface. The highlight stays on the clicked face, not every face that shares its material. On World Solid, floors and ceilings select as the whole pre-cut plane; wall panels stay one clip rect each.',
    seeAlso: ['face-material', 'align-neighbor', 'uv-edit-mode', 'material', 'world-solid'],
  },
  {
    id: 'face-material',
    term: 'Face material / UV',
    category: 'Assets',
    body: 'Optional per-surface material and UV (scale, offset, rotation) stored on the component as face maps. When empty, the actor material and actor UV apply. Identity UV preserves the authored look. Selected Surface → Reflection edits only a face material override (assign one first). Face right-click → Face Texture also offers Generate Texture… (Project Art region → OpenArt → Accept to Face).',
    seeAlso: ['surface', 'material', 'face-generate-texture', 'project-art'],
  },
  {
    id: 'face-generate-texture',
    term: 'Face Generate Texture',
    category: 'Assets',
    body: 'From a brush face context menu, arm a face, Select Region on the Project Art floating preview (any workspace), then Generate Texture to open OpenArt Asset Generation. After Estimate / approve, Accept to Face creates a material and assigns it to that face. Edit Region moves the four corner points for a skewed item; a skewed crop is perspective-warped into a rectangle. Flat wall/floor templates still ask the model to straighten leftover perspective.',
    seeAlso: ['face-material', 'project-art', 'openart', 'surface'],
  },
  {
    id: 'create-project',
    term: 'Create Project',
    category: 'Assets',
    body: 'File → Create Project… makes a new game folder with a full Engine Content kit and empty Project Content, then switches the editor onto that root. Choose the parent folder with Browse… (default projects/). File → Open Project… returns to BloodBound (default public/assets) or another created project. Use a blank project to prove the Engine/Project split; the standalone player still ships public/assets in v1.',
    seeAlso: ['content-browser', 'project-art'],
  },
  {
    id: 'project-art',
    term: 'Project Art',
    category: 'Workspaces',
    body: 'Bridge-style concept and reference library. Fullscreen shell with a tool dock. Browse folders, collections, and Drive libraries; double-click opens the image in the Image Editor, and right-click → Open Preview opens a floating preview at half the image size, with Select Region and Edit Region. Right-click the preview image for the Project Art menu unless Select Region or Edit Region is on. More than one preview can stay open; opening the same image again raises that window. Hand off crops or full images to AI Assets / OpenArt or Meshy without auto-spend. Right-click → Send to Whiteboard places a card on the open board. OpenArt Result → Save to Project Art writes new images into the handoff folder or library root. Whiteboard mesh-result thumbs land under AI Assets / Mesh Thumbs. Avatars, Motion Shop, and Movie Works can float over this shell.',
    seeAlso: ['openart', 'whiteboard', 'face-generate-texture', 'content-browser', 'create-project'],
  },
  {
    id: 'whiteboard',
    term: 'Whiteboard',
    category: 'Workspaces',
    body: 'Top-bar work board / mindmap (nav label Whiteboard; boards save as Project Content/Canvases/). Fullscreen shell with a tool dock. Arrange Project Art, textures, stickies, labels, frames, and connectors. Avatars, Motion Shop, Movie Works, Image Editor, Materials, Textures, and Visual FX float or dock beside the board. Toolbar AI places a prompt node (For / API / Mode / Generate on the card). Object List Generate uses OpenAI / Local AI; Sheet runs OpenArt on the board; Tripo / Meshy preview meshes first, then Save meshes imports only that node’s previews. Mesh thumbs stay connected for layout but are not generation references. Send to Whiteboard appears on image right-click menus.',
    seeAlso: ['whiteboard-ai-node', 'project-art', 'openart', 'local-ai'],
  },
  {
    id: 'whiteboard-ai-node',
    term: 'Whiteboard AI node',
    category: 'Workspaces',
    body: 'Prompt card on the Whiteboard. For stays the full purpose list. Object List: Generate expands via OpenAI / Local AI (Generate = spend confirm), checklist + Sheet for OpenArt on-board, or switch API to Tripo / Meshy for Whole sheet / Each checked 3D (Meshy = Whole sheet only). Previews sit on the board until Save meshes; thumbs go to Project Art Mesh Thumbs and are marked so they never feed as references. Wizard hands Brief + linked images to Room / Prop / Character without spending.',
    seeAlso: ['whiteboard', 'openart', 'local-ai', 'project-art'],
  },
  {
    id: 'openart',
    term: 'OpenArt / Asset Generation',
    category: 'Workspaces',
    body: 'AI Assets workspace provider for image and video generation via the OpenArt CLI. Generation Settings opens with a Meshy-style Reference image stage at the top (drop / Import Image… / Select Region; optional in text modes — attaching a reference switches to Image to image). Estimate then approve spend; Import Texture / Create Material / Accept to Face / Save to Project Art for images, or Import to Videos for text2video/image2video. Element-to-video and shot-plan modes Estimate-only until CLI can select them. A video result also gets free local edit tools (trim with fades, speed, remove/replace audio, join another Videos/ clip, grab a frame as an image-to-video reference) run by ffmpeg on this PC; Revert to Original undoes them. Prompt templates (Interior/Outdoor Environment Concept, textures, props, Character, …) Compose production framing into the editable Prompt; Generate uses that Prompt (plus tiling checkboxes). The Room / Location wizard seeds Environment Concept prompts here without spending. Whiteboard Object List → Sheet runs the same estimate → approve path on the board. Style language such as Gothic mansion wording lives in the Prompt text or transferred Project Art prompts — not as a hidden Outdoor template default. A second Generate re-estimates so spent estimates are never reused.',
    seeAlso: ['project-art', 'whiteboard', 'whiteboard-ai-node', 'face-generate-texture', 'material', 'elevenlabs'],
  },
  {
    id: 'elevenlabs',
    term: 'ElevenLabs / Sound Generation',
    category: 'Workspaces',
    body: 'AI Assets provider for speech, music, SFX, dialogue, speech-to-speech, and audio isolation via the ElevenLabs CLI. Estimate then approve proxy credits; Import copies staging audio into Sounds/. Result Preview (right pane) is split into Preview, Trim, Transcript & Align, and Import panels: free local trim/fade to WAV, paid Transcribe and Forced Align tools on the staging clip, then Import to Sounds. Optional settings (Duration, Prompt influence, Seed, and the Advanced voice settings) are scrub fields that start unset: they show a dim number and send nothing until you change them, and the × puts one back to unset.',
    seeAlso: ['openart', 'content-browser', 'project-art'],
  },
  {
    id: 'video-editor',
    term: 'Movie Works / Timeline',
    category: 'Workspaces',
    body: 'A Premiere-style multi-track timeline for cutting Videos/ and Sounds/ clips. Opens from the Movie Works tab as a floating window over Level Editor, Project Art, AI Assets, or Whiteboard, and can dock into that shell. Tools: Selection, Track Select Forward, Ripple, Rolling, Razor, Slip, Slide, Hand, Zoom, plus Insert, Overwrite, Lift, Extract, In/Out marks, markers, snapping and track mute/solo/lock. The Inspector sets speed, volume, opacity, fades and Cross Dissolve / Dip to Black transitions. Speed, volume, opacity, and transition length are slider rows with the value, Undo, Copy, and Lock. Fades and sequence size stay scrub fields, one Undo step per drag or typed value. A sequence saves as plain JSON in Timelines/ (it never edits the source clips). Export mp4 renders a new clip into Videos/ with the ffmpeg on this PC (winget install Gyan.FFmpeg); the Program monitor is only an approximate preview, the export is the real result. Right-click a video or timeline asset → Open in Movie Works.',
    seeAlso: ['openart', 'elevenlabs', 'content-browser'],
  },
  {
    id: 'characters-workspace',
    term: 'Avatars',
    category: 'Workspaces',
    body: 'Body and Play controller authoring. Opens from the Avatars tab as a floating window over Level Editor, Project Art, AI Assets, or Whiteboard, and can dock into that shell. Controllers on the bar at the top of the window load the PlayerPawn hierarchy and collision; skeletal Characters are selected in Details. Show lists Rig, Weights (bone influence colors), Grid snap, Orbit, Sky, Camera, and Measuring. View chip sets Wireframe. Controllers stay on the bar. Inspector Preview IK (Plant feet / hands / look-at with horizontal strength sliders) is editor-preview only — not on the bar. Rig check (Test/Idle, Wave, Look, Run) validates bones without authored clips. Edit ragdoll fine-tunes body presets and joint limits on the main preview. Motion prompting and the clip library live in Motion Shop. Material maps under the preview start collapsed.',
    seeAlso: ['animation-workspace', 'preview-ik', 'show-weights', 'measuring-rig', 'character-scale', 'skeleton-spec'],
  },
  {
    id: 'animation-workspace',
    term: 'Motion Shop',
    category: 'Workspaces',
    body: 'Motion library for skeletal characters. Opens from the Motion Shop tab as a floating window over Level Editor, Project Art, AI Assets, or Whiteboard, and can dock into that shell. Left clip list, center preview + Animation Editor, right inspector (side panels full height). Resizable editor under the preview (play / scrub / loop, Duplicate / Save as / Rename, Trim / Recommend / Match ends / Speed / Reverse / Strip root, with Stop + Okay to clear or bake marks). Text-to-Motion (Meshy) retargets onto the Target character; if that character has no Meshy rig task (e.g. Tripo-only), Motion Shop offers Meshy Auto-rig… to create a real task id and update the character. Add to library stores tracks only under public/animations/. Show lists Rig, Weights, Grid, Orbit, Sky, and Measuring (Preview IK lives in the inspector). View chip sets Wireframe. Preview remaps Mixamo clip names onto Tripo-native bones and rescales positions; Spec = Mixamo still binds cleanest. Target can be Character or Weapon. Weapon clips record part keys at the playhead.',
    seeAlso: ['characters-workspace', 'animation-editor', 'preview-ik', 'show-weights', 'skeleton-spec', 'measuring-rig'],
  },
  {
    id: 'preview-ik',
    term: 'Preview IK',
    category: 'Workspaces',
    body: 'Avatars and Motion Shop inspector section (not the Measuring Rig bar). Optional editor-preview CCD after each clip frame: Plant feet (strength + floor offset, Left/Right), Plant hands (strength, Left/Right reach), Look at camera (strength toward the orbit camera). Stacked blocks with horizontal sliders; each strength slider is enabled only while its checkbox is on. Uses Object3D IK targets so skinning/clips keep playing. Session-shared; not in the standalone player yet.',
    seeAlso: ['characters-workspace', 'animation-workspace', 'measuring-rig'],
  },
  {
    id: 'animation-editor',
    term: 'Animation Editor',
    category: 'Workspaces',
    body: 'Center column under the Motion Shop preview (Library left, Inspector right stay full height). Clip-level tools: play / pause / stop / step / scrub / loop; Duplicate, Save as, Rename; grouped Set In / Out + Recommend, Blend + Match ends, Speed / Reverse / Strip root; Stop clears marks, Okay bakes In–Out (edits overwrite the saved clip after confirm). Blend window and Speed rate are scrub fields (not range sliders). Drag In/Out flags on the scrubber. Match ends morphs Out toward In over the Blend window. With marks set, Recommend frame-matches nearby poses; with none, it uses Hips speed then pose-matches (marks only until Okay). Loop seam grades pose match at 0↔end or In↔Out (Good / Fair / Poor). Drag the split bar above it to resize. Selecting a library clip starts playback from the beginning. Weapon clips record, replace, and delete part keys at the playhead; Save writes the draft.',
    seeAlso: ['animation-workspace', 'characters-workspace', 'number-fields'],
  },
  {
    id: 'show-weights',
    term: 'Show Weights / Wireframe',
    category: 'Workspaces',
    body: 'Avatars and Motion Shop Show rows. Show Weights paints a multi-bone skin-weight heat map on the skinned mesh (each bone a hue, blended by influence). Wireframe is the View chip on the display. Both can be on together for colored weight edges. Weights off by default and remembered. Not on Meshy / Tripo.',
    seeAlso: ['characters-workspace', 'animation-workspace', 'measuring-rig'],
  },
  {
    id: 'measuring-rig',
    term: 'Measuring rig',
    category: 'Workspaces',
    body: 'Show → Measuring on every 3D display shows height marks: Adult / Teenager / Child eye lines (Edit → Settings → Character heights; defaults 1.6 / 1.5 / 1.2 m), and wall module 3.0 m. Feet stay on the grid; Age marks are where eyes should sit. Shared across Level, Avatars, Motion Shop, Sky Works, Visual FX, Materials, and the other 3D previews.',
    seeAlso: ['character-scale', 'building-set', 'characters-workspace', 'animation-workspace'],
  },
  {
    id: 'skeleton-spec',
    term: 'Skeleton spec / Mixamo',
    category: 'Workspaces',
    body: 'Bone naming used by Tripo Auto-rig (Results bar and Mode settings). Mixamo matches Meshy Animation library clip names. Tripo native uses different names; Motion Shop preview remaps Mixamo tracks and rescales cm-style positions onto meter bones, but rest-pose axes still differ — prefer Spec = Mixamo for clean library playback. Avatars and Motion Shop inspectors show the detected rig (Mixamo / Tripo native / Other).',
    seeAlso: ['animation-workspace', 'characters-workspace', 'character-scale'],
  },
  {
    id: 'material-maps-strip',
    term: 'Material maps (preview)',
    category: 'Workspaces',
    body: 'Collapsible strip of albedo, normal, roughness, metallic, specular, AO, and emission from the loaded mesh. Collapsed by default on Meshy / Tripo Results (above Staging) and under Avatars / Motion Shop previews. Packed metal-rough maps are split into channels. Empty slots were not authored on that mesh. Click a present map to inspect. Scroll sideways when the strip is wider than the panel.',
    seeAlso: ['material', 'characters-workspace', 'animation-workspace'],
  },
  {
    id: 'edit-image',
    term: 'Edit Image',
    category: 'Workspaces',
    body: 'Right-click a texture (Content Browser / Asset Viewer), a Project Art image, or an OpenArt image result and choose Edit Image. It opens in the Image Editor window: a floating tool window by default (Edit → Settings → Open floating windows already tabbed on opens a dock tab beside the Viewport instead), or open from Level → Open Image Works (from another workspace it switches to the Level Editor first). Opening with nothing selected loads the Engine Content Verify Checker. Rotate, flip, crop (free or locked to 1:1, 4:3, 16:9, 2:1 for skies and more), resize, and adjust brightness, contrast and saturation, all in the browser: free, no OpenArt credits, no ffmpeg. Select Region lets you drag a box on the picture to set the crop, a pixel grid (8 to 256) can be shown and the crop snapped to it, and the preview zooms with the mouse wheel and pans by dragging. For textures and Project Art images the original is never changed: Save as New Texture adds an "(edited)" texture to the Content Browser; Save to Project Art adds an "(edited)" image to the library. On an OpenArt result, the same tools sit in a strip under the preview; Apply to Result replaces the staged picture, and Revert to Original brings back what OpenArt made. Upscaling is in the Edit Image window (Edit… on the strip, or right-click Edit Image), in its Upscale section: Upscale (AI, free) enlarges the picture 2× or 4× with Real-ESRGAN on this PC and keeps it as the picture you keep editing, and Upscale with OpenArt (paid)… sends the picture to OpenArt and only fills in the controls until you press Estimate and Generate…. Width and Height are scrub fields: drag sideways or click to type. Brightness, Contrast, and Saturation are slider rows with the value, Undo, Copy, and Lock; double-click an Adjust label to reset it. Sections fold like Details, with Collapse All. The Prompt section shows the Original prompt when known. Reverse prompt writes a generation prompt from the current picture with OpenAI or a local vision model (the click is the spend confirm). Send to OpenArt and Send to Meshy stage the picture in OpenArt (as the Image to image reference) or in Meshy (as the Image-to-3D reference), carry the Reverse or Original prompt when one is present, and spend nothing: you still press Estimate, then Generate… there. Send to Sky Works crops the picture to a 2:1 sky panorama, creates a new sky, and opens Sky Works. Save as New Texture, Save to Project Art and the Send buttons also work on a picture you have not changed.',
    seeAlso: ['openart', 'project-art', 'content-browser'],
  },
  {
    id: 'align-neighbor',
    term: 'Align to Neighbor',
    category: 'Selection',
    body: 'Toolbar Align mode for matching UV of coplanar Brush faces to a reference neighbor without world projection. Rejects incompatible face pairs; edits target faceUVs only.',
    seeAlso: ['surface', 'face-material', 'uv-edit-mode'],
  },
  {
    id: 'snapping-helper',
    term: 'Snap',
    category: 'Selection',
    body: 'Toolbar Snap helper: nearby vertices highlight, a click on a selected actor sets a temporary pivot, and a second click translates the selection so those vertices meet. Shift duplicates then snaps the copies. W/E/R move, rotate, and scale around the temporary pivot. 2D mode ignores the axis perpendicular to the view. The temporary pivot is editor UI only and does not write contentOffset. Align stays UV-only.',
    seeAlso: ['align-neighbor', 'pivot'],
  },
  {
    id: 'uv-edit-mode',
    term: 'UV Edit Mode',
    category: 'Selection',
    body: 'Toolbar UV (key U). Click a face to put the UV widget on it. Drag the face to slide its texture under the cursor, or drag the widget handles: axis arrows scroll, the ring rotates, the centre handle scales. T scrolls (W is free-fly, so it is not used), E rotates and R scales the texture about the face centre (Tab / Shift+Tab step through Scroll, Rotate and Scale), and the transform gizmo is hidden. While UV is on, the viewport Face | Object switch chooses whether a gesture edits the clicked face (its per-surface UV) or every selected object (actor-level UV). Steps follow the toolbar snap fields: scroll by Grid size, rotate by Rot, scale by Scale. Arrow keys nudge one step, Shift+arrow a tenth, and with Snap off every arrow is a tenth. Each drag or key press is one undo step.',
    seeAlso: ['face-material', 'surface', 'align-neighbor'],
  },
  {
    id: 'cell',
    term: 'Folder (Outliner)',
    category: 'Editor shell',
    body: 'An empty organizational root in the Outliner (UI label Folder; saved component type is still Cell). Parent brushes, meshes, and lights under it to move, hide, or select the group together. Right-click a Folder to select its hierarchy (or choose Select Hierarchy), then Duplicate / Delete / Focus the whole group. Independent of authoring layers. Not the future modular environment Cell from the Cell Editor.',
    seeAlso: ['actor', 'authoring-layer', 'outliner'],
  },
  {
    id: 'prefab',
    term: 'Prefab',
    category: 'Assets',
    body: 'A reusable actor hierarchy saved as a Content Browser asset. Place instances, record overrides, revert/apply, update from source, or unpack. Prefabs use the same engine-neutral actor/component JSON as levels.',
    seeAlso: ['actor', 'content-browser', 'component'],
  },
  {
    id: 'component',
    term: 'Component',
    category: 'Editor shell',
    body: 'Typed data on an actor (Transform, Brush, Light, StaticMesh, …). Schema fields serialize to JSON; runtime adapters draw and simulate them. Components stay engine-neutral in saved data.',
    seeAlso: ['actor', 'schema-version'],
  },
  {
    id: 'editor-units',
    term: 'Editor units (eu)',
    category: 'Units',
    body: 'Authoring length unit in the editor. 100 editor units = 1 meter. Conversion to engine meters happens only at the runtime boundary. Grid sizes and transforms are in eu.',
    seeAlso: ['grid-snap', 'measure', 'metrics', 'building-set', 'texture-tile'],
  },
  {
    id: 'grid-snap',
    term: 'Grid snap',
    category: 'Units',
    body: 'Placement and gizmo moves snap to the grid. Structural brushes snap by edges/faces; props, lights, and meshes by pivot. The snap icon beside the Grid button and Show → Grid snap start on. The Grid icon shows or hides the construction grid. [ / ] cycle size; Shift+G toggles snap; Alt while dragging uses fine 1-unit move snap.',
    seeAlso: ['editor-units', 'pivot', 'metrics', 'building-set'],
  },
  {
    id: 'metrics',
    term: 'Scale overview',
    category: 'Metrics',
    body: '100 editor units (eu) = 1 meter. The default grid cell is 25 eu (0.25 m), so four cells equal one meter. A default wall is 300 eu tall (3 m, twelve cells). One texture tile covers 100 eu (1 m, four cells). Target texel density is ~2048 px/m (one 2048² map per meter tile). Default door openings are 220 eu high (2.2 m). Think in meters or grid cells when sizing rooms and materials.',
    seeAlso: ['building-set', 'editor-units', 'grid-snap', 'wall-module', 'floor-ceiling', 'openings-metrics', 'character-scale', 'eye-height', 'texture-tile', 'texel-density', 'texture-sizes'],
  },
  {
    id: 'building-set',
    term: 'Building set',
    category: 'Metrics',
    body: 'Standard kit sizes for rooms and props. Wall / story height 300 eu (3 m, twelve grid cells). Wall, floor, and ceiling thickness 20 eu (0.2 m). Door opening 100×220 eu (1×2.2 m); window 100×120 eu with sill at 100 eu (1 m). Eye / camera 160 eu (1.6 m). Character Age presets are eye lines: Adult 1.60 m, Teenager 1.50 m, Child 1.20 m (Meshy / Tripo scale eyes to the mark; editable in Edit → Settings). One UV texture tile = 100 eu (1 m = four cells). Use this card when sizing architecture so textures and characters stay on the same scale.',
    diagram: 'building-set',
    diagrams: ['building-set', 'texture-tile', 'texel-density'],
    seeAlso: ['metrics', 'wall-module', 'floor-ceiling', 'openings-metrics', 'character-scale', 'texture-tile', 'texel-density', 'eye-height'],
  },
  {
    id: 'wall-module',
    term: 'Wall / room height',
    category: 'Metrics',
    body: 'Default structural height is 300 eu (3 m). Walls, ceilings, columns, stairs, and ramps use that module so a full story lands on twelve default grid cells. Default wall thickness is 20 eu (0.2 m). Door openings default to 100×220 eu (1 m × 2.2 m).',
    seeAlso: ['building-set', 'metrics', 'floor-ceiling', 'brush', 'eye-height', 'openings-metrics'],
  },
  {
    id: 'floor-ceiling',
    term: 'Floor / ceiling slab',
    category: 'Metrics',
    body: 'Floor and ceiling brushes default to 20 eu (0.2 m) thickness—the same as wall thickness. Floors sit on the construction plane. Ceiling underside sits at wall-module height (300 eu / 3 m) above that plane so a standard wall meets it flush. Footprint is free on the grid; thickness is the construction constant.',
    seeAlso: ['building-set', 'wall-module', 'metrics', 'brush'],
  },
  {
    id: 'openings-metrics',
    term: 'Door / window openings',
    category: 'Metrics',
    body: 'Parametric holes on wall brushes. Default door: 100×220 eu (1×2.2 m), bottom at the wall base. Default window: 100×120 eu (1×1.2 m), bottom (sill) at 100 eu (1 m). Width and height snap to the grid; openings cannot overlap and stay clamped inside the wall. Arched profiles (Roman / Gothic) raise the opening height by the arch rise.',
    seeAlso: ['building-set', 'wall-module', 'brush', 'metrics'],
  },
  {
    id: 'character-scale',
    term: 'Character / player scale',
    category: 'Metrics',
    body: 'Play camera (eye height) defaults to 160 eu (1.6 m) on Player Spawn—chest-to-head under a 3 m wall. Player capsule radius defaults to 30 eu (0.3 m). Authored Character Age presets on Meshy / Tripo are eye lines: Adult 1.60 m, Teenager 1.50 m, Child 1.20 m (Edit → Settings → Character heights); import scales so eyes hit that mark. Use Play eye height for first-person framing and the Age eye lines when placing props.',
    seeAlso: ['eye-height', 'building-set', 'player-spawn', 'metrics', 'openings-metrics'],
  },
  {
    id: 'eye-height',
    term: 'Eye / camera height',
    category: 'Metrics',
    body: 'In Play and the standalone player, the camera sits at the Player Spawn eye height. Default is 160 eu (1.6 m)—about chest-to-head height under a 300 eu wall. Edit eye height on the spawn in Details. Distinct from authored character body height (Adult / Teenager / Child Age presets).',
    seeAlso: ['character-scale', 'metrics', 'player-spawn', 'wall-module', 'building-set'],
  },
  {
    id: 'texture-tile',
    term: 'Texture tile vs grid',
    category: 'Metrics',
    body: 'At default density, one UV tile equals 100 eu (1 m)—four default grid cells. Face size in eu ÷ 100 is how many tiles fit across that face (a 300 eu wall face spans three vertical repeats). Pair with a 2048² map for the target ~2048 px/m. Actor, face, and material UV scale/offset/rotation still apply on top of that density.',
    diagram: 'texture-tile',
    seeAlso: ['building-set', 'metrics', 'editor-units', 'texel-density', 'texture-sizes', 'face-material', 'material'],
  },
  {
    id: 'texel-density',
    term: 'Texel density / resolution',
    category: 'Metrics',
    body: 'Structural contract: one 2048×2048 texture covers one UV tile (100 eu / 1 m), so target density is ~2048 pixels per meter (px/m). Density ≈ map pixels ÷ meters covered by one tile—a 1024² map on that tile is ~1024 px/m. Do not stretch one map across a full wall module (300 eu / 3 m); that drops a 2048² map to ~683 px/m. Prefer tiling or UV scale. Brick/ashlar module size belongs in the texture pixels or material uvScale, not in the 1 m density tile.',
    diagram: 'texel-density',
    seeAlso: ['texture-sizes', 'texture-tile', 'metrics', 'building-set', 'material', 'face-material'],
  },
  {
    id: 'texture-sizes',
    term: 'Recommended texture sizes',
    category: 'Metrics',
    body: 'For one UV tile (100 eu / 1 m): 2048×2048 is the recommended default (~2048 px/m). 1024×1024 is half density (~1024 px/m)—lighter VRAM for drafts or secondary surfaces. 4096×4096 is optional hero detail (~4096 px/m on that same tile) at higher GPU cost. Prefer square power-of-two maps that tile; keep the 1 m tile and use UV scale/repeat for larger walls instead of baking a single map to wall height (300 eu).',
    seeAlso: ['texel-density', 'texture-tile', 'material', 'metrics', 'building-set'],
  },
  {
    id: 'pivot',
    term: 'Pivot',
    category: 'Selection',
    body: 'The local origin used for transform, snap, and placement. Pivot edit mode and presets move the pivot of the selected actor in the open level without moving world geometry. Other actors and the mesh asset stay unchanged. Props snap by pivot; brushes by edges.',
    seeAlso: ['grid-snap', 'static-mesh'],
  },
  {
    id: 'measure',
    term: 'Measure',
    category: 'Units',
    body: 'Middle-mouse drag in the perspective viewport measures a distance. Display unit (eu / meters / etc.) comes from Edit → Settings. Shift+MMB pans instead.',
    seeAlso: ['editor-units'],
  },
  {
    id: 'player-spawn',
    term: 'Player Spawn',
    category: 'Editor shell',
    body: 'Marks where the player starts in Play and in the standalone player. Details show eye height and move speed. Levels should include a spawn for playable tests.',
    seeAlso: ['play-stop', 'standalone-player', 'eye-height', 'character-scale'],
  },
  {
    id: 'light',
    term: 'Light',
    category: 'Lighting',
    body: 'Placeable light actor (point, spot, directional, ambient, hemisphere, rect area). Type-specific fields, shadows, helpers, and lensflare live under Details → Light. Distinct from World Ambient fill in World Settings.',
    seeAlso: ['world-settings', 'environment-actor', 'lensflare-asset', 'lensflare-spread', 'flare-viewport'],
  },
  {
    id: 'lensflare-asset',
    term: 'Lensflare asset',
    category: 'Assets',
    body: 'Named Content Browser stack under Lensflares/. Each element has texture/shape, color, size, distance, opacity, falloff, and enable. Authored in the Lensflare Editor float (preview left; Library / Identity / Elements / Apply right — same Materials / Skybox tool-window path). Size, Distance, Opacity, Falloff, Smooth, and Spread are slider rows with the value, Undo, Copy, and Lock. Generate… bakes procedural soft sprites (white RGB + alpha) with a Smooth blur; Import adds tagged textures. Soft preset uses a tight main core and faint ghosts. Apply to selected lights, Load preset… in Details, or drag from Asset Viewer onto a light. Elements and Spread bake onto the light for Play. At runtime, flares hide when a wall sits between the camera and the light; orthographic panes hide them entirely.',
    seeAlso: ['light', 'lensflare-spread', 'content-browser', 'flare-viewport', 'game-view', 'number-fields'],
  },
  {
    id: 'local-ai',
    term: 'Local AI',
    category: 'Editor shell',
    body: 'Edit → Settings → Local AI: Ollama on this machine (official installer only; no bundled weights). Shared provider/model for Ask and AI Authoring. Local chat is $0; Generate / Refine runs on click with no second OK dialog. Pull still asks before downloading a model. Prefer a real local model tag — cloud ids like gpt-4o-mini are cleared when you switch to Ollama.',
    seeAlso: ['ai-authoring', 'particle-system'],
  },
  {
    id: 'ai-authoring',
    term: 'AI Authoring',
    category: 'Editor shell',
    body: 'Shared Collapsible on Particles, Materials, World Settings, Content rename, Avatars, Motion Shop, and Level Details. Provider + model + tall prompt; Generate / Refine apply on success (Ctrl+Z undoes). Parse failures show the raw reply. Validated JSON or command plans only — no freeform code. Particles also keep an offline Random generate path and a separate paid OpenArt Generate path.',
    seeAlso: ['local-ai', 'particle-system'],
  },
  {
    id: 'particle-system',
    term: 'Particle system',
    category: 'Assets',
    body: 'Named Content Browser asset under Particles/ that describes emission, motion, color/size over lifetime, and render settings. Authored in the floating Particle Editor: Generate (offline Random generate, or paid OpenArt Generate after Estimate and confirm), AI Authoring (model), Identity, and an emitter list. Place in a level with Environment → Particle Emitter or by dragging the asset thumbnail into the viewport; Play and player.html run the spray.',
    seeAlso: ['content-browser', 'material', 'particle-emitter', 'ai-authoring', 'local-ai'],
  },
  {
    id: 'particle-emitter',
    term: 'Particle Emitter',
    category: 'Actors',
    body: 'Placeable actor that plays a Particle system asset at its transform. Creation toolbar (Environment) or Asset Viewer drag. Details picks which Particles/ asset to play.',
    seeAlso: ['particle-system', 'content-browser'],
  },
  {
    id: 'lensflare-spread',
    term: 'Lensflare spread',
    category: 'Lighting',
    body: 'Scales how far secondary flare sprites sit along the light→camera axis (0–3). Authored on the Lensflare asset (Identity → Spread scrub) and baked as lensflareSpread on the light; adjustable in Details → Light → Lensflare.',
    seeAlso: ['lensflare-asset', 'light', 'flare-viewport', 'number-fields'],
  },
  {
    id: 'flare-viewport',
    term: 'Flare (viewport Show)',
    category: 'Editor shell',
    body: 'Show → Flare on the Level viewport. Toggles lensflare preview for that pane only. On by default in perspective; off in orthographic (flares are perspective-only). When on, flares that have a clear line of sight still hide if a wall or ceiling blocks the light. Play always shows authored flares regardless of the Show row.',
    seeAlso: ['lensflare-asset', 'light', 'play-stop', 'game-view'],
  },
  {
    id: 'viewport-show',
    term: 'Show (viewport)',
    category: 'Editor shell',
    body: 'Each Level viewport has a Show chip next to View. It is the Unreal-style list of per-pane flags: Lights, Player Start, Characters, Particles, Environment handles, Folders, Subtract fill, Subtract edges, Collision, Selection bounds, plus Grid, Grid snap, Game View, Fog, Flare, Post Processing, and Measuring. Collision draws the static Rapier shapes Play uses. A static mesh also needs Details → Show collision helper. Light icon size and subtract fill opacity live in Edit → Settings → Viewport.',
    seeAlso: ['game-view', 'light', 'flare-viewport'],
  },
  {
    id: 'game-view',
    term: 'Game View',
    category: 'Editor shell',
    body: 'Each viewport has Game View (Show → Game View, shortcut G on the active pane) that hides editor helpers while you keep editing (Unreal-style). It does not move the camera or enter Play. Selection stays: the transform gizmo, selection bounds, object tint, and selected-face tint remain. The construction grid stays as the Grid button left it. Toggle again to show helpers. Edit → Settings → Game View chooses what G hides. Shift+G toggles grid snap instead. Move / rotate / scale actors with W / E / R.',
    seeAlso: ['viewport-show', 'flare-viewport', 'light', 'play-stop'],
  },
  {
    id: 'environment-actor',
    term: 'Environment actor',
    category: 'Lighting',
    body: 'Placeable environmental object (water, Mirror, Refractor, Decal, Billboard, Sky, Reflection Probe, and related props). Complements World Settings scene background, fog, HDRI, and post-processing. Reflection Probes feed material environment lighting; a Planar Reflector actor bound to a floor or wall face gives it live character reflections without a Mirror or post-processing.',
    seeAlso: ['world-settings', 'light', 'ssr', 'material'],
  },
  {
    id: 'world-settings',
    term: 'World Settings',
    category: 'Lighting',
    body: 'Level-authored scene look in the Details panel World Settings tab: ambient fill, background, environment map, fog, atmosphere, renderer, and post-processing (SSR is optional). Planar Reflector actors give surfaces live character reflections without PP. Saved with the map for edit and Play.',
    seeAlso: ['light', 'material', 'ssr', 'play-stop'],
  },
  {
    id: 'ssr',
    term: 'SSR',
    category: 'Lighting',
    body: 'Optional screen-space reflections in World Settings → Post Processing. Floors that should show characters use a Planar Reflector actor (no PP). SSR can still help other glossy meshes; off-screen and behind-camera objects are not reflected. Use a Mirror actor for true opaque mirrors; Reflection Probes remain for local IBL chrome.',
    seeAlso: ['world-settings', 'material', 'environment-actor'],
  },
  {
    id: 'static-mesh',
    term: 'Static Mesh',
    category: 'Assets',
    body: 'Actor that instances a mesh asset from the Content Browser. Supports materials, collision shapes, LOD, and rendering flags in Details. Distinct from procedural Primitive Mesh props.',
    seeAlso: ['primitive-mesh', 'content-browser', 'collider'],
  },
  {
    id: 'primitive-mesh',
    term: 'Primitive Mesh',
    category: 'Assets',
    body: 'Native/procedural prop mesh from the creation toolbox (sphere, torus, extrude, lathe, tube, text, …). Used for props; structural architecture stays on brushes.',
    seeAlso: ['brush', 'static-mesh', 'creation-toolbox'],
  },
  {
    id: 'collider',
    term: 'Collider',
    category: 'Geometry',
    body: 'Physics collision shape used in Play and the standalone player (box, convex hull, slope, steps, or mesh collider types). Subtract brushes do not generate colliders. Authored separately from visuals when needed.',
    seeAlso: ['brush', 'static-mesh', 'play-stop'],
  },
  {
    id: 'material',
    term: 'Material',
    category: 'Assets',
    body: 'Project material asset (PBR maps, shading). Env Map Intensity sets how much it samples the environment map and Reflection Probes. Live character reflections on a floor, wall, ceiling or ramp come from a Planar Reflector actor bound to that surface, not from the material. Optional SSR adds screen-space reflections on glossy meshes. Assign from Content Browser / Asset Viewer onto actors or surfaces. Edit Reflection on the asset in the Material Editor, or on a face after assigning a surface material in Selected Surface. The Materials workspace edits drafts with Save/Cancel; level Undo does not rewrite material JSON.',
    seeAlso: ['face-material', 'content-browser', 'asset-viewer', 'texel-density', 'texture-sizes', 'world-settings'],
  },
  {
    id: 'content-browser',
    term: 'Content Browser',
    category: 'Assets',
    body: 'Folder tree of the active project’s assets (default public/assets/; File → Create/Open Project can switch to projects/<name>/assets). Project Content vs Engine Content roots; create / rename / move / delete update disk. Category section headers, Collapse All, multi-select, and Icon Color. Drag a folder’s middle to nest under it, or its top/bottom edge to place beside. Pair with Asset Viewer for the selected folder’s assets.',
    seeAlso: ['asset-viewer', 'category', 'prefab', 'skybox', 'create-project'],
  },
  {
    id: 'asset-viewer',
    term: 'Asset Viewer',
    category: 'Assets',
    body: 'Grid/list of assets in the current Content Browser folder. Its sub-folders show first as folder tiles; double-click one (or press Enter) to open it, or drag it onto a Content Browser folder to move it. Single-click an asset to select it (Details / assigning); double-click opens its editor (pictures → Edit Image, videos and timelines → Movie Works, Skyboxes → Skybox Editor float with a globe icon, materials → Material Editor, skeletal meshes → Avatars, the rest a preview). Shift, Ctrl or Alt+click multi-select. Right-click for Rename…, Duplicate, Move To Folder (moves the file on disk), Navigate to Asset Folder, and Open in Explorer. You can also drag a tile onto a Content Browser folder to move it. Levels use Rename Level… / Delete Level… instead.',
    seeAlso: ['content-browser', 'static-mesh', 'material', 'skybox', 'details'],
  },
  {
    id: 'skybox',
    term: 'Skybox',
    category: 'Assets',
    body: 'Content Browser asset under Skyboxes/: optional HDR or sky-image texture, color, rotation, exposure, lights, and an optional sky scene for distant content behind the level. Edited in the Skybox Editor float (Preview + sidebar). Its sky scene is edited inside Sky Works with a hierarchy panel and viewport, while the Level editor stays on the game map. Drag a Skybox or sky image onto Preview to set the draft look; drag a mesh, prefab, or particle FX onto Preview to place it in the sky scene. A level may hold one Skybox actor that overrides World Settings.',
    seeAlso: ['content-browser', 'asset-viewer', 'world-settings'],
  },
  {
    id: 'outliner',
    term: 'Scene Outliner',
    category: 'Editor shell',
    body: 'Hierarchical list of level actors. Select, hide/lock, reparent by drag, filter by name or authoring layer, and use Category headers for list-order grouping. Collapse All folds categories and parents. Right-click a Folder to select its whole hierarchy for group operations.',
    seeAlso: ['actor', 'cell', 'category', 'authoring-layer'],
  },
  {
    id: 'details',
    term: 'Details',
    category: 'Editor shell',
    body: 'Inspects and edits the current selection (transform, brush, materials, lights, …). Selecting an actor or asset brings the Details tab forward. World Settings stays on its own tab until something is selected. Collapse All / Expand All in the header folds sections for the selected actor (Expand All opens roots only).',
    seeAlso: ['actor', 'world-settings', 'surface'],
  },
  {
    id: 'category',
    term: 'Category',
    category: 'Editor shell',
    body: 'Section header chrome in the Outliner or Content Browser for list-order grouping. Categories are not hierarchy/path parents; actors and folders stay under their real parents. Collapse All folds every expandable section.',
    seeAlso: ['outliner', 'content-browser'],
  },
  {
    id: 'authoring-layer',
    term: 'Authoring layer',
    category: 'Editor shell',
    body: 'Membership in a hierarchical layer (Architecture, Props, Lighting, …) for visibility and filtering. Independent of parenting, Cells, and Prefabs. New actors use the Active layer from the Layers panel (Level toolbar Layers button left of Grid, or Window → Show Layers).',
    seeAlso: ['cell', 'outliner'],
  },
  {
    id: 'creation-toolbox',
    term: 'Creation toolbox',
    category: 'Editor shell',
    body: 'Dockable toolbox on the Viewport for placing brushes, primitives, lights, environment, gameplay actors, and recent Prefabs / Assets. Docks flush to a viewport edge or floats; Esc closes an open category.',
    seeAlso: ['brush', 'primitive-mesh', 'prefab'],
  },
  {
    id: 'hover-help',
    term: 'Hover Help',
    category: 'Editor shell',
    body: 'When enabled (Help → Show Hover Help), pausing on a control shows a tip with description and shortcut when available. Separate from the Encyclopedia concept glossary and from Academy lessons.',
    seeAlso: ['encyclopedia', 'academy', 'keyboard-shortcuts', 'notice-dialogs'],
  },
  {
    id: 'notice-dialogs',
    term: 'Notice dialogs',
    category: 'Editor shell',
    body: 'Important status messages can open a Notice dialog as well as updating the status bar. Edit → Settings → Appearance → Show notice dialogs turns that off so notices stay on the status bar only. Confirm, spend-approval, and prompt dialogs are unchanged.',
    seeAlso: ['hover-help', 'encyclopedia', 'openart'],
  },
  {
    id: 'encyclopedia',
    term: 'Encyclopedia',
    category: 'Editor shell',
    body: 'Help → Encyclopedia… opens this searchable glossary of BloodBound terms. Entries explain concepts; Hover Help explains individual controls; Academy teaches with lessons and tours.',
    seeAlso: ['hover-help', 'academy', 'keyboard-shortcuts', 'notice-dialogs'],
  },
  {
    id: 'keyboard-shortcuts',
    term: 'Keyboard Shortcuts',
    category: 'Editor shell',
    body: 'Help → Keyboard Shortcuts… lists hotkeys for edit, transform, geometry, grid, camera bookmarks, Play, Content Browser, Outliner, sticky notes, and Checklist.',
    seeAlso: ['hover-help', 'camera-bookmark'],
  },
  {
    id: 'academy',
    term: 'Academy',
    category: 'Editor shell',
    body: 'Floating lesson catalog (Help → Academy…). Lessons and optional Tour walk features on practice levels. Educational chrome — not level data. Distinct from Hover Help tips and the Encyclopedia glossary.',
    seeAlso: ['hover-help', 'encyclopedia'],
  },
  {
    id: 'play-stop',
    term: 'Play / Stop',
    category: 'Editor shell',
    body: 'Play snapshots the level and runs gameplay in the editor viewport. Stop restores the authored snapshot so Play edits cannot dirty the level. Save is blocked during Play.',
    seeAlso: ['standalone-player', 'player-spawn', 'history'],
  },
  {
    id: 'standalone-player',
    term: 'Standalone player',
    category: 'Editor shell',
    body: 'player.html runs a finished level with the shared runtime and no editor. Proof that the game can ship without the editor. With no query it loads Game Settings → Starting Map from /assets/game-settings.json. Optional override: /player.html?level=<name>. Level → Launch Game opens the same URL in a game-only window. Tools → Package Game writes a shippable folder. Double-click Play.bat in that folder to play without the editor.',
    seeAlso: ['play-stop', 'player-spawn'],
  },
  {
    id: 'history',
    term: 'History / Undo',
    category: 'Editor shell',
    body: 'Every authored edit goes through HistoryStack as an undoable command addressed by actor id. Play/Stop uses a separate snapshot. Material drafts use their own Save/Cancel stack in the Materials workspace.',
    seeAlso: ['play-stop', 'material'],
  },
  {
    id: 'number-fields',
    term: 'Number fields (scrub)',
    category: 'Editor shell',
    body: 'Numeric settings are scrub fields. Drag the number sideways to change it (the field keeps it inside its limits), or click it without dragging to type a value; Enter finishes typing. In panels with Undo, one drag or typed value is one Undo step and Esc drops the change. Bounded authoring numbers use a slider row: slider, value, Undo, Copy, and Lock. The value box still scrubs. Some optional settings (ElevenLabs Duration, Stability and others) start unset: they show a dim number and a "default" label, send nothing until you change them, and the × puts them back to unset. Compact toolbars and open sizes stay scrub fields (Animation Blend and Speed; Image Editor Width and Height; Movie Works fades and sequence size; Level toolbar Icons and Subtract Opacity; Edit → Settings → Selection opacity). View controls such as the Image Editor zoom and Preview IK strength stay sliders because they are not settings of the thing being edited.',
    seeAlso: ['history', 'details', 'edit-image', 'lensflare-asset', 'animation-editor'],
  },
  {
    id: 'camera-bookmark',
    term: 'Camera bookmark',
    category: 'Editor shell',
    body: 'Numbered view slots on the level: Ctrl+1–9 stores the active pane camera; 1–9 recalls. Saved in level JSON. Not used in Play or the standalone player.',
    seeAlso: ['keyboard-shortcuts', 'play-stop'],
  },
  {
    id: 'schema-version',
    term: 'Schema version',
    category: 'Editor shell',
    body: 'Level and asset JSON carry schemaVersion. Load validates and migrates when needed. Saved data stays engine-neutral so content can move to another engine later.',
    seeAlso: ['component', 'prefab'],
  },
]);

const BY_ID = new Map(ENCYCLOPEDIA_ENTRIES.map((e) => [e.id, e]));

/** @returns {readonly EncyclopediaEntry[]} */
export function listEncyclopediaTerms() {
  return ENCYCLOPEDIA_ENTRIES;
}

/** @param {string} id */
export function getEncyclopediaTerm(id) {
  return BY_ID.get(id) || null;
}

/**
 * Filter terms by query against term, category, and body (case-insensitive).
 * @param {string} query
 * @param {readonly EncyclopediaEntry[]} [entries]
 * @returns {EncyclopediaEntry[]}
 */
export function filterEncyclopediaTerms(query, entries = ENCYCLOPEDIA_ENTRIES) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((e) => (
    e.term.toLowerCase().includes(q)
    || e.category.toLowerCase().includes(q)
    || e.body.toLowerCase().includes(q)
    || e.id.toLowerCase().includes(q)
  ));
}

/**
 * Group filtered terms by category, preserving category order from the catalog.
 * @param {readonly EncyclopediaEntry[]} entries
 * @returns {{ category: string, terms: EncyclopediaEntry[] }[]}
 */
export function groupEncyclopediaByCategory(entries) {
  const order = [];
  const map = new Map();
  for (const e of entries) {
    if (!map.has(e.category)) {
      map.set(e.category, []);
      order.push(e.category);
    }
    map.get(e.category).push(e);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.term.localeCompare(b.term));
  }
  return order.map((category) => ({ category, terms: map.get(category) }));
}

/** Validate seeAlso ids resolve (for tests / hygiene). */
export function listBrokenEncyclopediaSeeAlso() {
  const broken = [];
  for (const e of ENCYCLOPEDIA_ENTRIES) {
    for (const id of e.seeAlso || []) {
      if (!BY_ID.has(id)) broken.push({ from: e.id, seeAlso: id });
    }
  }
  return broken;
}
