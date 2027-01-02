/**
 * Central hover-help definitions for the BloodBound editor.
 * Keys are stable ids referenced via data-bb-help / HoverHelpTarget.
 */

import { ANIMATION_HELP } from './animationHelp.js';
import { ASK_CHATGPT_HELP } from './askChatgptHelp.js';
import { CANVAS_HELP } from './canvasHelp.js';
import { CHARACTERS_HELP } from './charactersHelp.js';
import { EDITOR_HELPERS_HELP } from './editorHelpersHelp.js';
import { MODULE_HELP } from './helpModules.js';
import { LENSFLARE_HELP } from './lensflareHelp.js';
import { SAVE_AS_HELP } from './saveAsHelp.js';
import { PARTICLE_HELP } from './particleHelp.js';
import { CHARACTER_PAWN_HELP, WORLD_PLAY_HELP } from './worldPlayHelp.js';
import { WORLD_SCENE_HELP } from './worldSceneHelp.js';
import { SKY_HELP } from './skyboxHelp.js';
import { COLLAPSIBLE_HELP, collapsibleHelpFallback } from './collapsibleHelp.js';

export { KEYBOARD_SHORTCUTS_TEXT, KEYBOARD_SHORTCUT_SECTIONS } from './keyboardShortcuts.js';

/** @typedef {{
 *   title: string,
 *   body: string,
 *   tips?: string,
 *   shortcut?: string,
 *   meta?: string,
 * }} HelpEntry */

/** @type {Record<string, HelpEntry>} */
export const HELP_CONTENT = {
  ...COLLAPSIBLE_HELP,
  ...ANIMATION_HELP,
  ...ASK_CHATGPT_HELP,
  ...CANVAS_HELP,
  ...CHARACTERS_HELP,
  ...EDITOR_HELPERS_HELP,
  ...MODULE_HELP,
  ...LENSFLARE_HELP,
  ...SAVE_AS_HELP,
  ...PARTICLE_HELP,
  ...WORLD_PLAY_HELP,
  ...CHARACTER_PAWN_HELP,
  ...WORLD_SCENE_HELP,
  ...SKY_HELP,
  // —— File ——
  'file.newLevel': {
    title: 'New Level',
    body: 'Creates a new level file. One setup window chooses Additive vs Subtractive and Sky setup Yes/No (procedural sky + starter Lighting Rig). Additive starts empty; Subtractive starts with an invisible solid World Solid you carve with subtract brushes.',
    tips: 'Level mode is set at create time and shown in Details → Level and the status bar. Existing levels without a mode load as Additive. World Solid stays locked against moves but still accepts material drag and Face Texture (right-click) like additive walls. On Subtractive, Select on a carved wall picks the room cutter (Alt+click for World Solid); Surface groups floors/ceilings and keeps wall panels separate.',
  },

  // —— Help menu ——
  'help.shortcuts': {
    title: 'Keyboard Shortcuts',
    body: 'Open Help → Keyboard Shortcuts… for edit (Ctrl+Shift+S Save All), transform, geometry/clip, grid, placement, camera (Ctrl+1–9 store / 1–9 recall bookmarks), play, Content Browser multi-select and folder/category menus, Outliner drag/reparent, sticky notes & Checklist, and Project Art gallery bindings.',
    tips: 'Hover Help shows matching shortcuts on toolbar, viewport, Content Browser, Outliner, and AI Assets controls.',
  },
  'help.encyclopedia': {
    title: 'Encyclopedia',
    body: 'Open Help → Encyclopedia… for a searchable glossary of BloodBound editor terms (Brush, Cell, Prefab, Surface, eu, World Solid, and more). Concept definitions — not control tips.',
    tips: 'Hover Help explains individual controls; Academy teaches with lessons; Encyclopedia defines vocabulary.',
  },
  'help.hoverHelp': {
    title: 'Show Hover Help',
    body: 'When enabled, pausing the cursor over toolbar, panel dropdown headers, Content Browser, Outliner, sticky notes, and Checklist controls shows a tip with description and shortcut when available.',
  },

  // —— Toolbar ——
  'menu.saveAll': {
    title: 'Save All',
    body: 'Saves dirty content modules (level and open Material, Particle, Skybox, Lensflare, and Texture drafts). Does not save workspace layout — use Window → Layout for that.',
    tips: 'Same idea as Unreal Save All: flush authored content, not editor UI layout.',
    shortcut: 'Ctrl+Shift+S',
  },
  'toolbar.undo': {
    title: 'Undo',
    body: 'Reverts the last editor change from the history stack (transforms, brushes, hierarchy, prefabs, and similar commands).',
    tips: 'History is cleared when entering or leaving Play mode.',
    shortcut: 'Ctrl+Z',
  },
  'toolbar.redo': {
    title: 'Redo',
    body: 'Re-applies an undone editor change.',
    shortcut: 'Ctrl+Y',
  },
  'toolbar.select': {
    title: 'Select',
    body: 'Select actors in the viewport and use the transform gizmo. Drag on empty space for a marquee. Switch modes with W (move), E (rotate), or R (scale), or press Tab to step through them. P enters Pivot Edit.',
    tips: 'W/E/R · Tab / Shift+Tab next / previous mode · P pivot · R again toggles face-resize ↔ Unreal scale gizmo · F focus · Alt+gizmo = duplicate.',
  },
  'toolbar.pivotEdit': {
    title: 'Pivot Edit',
    body: 'Move the selected actor origin (pivot) with the translation gizmo. Visible geometry, collision, and children stay put. The change is stored on the selected actors in this level. Other actors, other copies of the same mesh, and the mesh asset stay unchanged. Subsequent rotate/scale use the new pivot. Escape cancels an active drag or exits the mode.',
    shortcut: 'P',
    tips: 'Works on StaticMesh, PrimitiveMesh, and brushes. Details → Pivot has presets (center, bottom, faces, corners) and numeric content offset. Asset Viewer Pivot Edit sets a default for future placements only.',
  },
  'toolbar.gizmoSpace': {
    title: 'Gizmo Space',
    body: 'World (globe): axes align to the world. Local (tilted box): axes follow the selected object’s rotation (Unreal-style). Applies to Move, Rotate, Scale, Pivot Edit, and Avatars Controllers hierarchy moves. Same icon buttons sit right of Pivot on the Level toolbar, or on the Avatars and Motion Shop window bar when that toolbar is hidden.',
  },
  'toolbar.align': {
    title: 'Align to Neighbor',
    body: 'Click a reference face, then a target face. The target face’s texture UVs change to continue the reference. No actor moves or rotates.',
    tips: 'For Brush faces that share a plane; mitered and curved faces are rejected. Status bar prompts each step. Esc cancels and returns to Select.',
    shortcut: 'Esc',
  },
  'toolbar.snap': {
    title: 'Snap',
    body: 'Highlight nearby vertices, click a vertex on the selection to set a temporary pivot, then click a target vertex so those points meet. Shift duplicates then snaps. This moves actors; it does not change UVs.',
    tips: 'W/E/R transform around the temporary pivot. Target may sit on locked geometry. Esc leaves Snap.',
    shortcut: 'Esc',
  },
  'toolbar.snapTwoD': {
    title: 'Snap 2D',
    body: 'Drop the axis perpendicular to the active view (Top ignores Y; Front/Back ignore Z; Left/Right ignore X; Perspective ignores Y).',
  },
  'toolbar.geometryFace': {
    title: 'Geometry Face',
    body: 'Edit ConvexBrush faces: click or marquee-select faces, then drag with the Move gizmo. Converts parametric brushes first if needed.',
    tips: 'Shift/Ctrl+LMB add to selection · Tab / Shift+Tab switch Face / Edge / Vertex · Esc leaves Geometry. Extrude / Clip live in Details — Enter commits a ready clip, Esc cancels it. On carved World Solid walls this does not open Convert — use Select for the room brush or Surface for materials.',
  },
  'toolbar.geometryEdge': {
    title: 'Geometry Edge',
    body: 'Edit ConvexBrush edges: click near an edge or drag a marquee, then Move. Edges stay shared across connected faces.',
    tips: 'Alt = x-ray pick · Shift/Ctrl+LMB additive · Tab / Shift+Tab switch Face / Edge / Vertex · Esc leaves Geometry.',
    shortcut: 'Alt',
  },
  'toolbar.geometryVertex': {
    title: 'Geometry Vertex',
    body: 'Edit ConvexBrush vertices: click near a vertex or marquee-select, then Move only (no rotate/scale).',
    tips: 'Alt = x-ray pick · Shift/Ctrl+LMB additive · Tab / Shift+Tab switch Face / Edge / Vertex · Esc leaves Geometry.',
    shortcut: 'Alt',
  },
  'toolbar.move': {
    title: 'Move',
    body: 'Shows axis arrows on the selection. Drag an arrow to translate along that axis. Hold Alt for 1-unit snap (or free move when Snap is off).',
    shortcut: 'W',
  },
  'toolbar.rotate': {
    title: 'Rotate',
    body: 'Shows rotation rings on the selection. Drag a ring to rotate around that axis (5° snaps; hold Alt for free).',
    shortcut: 'E',
  },
  'toolbar.scale': {
    title: 'Scale',
    body: 'Brushes show face handles that resize geometry. Other actors show axis boxes that scale the transform. Hold Alt for fine snap while dragging.',
    shortcut: 'R',
  },
  'toolbar.box': {
    title: 'Box Brush',
    body: 'Drag on the construction grid to create a box brush. Size and placement snap to the current grid.',
    tips: 'After creation the tool returns to Select.',
  },
  'toolbar.wall': {
    title: 'Wall Brush',
    body: 'Drag a footprint on the construction grid to create a wall-height brush with standard wall thickness along the short axis.',
    tips: 'Wall height uses the module size from the construction rules (not freeform height while dragging).',
  },
  'toolbar.floor': {
    title: 'Floor Brush',
    body: 'Drag on the construction grid to create a floor slab at the standard floor thickness.',
  },
  'toolbar.ceiling': {
    title: 'Ceiling Brush',
    body: 'Drag on the construction grid to create a ceiling slab at standard thickness. The underside sits at wall-module height above the construction plane so a standard wall meets it.',
    tips: 'Move or resize like any brush. Subtractive boxes can cut shafts through ceilings and floors.',
    meta: 'Thickness uses the ceiling construction constant (same scale as floors).',
  },
  'toolbar.ramp': {
    title: 'Ramp',
    body: 'Drag a footprint on the construction grid to place a parametric ramp. Slope follows the longer drag axis; edit Width, Length, Rise, and Direction in Details.',
    tips: 'Collision uses a rotated slab along the slope — not a full box AABB.',
  },
  'details.ramp': {
    title: 'Ramp Properties',
    body: 'Parametric straight ramp: width, run length, vertical rise, slope direction, thickness, material, and collidable.',
  },
  'toolbar.stair': {
    title: 'Stairs',
    body: 'Drag a footprint to place a straight staircase as a single editable actor. Rise defaults to one wall module; step count and tread adjust to the run.',
    tips: 'Each step has its own collider. Edit Width, Step Count, Step Height, and Tread Depth in Details.',
  },
  'toolbar.column': {
    title: 'Column',
    body: 'Drag a footprint to place a parametric column. Footprint size sets radius; height defaults to one wall module. Edit shape, base, and capital in Details.',
    tips: 'Shapes: round, square, hexagon, octagon. Collision follows the generated prism.',
  },
  'toolbar.curvedWall': {
    title: 'Curved Wall',
    body: 'Drag a footprint to place a parametric curved wall. Near-square footprints become full circles; elongated footprints default to 90° or 180° arcs. Edit radius, sweep, and thickness in Details.',
    tips: 'Segmented Rapier colliders follow the curve. Openings are not supported on curved walls — use straight walls for doors/arches.',
  },
  'details.curvedWall': {
    title: 'Curved Wall Properties',
    body: 'Radius is the centerline. Sweep 360° makes a hollow circular room. UVs tile by arc length at 100 editor units (1 m) per repeat.',
  },
  'details.wallJoin': {
    title: 'Join Walls',
    body: 'Snaps the selected wall’s end to the nearest neighboring wall endpoint and applies complementary miters. Actors stay independently editable.',
    tips: 'Use Orient to Tangent when joining a straight wall to a curved wall so the straight wall follows the arc tangent.',
  },
  'toolbar.archRoman': {
    title: 'Roman Arch',
    body: 'Drag a footprint for a freestanding rounded arch with a real open passage. Longer axis is opening width; shorter is depth.',
    tips: 'Collision uses piers plus segmented arch solids so you can walk through the opening.',
  },
  'toolbar.archGothic': {
    title: 'Gothic Arch',
    body: 'Drag a footprint for a freestanding pointed Gothic arch. The pointed profile is generated procedurally from opening width and rise.',
    tips: 'Switch between Roman and Gothic in Details after placing.',
  },
  'details.column': {
    title: 'Column Properties',
    body: 'Parametric column: shape, height, radius, sides, optional base/capital, material, and collidable.',
  },
  'details.arch': {
    title: 'Arch Properties',
    body: 'Freestanding arch: type (Roman/Gothic), opening size, rise, structural thickness, depth, and curve resolution.',
  },
  'details.openings.arch': {
    title: 'Arched Wall Opening',
    body: 'Cut a Roman or Gothic arched opening through the selected wall. The wall actor is preserved; solids and collision follow the curved profile.',
    tips: 'Rise is the height of the curve above the spring line. Interior jamb/soffit faces come from the segmented lintel solids.',
  },
  'details.stair': {
    title: 'Stair Properties',
    body: 'Procedural stairs as a single actor. Choose Straight, Curved, or Spiral; geometry and collision regenerate immediately.',
  },
  'details.stair.type': {
    title: 'Staircase Type',
    body: 'Straight uses rectangular steps. Curved and Spiral share a wedge-step generator that sweeps around a central opening.',
    tips: 'Switching type applies sensible defaults for radius and sweep; you can edit them afterward.',
  },
  'details.stair.innerRadius': {
    title: 'Inner Radius',
    body: 'Distance from the stair center to the inner edge of the treads. Larger values open a wider central well; zero makes a solid core.',
  },
  'details.stair.sweep': {
    title: 'Sweep Angle',
    body: 'How far the staircase turns in degrees (90, 180, 270, 360, or custom). Step angles are spaced evenly across the sweep.',
  },
  'details.stair.winding': {
    title: 'Winding Direction',
    body: 'Clockwise or counterclockwise turn as you ascend.',
  },
  'toolbar.subtract': {
    title: 'Subtract Box',
    body: 'Drag a crimson cutter box. On a subtractive map it carves air out of the invisible World Solid — the walls you see are the cut faces of that solid, not the cutter itself. Click a carved wall to select the room cutter (largest overlapping volume); Alt+click selects World Solid.',
    tips: 'Shown as translucent crimson in Edit mode; hidden in Play. Only axis-aligned cuts relative to the target are supported. Nested doorways do not steal room-wall clicks.',
  },
  'details.brush.operation': {
    title: 'Brush Operation',
    body: 'Add contributes solid geometry. Subtract carves overlapping volume out of additive brushes (including World Solid). Cutters are not walls — they remove substrate.',
    tips: 'Subtractive brushes never generate Rapier colliders and are editor-only visuals.',
  },
  'toolbar.pointLight': {
    title: 'Point Light',
    body: 'Drag onto a surface in the viewport, or click then click a surface to place. Snaps horizontally when grid snap is on; elevation follows the support surface.',
    tips: 'Edit intensity, color, range, decay, shadows, and optional lensflare in Details after placing.',
  },
  'toolbar.hemiLight': {
    title: 'Hemisphere Light',
    body: 'Places a HemisphereLight with sky and ground colors. Soft fill by surface normal — does not cast shadows.',
  },
  'toolbar.rectAreaLight': {
    title: 'Rect Area Light',
    body: 'Places a RectAreaLight panel (width/height). Soft area lighting for MeshStandardMaterial and MeshPhysicalMaterial. Three.js WebGL does not cast RectAreaLight shadows — there is no shadow toggle. Basic, Toon, and Matcap materials typically do not receive area lighting. Initializes RectAreaLightUniformsLib once.',
  },
  'toolbar.ambientLight': {
    title: 'Ambient Light (actor)',
    body: 'Places an AmbientLight actor. Separate from World Settings ambient fill — both can contribute.',
  },
  'toolbar.lightingRig': {
    title: 'Lighting Rig',
    body: 'Click to add a starter Lighting Rig (folder + Directional Sun + Hemisphere Fill) and procedural sky. Confirms first — not a drag-and-drop place tool. Blocked if a Lighting Rig already exists.',
    tips: 'Same setup as File → New Level → Include Lighting. Undo removes the insert.',
  },
  'toolbar.water2': {
    title: 'Water 2',
    body: 'Planar Water2 surface with flow, normal maps, and reflection/refraction render targets. Perspective-only RT; ortho shows a proxy.',
  },
  'toolbar.water': {
    title: 'Water',
    body: 'Simpler Water.js reflective plane with distortion and sun direction. Use for ponds and basins.',
  },
  'toolbar.reflector': {
    title: 'Mirror',
    body: 'Planar Reflector plane for true flat mirrors (own render target). Editable size, tint, and RT resolution. Nested mirror recursion is blocked. For wet floors that keep their material, use a Planar Reflector actor (Selected Surface -> Reflect this surface) — the runtime blends a planar reflection over the floor without post-processing or a Mirror actor.',
  },
  'toolbar.refractor': {
    title: 'Refractor',
    body: 'Official Refractor plane for refractive glass-like surfaces. Same RT lifecycle rules as mirrors.',
  },
  'toolbar.decal': {
    title: 'Decal',
    body: 'Projects DecalGeometry onto a target brush or static mesh. Set target actor, texture, size, and depth offset in Details.',
  },
  'toolbar.sprite': {
    title: 'Billboard',
    body: 'Authored Sprite (not an editor helper). Texture, color, opacity, size attenuation, and fog. Always faces the camera.',
  },
  'toolbar.spotLight': {
    title: 'Spot Light',
    body: 'Drag onto a wall or surface, or click then click to place. Prefers vertical surfaces so the spot faces outward from the wall.',
  },
  'toolbar.dirLight': {
    title: 'Directional Light',
    body: 'Places a directional (sun-like) light. Drag into the viewport or click then click to place. Rotation in Transform controls the light direction.',
  },
  'toolbar.playerSpawn': {
    title: 'Player Spawn',
    body: 'Places the Play-mode start point on a floor or other support surface. Drag from the creation toolbar or click then click to place.',
  },
  'toolbar.cell': {
    title: 'Folder',
    body: 'Places an empty Outliner folder for organizing hierarchy, then asks for a name. Drag into the viewport or click then click to place. (Schema type is still Cell until modular environment Cells arrive.)',
  },
  'toolbar.rotationSnap': {
    title: 'Rotation Snap',
    body: 'Gizmo rotate step in degrees when Snap is on. Alt+drag duplicates then rotates the copies (free rotate while Alt is held).',
    tips: 'Also in Edit → Settings → Grid.',
  },
  'toolbar.scaleSnap': {
    title: 'Scale Snap',
    body: 'Gizmo scale step when Snap is on. Alt+drag duplicates then scales the copies (free scale while Alt is held).',
    tips: 'Also in Edit → Settings → Grid.',
  },
  'toolbar.grid': {
    title: 'Move Grid',
    body: 'Spacing for placement and gizmo moves (editor units; 100 = 1 m). Main setting on the Level and Skybox top bars (also Edit → Settings). Each Level viewport can hide the grid overlay without changing this size. Brushes snap by edges; props by pivot. Hold Alt while dragging for 1-unit move snap.',
    tips: '[ / ] cycle grid size · Shift+G toggle snap. The pane Grid icon shows or hides the construction grid.',
    meta: 'Also under View → Smaller/Larger Grid.',
  },
  'toolbar.gridExtent': {
    title: 'Grid Extent',
    body: 'How far the construction grid draws from the origin. Larger maps (for example dungeon) need a bigger extent so the grid reaches the far rooms.',
    tips: 'Presets: 24 / 48 / 96 / 192 m. Same as Edit → Settings → Grid → Grid extent.',
  },
  'toolbar.gridSnap': {
    title: 'Enable Snap',
    body: 'The snap icon beside the grid button and Show → Grid snap toggle snap. Displays start with snap on. When enabled, move / rotate / scale gizmo snaps use Grid, Rot, and Scale steps. When disabled, transforms are freeform (props still stick to support elevation).',
    shortcut: 'Shift+G',
  },
  'toolbar.showLights': {
    title: 'Show Light Helpers',
    body: 'Shows or hides light gizmos in the viewports. Uncheck to declutter the scene — lights still illuminate; pick them from the Outliner.',
  },
  'toolbar.lightIconSize': {
    title: 'Light Icon Size',
    body: 'Sets how large the 2D light icons draw in the viewports, in screen pixels. The click target for selecting a light grows with it. Walls and floors hide the icon of a light behind them.',
    tips: 'Drag the number sideways, or click it to type. Edit → Settings → Viewport.',
  },
  'toolbar.showSelectionBounds': { title: 'Show Selection Box', body: 'Shows or hides the yellow box drawn around each selected object. The yellow tint on the object stays on either way.' },
  'toolbar.showSubtract': {
    title: 'Show Subtract Fill',
    body: 'Shows or hides the translucent subtract volume fill in the viewports.',
    tips: 'Fill is only an editor visual. Default click still selects the largest overlapping room brush, not World Solid (Alt+click for the substrate).',
  },
  'toolbar.showSubtractEdges': {
    title: 'Show Subtract Edges',
    body: 'Shows or hides the red wireframe lines on subtract cutter brushes (room/doorway volumes). Hiding edges does not change picking — clicks still prefer the room brush over World Solid.',
  },
  'toolbar.subtractOpacity': {
    title: 'Subtract Fill Opacity',
    body: 'How strong the translucent subtract fill is (0–100%). Pane visibility is the viewport Show menu.',
    tips: 'Drag the number sideways, or click it to type. Edit → Settings → Viewport.',
  },
  'toolbar.resetAllViews': {
    title: 'Reset All Views',
    body: 'Restores every viewport pane to its camera-mode home pose and default zoom (same as each pane’s Reset icon, applied to all panes).',
    tips: 'Different from Focus (F), which frames the current selection in the active pane only.',
  },
  'creation.toolbar': {
    title: 'Creation Toolbox',
    body: 'Dockable toolbox on the Viewport (top, left, right, or bottom; defaults left). Click a category to roll out tools; click outside, click again, or Esc to close. Click or drag a tool into the viewport to place. Prefabs / Assets shows the last 8 placed meshes/prefabs with thumbnails.',
    tips: 'Drag the grip to float or snap flush to an edge. Edit → Settings… → Creation toolbox sets dock and scale. Flush docks inset Cam/View/Fog chrome.',
  },
  'settings.creationToolbar': {
    title: 'Creation Toolbox',
    body: 'Flush-dock to top / left / right / bottom of the Viewport, or Floating. Drag the grip off an edge to undock, or near an edge to re-dock. Top/bottom are horizontal strips; left/right are vertical. Scale changes category/tool button size.',
  },
  'creation.geometry': {
    title: 'Geometry',
    body: 'Structural brushes (box, wall, curved wall, floor, ceiling, ramp, stairs, column, arches, subtract) plus Batch 5 native/procedural props (sphere, torus, extrude, lathe, tube, text, …). Brushes stay for architecture; primitives are prop meshes.',
  },
  'toolbar.primitive': {
    title: 'Native / Procedural Mesh',
    body: 'Places a PrimitiveMesh prop (Three.js geometry). Complements brushes — not used for subtractive CSG. Edit type-specific size, segments, material, and collision in Details.',
  },
  'details.primitiveMesh': {
    title: 'Primitive Mesh',
    body: 'Native or procedural Three.js geometry as a placeable prop. Assign materials, segments, collision, and shadows. Not a subtractive brush.',
  },
  'details.primitiveMesh.material': {
    title: 'Primitive Material',
    body: 'Project material asset applied to the whole mesh. Use dense Plane/Sphere segments when the material has a displacement map.',
  },
  'details.primitiveMesh.segments': {
    title: 'Segments / Detail',
    body: 'Controls tessellation density. Displacement segments densify Plane/Sphere for visible height relief. Soft vertex caps block runaway allocations. Existing brush solids are not retessellated.',
  },
  'creation.environment': {
    title: 'Environment',
    body: 'Water 2, Water, Mirror, Refractor, Decal, Billboard, and placeable Sky. RT surfaces update in perspective; ortho panes use proxy planes.',
  },
  'creation.lights': {
    title: 'Lights',
    body: 'Point, Spot, Directional, Hemisphere, Rect Area, and Ambient lights (drag to place), plus Lighting Rig at the end (click → confirm — not drag-and-drop).',
  },
  'creation.actors': {
    title: 'Actors',
    body: 'Gameplay and organization actors such as Player Spawn and Cell.',
  },
  'creation.assets': {
    title: 'Prefabs / Assets',
    body: 'Last 8 meshes/prefabs you placed (from Content Browser or this strip), with thumbnails. Drag onto floors, tables, or shelves — ceilings are skipped for interior placement. Empty until you place something.',
  },
  'creation.mesh': {
    title: 'Static Mesh',
    body: 'Drag onto a support surface. Placement uses visible mesh geometry even when gameplay collision is off.',
  },
  'creation.prefab': {
    title: 'Prefab',
    body: 'Drag a prefab instance onto a support surface. Overrides and hierarchy behave like Content Browser placement.',
  },
  'toolbar.duplicate': {
    title: 'Duplicate',
    body: 'Duplicates the current selection with a grid-sized offset along X. Each copy keeps the source placement.',
    shortcut: 'Ctrl+D',
  },
  'toolbar.delete': {
    title: 'Delete',
    body: 'Removes the selected actors from the level. This can be undone.',
    shortcut: 'Del',
  },
  'toolbar.play': {
    title: 'Play In Editor',
    body: 'Snapshots the authored level, builds Rapier collision, and starts Play from the Player Spawn. Use Play ▾ for size: In Editor · Full, or a fixed resolution that opens its own window.',
    tips: 'Click the play window to capture the mouse · WASD or left stick move · mouse / right stick look · Space or A/South jump · Stop or close the window to end Play. Isometric keeps the cursor: click shoots toward it, right-drag turns the camera.',
  },
  'toolbar.stop': {
    title: 'Stop',
    body: 'Ends Play mode and restores the authored level from the snapshot taken when Play began. Runtime changes are discarded.',
  },
  'toolbar.record': {
    title: 'Record Session',
    body: 'Starts a local recording. Prefers the browser capture picker (tab/window); if unavailable, falls back to the editor viewport canvas. Downloads a .webm when you stop — nothing is uploaded.',
  },
  'toolbar.recordStop': {
    title: 'Stop Recording',
    body: 'Stops the active screen recording, releases the capture stream, and saves the .webm locally.',
  },

  // —— Hierarchy / Outliner ——
  'outliner.search': {
    title: 'Search Outliner',
    body: 'Filters the Scene Outliner by actor name, id, or component type. Matching ancestors stay visible so hierarchy context remains.',
  },
  'outliner.newCell': {
    title: 'New Folder',
    body: 'Prompts for a name, then creates an empty Outliner folder. Parent brushes, meshes, lights, and groups under it to move or hide the section together. Right-click a selection → Add to New Folder to group actors under a new folder, or Move to Folder to put them in an existing one (same in the viewport). Create Prefab From Selection saves a Prefab asset from the selection.',
  },
  'outliner.unparent': {
    title: 'Remove from Folder / Unparent',
    body: 'Moves the selection to the world root while preserving world transforms. Labeled Remove from Folder when the parent is an Outliner folder; otherwise Unparent. Available from the actor context menu or by dragging to the Outliner level-root strip.',
  },
  'outliner.visibility': {
    title: 'Visibility',
    body: 'Shows or hides this actor. Children inherit effective visibility from ancestors, including cells.',
  },
  'outliner.lock': {
    title: 'Lock',
    body: 'Prevents transforming this actor in the viewport. Descendants are also effectively locked while an ancestor is locked.',
  },
  'outliner.row': {
    title: 'Scene Actor',
    body: 'Click to select. Drag onto a Folder (or any actor) to nest under it. Drag to the top/bottom insert line to place beside it (same parent). Drag to the level root strip to remove from the parent / folder.',
    tips: 'Prefabs show a P glyph. Folders show F. Expand/collapse with the disclosure control when children exist. Right-click a Folder to select its hierarchy (and use Select Hierarchy). Right-click → Move to Folder, Add to New Folder, Navigate to Folder, Select Parent. Right-click → Icon Color… tints the type icon.',
  },

  // —— Details: Hierarchy ——
  'details.parent': {
    title: 'Parent',
    body: 'Sets the selected actor’s parent. Local Transform values are relative to that parent. Reparenting preserves world position, rotation, and scale.',
    tips: 'Circular parenting is rejected.',
  },
  'details.visible': {
    title: 'Visible',
    body: 'Toggles authored visibility for this actor. Hidden ancestors hide their descendants in the viewport.',
  },
  'details.locked': {
    title: 'Locked',
    body: 'When locked, gizmo moves and geometry edits are blocked for this actor (and effectively for descendants of locked ancestors).',
  },
  'details.authoringLayer': {
    title: 'Authoring Layer',
    body: 'Membership in a hierarchical authoring layer (Architecture, Props, Lighting, …). Independent of parenting, Cells, and Prefabs. New actors use the Active layer from the Layers panel.',
    tips: 'Layer hide/lock/solo are editor filters only — they do not change this actor’s Visible/Locked flags.',
  },
  'details.newCell': {
    title: 'New Folder',
    body: 'Prompts for a name, then creates an Outliner folder at the world origin and selects it. Use parenting to assign room contents under it.',
  },
  'details.parentSelection': {
    title: 'Add to Folder',
    body: 'Adds the rest of the multi-selection under the selected Outliner folder, preserving world transforms.',
  },

  // —— Details: Prefab ——
  'details.prefab.record': {
    title: 'Record Override',
    body: 'Stores differences between this instance actor and its source prefab template (transform, name, flags, and component properties).',
    tips: 'Supported edits also auto-record overrides. Source definitions are loaded if not already cached.',
  },
  'details.prefab.revert': {
    title: 'Revert Override',
    body: 'Clears stored overrides for this actor’s template id, then re-applies the source prefab to linked instances.',
  },
  'details.prefab.apply': {
    title: 'Apply Source',
    body: 'Rebuilds all instances of this prefab from the current source asset. Instance placement, actor ids, and recorded overrides are preserved.',
  },
  'details.prefab.update': {
    title: 'Update Source',
    body: 'Rewrites the prefab asset from the selected instance (including nested content), then syncs other instances from that source.',
  },
  'details.prefab.unpack': {
    title: 'Unpack',
    body: 'Breaks the selected prefab instance into independent actors, clearing prefab linkage while leaving transforms and components intact.',
  },
  'details.prefab.create': {
    title: 'Create Prefab From Selection',
    body: 'Saves the selection (and descendants) as a reusable prefab asset in the Content Browser Prefabs folder.',
  },

  // —— Details: Transform ——
  'details.transform.location': {
    title: 'Location',
    body: 'Local position relative to the parent (or world if unparented). Values are editor units.',
    meta: '100 editor units = 1 meter. Snaps to the construction grid when edited from Details.',
  },
  'details.transform.rotation': {
    title: 'Rotation',
    body: 'Local Euler rotation in degrees (XYZ order), relative to the parent.',
  },
  'details.transform.scale': {
    title: 'Scale',
    body: 'Local scale relative to the parent. Brush collision and mesh box colliders use world scale.',
  },
  'details.pivot': {
    title: 'Pivot',
    body: 'Content offset is where geometry sits relative to this actor origin. Editing the pivot (gizmo, presets, or numeric offset) keeps world geometry fixed while changing the origin used for rotate/scale. The change stays on the selected actors in this level. Other actors and the mesh asset stay unchanged.',
  },
  'details.pivot.offset': {
    title: 'Content Offset',
    body: 'Editor-unit offset of the content frame from the pivot. Changing these values compensates the actor location so the mesh does not jump.',
  },
  'details.pivot.editMode': {
    title: 'Pivot Edit Mode',
    body: 'Same as the toolbar Pivot button (P). Drag the translation gizmo to reposition this actor origin. Other actors and the mesh asset stay unchanged.',
  },

  // —— Details: Brush / Material / Collision ——
  'details.brush.size': {
    title: 'Brush Size',
    body: 'Axis-aligned size of the structural brush in editor units. Edits snap to the current grid and keep a minimum of one grid step.',
  },
  'details.brush.color': {
    title: 'Brush Color',
    body: 'Fallback display color when no material (or face material) is assigned.',
  },
  'details.material.id': {
    title: 'Material',
    body: 'Assigns a project material asset to every face of the brush or convex solid and clears per-face overrides.',
    tips: 'To paint one poly, use Selected Surface, Per-face overrides, or the Surface tool. Drag a material onto an object with Select to dress the whole object; Surface-tool drop paints the hit face.',
  },
  'details.material.uv': {
    title: 'UV Transform',
    body: 'Scales, offsets, and rotates actor-level UVs for the assigned materials. Surface UV overrides this per face when set.',
  },
  'details.surface.material': {
    title: 'Surface Material',
    body: 'Per-face material override for the picked surface. Empty uses the actor material. Selected Surface → Reflection appears after you assign a surface material; saving Reflection forks a unique clone when that asset is shared so other faces stay unchanged.',
    tips: 'Pick a face with the Surface tool, or drag a material onto a poly in the viewport. Use Reflect this surface to add a Planar Reflector for that face.',
  },
  'details.surface.uv': {
    title: 'Surface UV',
    body: 'Per-face UV scale, offset, and rotation. Overrides actor UV for this face only. To set it by eye instead of by number, use UV Edit (U) with the Face target.',
  },
  'details.surface.resetUv': {
    title: 'Reset Surface UV',
    body: 'Removes the face UV override so the face inherits the actor UV again.',
  },
  'viewport.faceTexture': {
    title: 'Face Texture',
    body: 'Right-click a brush face, then open Face Texture for UV presets and Generate Texture. UV presets: Scale 1×1 / 2×2 / ½×½, Fit Horizontal, Fit Vertical, and Reset UV. Fit sizes one material tile across that axis and keeps UV aspect ratio (uniform U/V scale; accounts for material UV scale). On subtractive maps the face under the cursor is still the World Solid surface (floors/ceilings group as one plane; wall panels stay separate).',
  },
  'viewport.faceGenerateTexture': {
    title: 'Generate Texture…',
    body: 'Arms a face for Project Art region → OpenArt Wall Texture. Opens the floating preview (or Project Art to pick art), then Select Region → Generate Texture. Accept to Face creates a material and assigns it to this face.',
    tips: 'Region select works on the float over any workspace. Generate Texture opens OpenArt Asset Generation for Estimate.',
  },
  'details.convex.convert': {
    title: 'Convert to Convex Brush',
    body: 'Turns a compatible parametric brush into an editable ConvexBrush (hull faces/edges/vertices) for Geometry tools.',
    tips: 'Parametric size, openings, and miters are baked into solids; further shape edits use Face/Edge/Vertex.',
  },
  'details.convexBrush': {
    title: 'Convex Brush',
    body: 'Editable convex solid. Use Face / Edge / Vertex tools to move elements; materials and UVs can be set per face.',
  },
  'details.extrudeClip': {
    title: 'Extrude / Clip',
    body: 'Extrude grows a new prism from the selected ConvexBrush face. Clip cuts with a three-point plane or the selected face plane (keep front, back, or split).',
    tips: 'Enter applies a ready clip · Esc cancels the clip session.',
    shortcut: 'Enter',
  },
  'details.collision.collidable': {
    title: 'Collidable',
    body: 'When enabled, Play mode builds Rapier box collider(s) from brush solids (one per solid when openings are present) at the actor’s world transform.',
  },
  'details.openings': {
    title: 'Wall Openings',
    body: 'Parametric door and window holes on wall brushes. Solids and collision regenerate from the openings list; edits are undoable.',
  },
  'details.openings.addDoor': {
    title: 'Add Door',
    body: 'Adds a door opening (default 100×220, bottom at the wall base). Offset is along the wall length from the brush center.',
  },
  'details.openings.addWindow': {
    title: 'Add Window',
    body: 'Adds a window opening (default 100×120, bottom 100). Openings cannot overlap and are clamped to the wall.',
  },
  'details.openings.fields': {
    title: 'Opening Fields',
    body: 'Offset is the opening center along wall length. Bottom is height from the wall base. Width and height are in editor units and snap to the grid.',
  },
  'details.environment': {
    title: 'Environment Properties',
    body: 'Type-specific water / mirror / refractor / decal / billboard / sky fields. Numeric scrub = live preview + one Undo entry. RT quality limits cost; render-target passes always skip orthographic panes.',
  },
  'details.light': {
    title: 'Light Properties',
    body: 'Type-specific groups: base (color/intensity/decay/power), spot gobo, aim target, shadows (bias/camera), lensflare presets, and optional native helpers. Numeric scrub = live preview + one Undo entry on commit.',
  },
  'details.light.type': {
    title: 'Light Type',
    body: 'Switches the Three.js light class. Legacy levels keep Point/Spot/Directional/Ambient appearance; Hemisphere and Rect Area are Batch 3 additions.',
  },
  'details.light.hemisphere': {
    title: 'Hemisphere Colors',
    body: 'Sky color (primary) and ground color blend by surface normal.',
  },
  'details.light.rectArea': {
    title: 'Rect Area Size',
    body: 'Width/height in editor units (100 eu = 1 m). Native Three.js RectAreaLight never casts shadows (no UI affordance). Softbox contribution is intended for Standard/Physical; Basic/Toon/Matcap may ignore area lights.',
  },
  'details.light.decay': {
    title: 'Decay',
    body: 'Distance falloff exponent for Point/Spot (default 2 — matches pre-Batch-3 hardcoded behavior).',
  },
  'details.light.power': {
    title: 'Power (lumens)',
    body: 'Physical luminous power helper for Point/Spot. Editing power sets intensity ≈ power / (4π). Intensity remains the serialized fallback when power is unset.',
  },
  'details.light.target': {
    title: 'Light Target',
    body: 'Aim Spot/Directional at another actor. Empty = legacy local −Y aim from the light’s rotation.',
  },
  'details.light.spotMap': {
    title: 'Spot Projection Map',
    body: 'Texture projected through the spotlight cone (gobo/cookie). Uses the SpotLight.map slot.',
  },
  'details.light.shadowBias': {
    title: 'Shadow Bias',
    body: 'bias / normalBias reduce acne; radius softens PCF/VSM; blur samples apply to VSM. Camera near/far and directional ortho size control the shadow frustum.',
  },
  'details.light.lensflare': {
    title: 'Lensflare',
    body: 'Enable the lensflare stack on this light. Below: built-in Soft/Bright presets, Load preset… from Lensflares/, and Spread. Author custom stacks in the Lensflare Editor (Level → Open Light Works); drag a library asset onto the light in the viewport. Soft discs stay additive; the whole flare hides when a wall blocks the light. Hidden in orthographic panes; Show → Flare toggles preview per pane. Play always shows authored flares. A starburst world icon replaces the bulb while lensflare is on.',
    tips: 'Checkbox lives under Light → Base. Opacity and Falloff are per element in the Lensflare Editor.',
  },
  'details.light.helper': {
    title: 'Light Helper',
    body: 'Optional native Three.js light helper (Point/Spot/Dir/Hemi/RectArea) in addition to pick gizmos. Editor-only.',
  },
  'details.staticMesh': {
    title: 'Static Mesh',
    body: 'Imported mesh prop (Batch 6). Groups: Collision (none/auto/box/sphere/capsule/cylinder/convex/trimesh), Materials (per-slot overrides without editing the GLB), LOD (asset + distance thresholds), Rendering (shadows, frustum, opt-in InstancedMesh).',
  },
  'details.staticMesh.collision': {
    title: 'Static Mesh Collision',
    body: 'Auto uses the asset AABB as a box. Convex/trimesh extract geometry from the loaded GLB (Play preloads). Trimesh requires a fixed body. Show collision helper lets Level Show → Collision draw this mesh’s Play collider.',
  },
  'details.staticMesh.materials': {
    title: 'Static Mesh Materials',
    body: 'Assign BloodBound materials to discovered GLB slots (`meshName:matIndex`). Clear a slot or Restore all to use original imported materials. Source GLB files are never rewritten.',
  },
  'details.staticMesh.lod': {
    title: 'Static Mesh LOD',
    body: 'Assign mesh assets to LOD levels with distances in editor units (100 eu = 1 m). Preview forces a level; Automatic follows camera distance. Generate auto LOD creates derived simplified meshes (Batch 7) without overwriting the source. Collision is independent of the visible LOD.',
  },
  'details.staticMesh.rendering': {
    title: 'Static Mesh Rendering',
    body: 'Shadows, frustum culling, render order, and opt-in InstancedMesh (off / auto ≥3 / force). Actors stay independent for selection and save. BatchedMesh deferred for multi-material atlases.',
  },
  'details.duplicate': {
    title: 'Duplicate',
    body: 'Duplicates the selection with a grid offset and keeps the source placement.',
    shortcut: 'Ctrl+D',
  },
  'details.delete': {
    title: 'Delete',
    body: 'Deletes the selection.',
    shortcut: 'Del',
  },

  // —— Content Browser ——
  'content.folder': {
    title: 'Content Folder',
    body: 'Chooses which folder the Asset Viewer lists. Shift+click for a range, Ctrl/Cmd+click to toggle, Alt+click to remove from the selection. If it has nested folders, plain-click the name or chevron to collapse/expand them. Right-click for New Subfolder, Duplicate, Copy To, Rename, Icon Color, Delete, Move Up/Down/Top/Bottom, or Move To. Drag to a row middle to nest under that folder; drag to the thin top/bottom edge to place beside it. Built-in roots (Textures, Materials, …) can be rearranged but not renamed, deleted, or nested. Moving a folder to a different parent (drag or Move To) asks for confirmation first; reordering within the same parent does not. Drag an Asset Viewer tile onto a folder row to move that asset (and the whole selection if the tile is one of several selected) into it.',
    tips: 'Folders mirror real directories under public/assets/ (create / rename / move / delete update disk; asset ids stay stable). Duplicate/Copy To clones the folder tree; move assets first before deleting a non-empty folder. Icon Color… opens a color picker (most-used colors are remembered).',
  },
  'content.folder.new': {
    title: 'New Folder',
    body: 'Creates a folder under the selected Content Browser folder (including under a category). Right-click empty space in the folder list for a top-level folder.',
  },
  'content.folder.category': {
    title: 'Category Header',
    body: 'Section headers for grouping folders in the list — they are not part of the folder path. Folders that follow the header (until the next category) sit under it; click the header or chevron to collapse that section. New / Move To places a folder in the section without nesting its path under the category. Assets go in real folders, not on the header.',
    tips: 'Default top section is Project Content. Right-click empty space → Add Category. Duplicate copies the header only; section folders stay where they are. Right-click → Icon Color… tints the section icon (#rrggbb).',
  },
  'content.folder.collapseAll': {
    title: 'Collapse All Folders',
    body: 'Collapses every expandable category/folder. Expand All opens only root folders (nested stay collapsed). Or use a row chevron.',
  },
  'content.asset.move': {
    title: 'Move Asset',
    body: 'Moves the selected asset into another Content Browser folder and relocates its file under public/assets/ to match. The asset id stays the same.',
  },
  // Project Art / AI / Lensflare Editor help: see lensflareHelp.js
  'workspace.level': {
    title: 'Level Editor',
    body: 'Main authoring workspace: viewport, brushes, lights, materials on actors, Outliner, Details, Content Browser, and Asset Viewer. Level Editor is a fullscreen shell. Avatars, Motion Shop, Movie Works, and asset tool windows open as floating windows over it and can dock into it.',
  },
  'workspace.materials': {
    title: 'Materials',
    body: 'Edit material definitions: shading model (Standard / Physical / Basic / Toon / Matcap), maps, Physical groups, opacity/flags, and live preview. Use Generate PBR Maps to derive local normal and roughness from a base-color texture. Scrub Undo/Redo is draft-local (one entry per finished numeric adjustment). Switch back to Level Editor to assign materials to brushes and faces.',
  },
  'materials.mapThumbSize': {
    title: 'Map preview size',
    body: 'Scales the texture thumbnails next to each map slot in the material editor (32–128 px). Preference is remembered in this browser.',
  },
  'materials.mapDrop': {
    title: 'Texture Map Slot',
    body: 'Dropdown or drag a texture onto the thumbnail. Double-click → Edit Image; right-click → Edit Image, Send to Whiteboard, Clear, Content Browser, folder/Explorer, Find References. Compressed (.ktx2) and HDR cannot open in the Image Editor.',
  },
  'materials.shadingModel': {
    title: 'Shading Model',
    body: 'Selects the Three.js material class: Standard (MeshStandardMaterial, default), Physical (clearcoat/transmission/sheen/…), Basic (unlit), Toon (gradient map), or Matcap. Legacy assets without a model stay Standard so appearance is unchanged.',
    tips: 'Only property groups that apply to the selected model are shown. Physical glass and clearcoat look best with a Batch 1 HDRI environment.',
  },
  'materials.transmission': {
    title: 'Transmission / Glass',
    body: 'Physical transmission (0–1) with thickness, IOR, attenuation color/distance, and optional dispersion. Enable transparent rendering as needed; depth write is often off for thick glass.',
  },
  'materials.alphaTest': {
    title: 'Alpha Test / Coverage',
    body: 'Alpha Test discards fragments below a cutoff (good for foliage cards). Alpha Hash dithered transparency; Alpha To Coverage uses MSAA coverage when the renderer supports it. Pair with an alpha map and double-sided faces for leaves.',
  },
  'materials.matcap': {
    title: 'Matcap Map',
    body: 'Spherical matcap texture for MeshMatcapMaterial. Lighting is baked into the map — scene lights have little effect.',
  },
  'materials.toon': {
    title: 'Toon Gradient Map',
    body: '1D (or small) gradient LUT for MeshToonMaterial cel bands. Sampled with nearest filtering.',
  },
  'materials.pbrGenerator': {
    title: 'Generate PBR Maps',
    body: 'Builds normal and roughness maps locally from the material’s base-color texture — no AI credits. Reopening a material that already has PBR maps starts from those maps and the last settings. Change a control to rebuild. Apply & Save writes a rebuild. Cancel leaves the saved material unchanged.',
    tips: 'Brightness is only a height proxy. Use Invert Height / Fine vs Large-scale controls when relief looks wrong. Full-wall textures usually wrap horizontally but not vertically.',
  },
  'materials.pbrParams': {
    title: 'PBR generation parameters',
    body: 'Normal controls shape an intermediate height field then tangent-space normals (OpenGL / Three.js +Y). Roughness can be derived from the image or written as a uniform value. Generated roughness maps use absolute values — Apply sets the material roughness scalar to 1 so Three.js does not multiply twice.',
  },
  'materials.pbrTiling': {
    title: 'PBR tiling / edge sampling',
    body: 'Wrapped sampling on tiled axes keeps seams continuous when deriving normals. Non-tiled axes clamp at the edge (important for floor-to-ceiling walls that only tile horizontally). Does not bake world UV density into the textures.',
  },
  'materials.pbrPreview': {
    title: 'PBR preview',
    body: 'Lit preview, plus Base / Normal / Roughness inspections and optional horizontal tile strips. Before/After compares base-color-only vs the current or rebuilt maps. Saved maps keep the material look until a control rebuilds them.',
  },
  'materials.pbrMaps': {
    title: 'Generated maps',
    body: 'Draft Normal / Roughness / Height / AO thumbs. Click to inspect; Edit Image or Send to Whiteboard (RMB). AO only when Write AO is on. Drafts stay local until Apply & Save.',
  },
  'materials.pbrApply': {
    title: 'Apply & Save PBR maps',
    body: 'Writes rebuilt PNG maps into the asset registry and assigns them on the same material id. Unchanged saved maps stay as they are. A rebuild preserves UV and base color, sets roughness to 1 and metalness to 0, and stores generator parameters for later reopening.',
  },
  'workspace.placeholder': {
    title: 'Extension workspace',
    body: 'Reserved tab for a future BloodBound module. The shell is present so layout stays stable; the feature is not implemented yet. Opening Avatars, Motion Shop, or Movie Works from a placeholder bounces to Level Editor.',
  },

  // —— AI Assets / Project Art (legacy section ids kept for Academy highlights) ——
  'ai.section.library': {
    title: 'Project Art Library',
    body: 'Opens the Project Art workspace. Browse, organize, and select concept art; pin references and send images or regions to AI Assets. This workspace does not run OpenArt jobs.',
  },
  'meshy.controls': {
    title: 'Meshy settings',
    body: 'Configure Image-to-3D: category (Game Prop / Character), Smart Topology vs Standard, polycount, textures, PBR, and credit estimate. Character adds pose and include-objects. Generation never starts from a handoff alone.',
  },
  'meshy.connect': {
    title: 'Log in to Meshy',
    body: 'Runs `meshy auth login` so you can sign in with your Meshy account in the browser. Finish signing in, then Refresh. The CLI stores credentials — BloodBound never reads the token.',
    tips: 'If the browser does not open, use device sign-in from a terminal: meshy auth login --device.',
  },
  'meshy.reference': {
    title: 'Meshy reference',
    body: 'Source image for Image-to-3D. Drag a Project Art thumb from the left rail (or gallery) onto this stage, import a file, or pick a tray reference. Double-click the reference to Select Region; right-click to remove.',
  },
  'meshy.preset': {
    title: 'Meshy generation preset',
    body: 'Quality recipes for Character or Game Prop: High / Medium / Low / High (Quad) / Stylized. Character High = 15k 4K; Prop Medium (default) = 5k 2K. meshy-7 tiers include a readable texture prompt; Stylized (N1) does not.',
    tips: 'Pick the quality tier for a game character or object; tweak Pose / Age / Settings afterward (select shows Custom when edited).',
  },
  'meshy.category': {
    title: 'Meshy asset category',
    body: 'Game Prop for environment objects. Character unlocks pose (Default / T-pose / A-pose) and Include objects for humanoid Image-to-3D.',
    tips: 'Pose maps to Meshy pose_mode. Include objects is a workflow reminder and OpenArt Character prompt option — Meshy meshes whatever is in the reference image.',
  },
  'meshy.pose': {
    title: 'Character pose',
    body: 'Forwards Meshy pose_mode: Default omits the flag; T-pose / A-pose constrain the generated character for rigging. A-pose keeps limbs clearer for auto-rig. Soft constraint — the reference image pose still dominates.',
  },
  'meshy.autoRig': {
    title: 'Auto-rig',
    body: 'Runs Meshy Rigging on the succeeded Image-to-3D task (humanoid biped). Estimate → approve spend (~5 credits) → downloads a skinned GLB. Requires clear limbs; not for props.',
    tips: 'After success, Import Model then Create Character opens Avatars as a floating window.',
  },
  'meshy.autoRig.height': {
    title: 'Auto-rig height',
    body: 'Approximate character height in meters for Meshy bone proportions (default 1.7). Meshy scales the rigged model to this height.',
  },
  'meshy.createCharacter': {
    title: 'Create Character',
    body: 'Imports the rigged mesh if needed, asks for a character name (defaults to the imported mesh name), creates a Characters-library entry pointing at that mesh, and opens Avatars as a floating window.',
  },
  'tripo.autoRig': {
    title: 'Auto-rig',
    body: 'Runs a free Rig check, then paid Auto rig on the staged Tripo mesh. Uses Skeleton spec from this Results bar (default Mixamo). After success, Import Model then Create Character.',
  },
  'tripo.autoRig.spec': {
    title: 'Skeleton spec',
    body: 'Bone naming for Auto-rig. Mixamo matches Motion Shop library clips best. Tripo native uses different names; Motion Shop preview remaps Mixamo tracks and rescales positions onto that skeleton, but rest-pose axes still differ — Spec = Mixamo is preferred for clean playback.',
  },
  'tripo.characterAge': {
    title: 'Character Age',
    body: 'Adult / Teenager / Child sets eye-line height for Tripo import normalize and measuring marks (defaults 1.60 / 1.50 / 1.20 m eyes; editable in Edit → Settings → Character heights). The mesh is scaled so eyes hit that Age line. Shown when Category is Character.',
  },
  'meshy.characterAge': {
    title: 'Character Age',
    body: 'Adult / Teenager / Child sets eye-line height for Meshy Auto-rig / import normalize and measuring marks (defaults 1.60 / 1.50 / 1.20 m eyes; editable in Edit → Settings → Character heights). The mesh is scaled so eyes hit that Age line. Shown when Category is Character.',
  },
  'meshy.includeObjects': {
    title: 'Include objects',
    body: 'When on, keep held weapons and props from the sketch in the character mesh. When off, prefer a character-only reference (empty hands). Meshy has no separate strip-objects API — the reference image decides.',
  },
  'meshy.settings': {
    title: 'Meshy generation settings',
    body: 'Full Image-to-3D controls: mesh type, geometry resolution, remesh, adaptive decimation, topology, textures/PBR, image enhancement, auto-size, origin, and output formats. Unavailable options explain why — invalid selections are rejected, not silently dropped. Settings go to `meshy image-to-3d create`.',
  },
  'meshy.geometryResolution': {
    title: 'Geometry resolution',
    body: 'Standard, Ultra 2K, or Ultra 4K. Ultra needs meshy-7.1 (Standard mesh type) and adds +5 credits.',
  },
  'meshy.remesh': {
    title: 'Remesh',
    body: 'Runs the remesh phase on Standard meshes. Smart Topology ignores remesh — use target polycount on T2 / T2.5 instead.',
  },
  'meshy.polycount': {
    title: 'Target polygon count',
    body: 'Face target for Smart Topology, or for Standard remesh when adaptive decimation is off.',
  },
  'meshy.decimation': {
    title: 'Adaptive decimation',
    body: 'Levels 1–4 override target polycount during remesh. Requires Standard + Remesh.',
  },
  'meshy.topology': {
    title: 'Topology',
    body: 'Triangle or quad-dominant remesh output. Smart Topology is triangle-only.',
  },
  'meshy.preRemesh': {
    title: 'Save pre-remesh GLB',
    body: 'Also store the pre-remesh model. Requires Remesh on Standard meshes.',
  },
  'meshy.pbr': {
    title: 'PBR maps',
    body: 'Returns normal, metallic, and roughness with the base color. Emission only on Meshy 6 texture below 8K. meshy-n1 cannot enable PBR.',
  },
  'meshy.texturePrompt': {
    title: 'Texture prompt',
    body: 'Optional text next to the reference image for materials, colors, or surface detail (max 800 chars). Requires Generate textures; not allowed with meshy-n1.',
  },
  'meshy.imageEnhancement': {
    title: 'Image enhancement',
    body: 'Optimize the input image before generation. Not supported on Smart Topology or meshy-6-lite (API returns 400).',
  },
  'meshy.removeLighting': {
    title: 'Remove baked lighting',
    body: 'Strip highlights/shadows from the base color. Refused by Smart Topology, meshy-n1, and meshy-6-lite.',
  },
  'meshy.autoSize': {
    title: 'Automatic sizing',
    body: 'Estimate real-world height with AI vision and resize the model. Origin defaults to bottom unless Origin placement changes.',
  },
  'meshy.origin': {
    title: 'Origin placement',
    body: 'bottom or center. Most useful with Automatic sizing.',
  },
  'meshy.formats': {
    title: 'Output formats',
    body: 'GLB is required for BloodBound import. Optional OBJ/FBX/STL/USDZ/3MF stay in staging when selected.',
  },
  'meshy.stagingBrowser': {
    title: 'Staging files (advanced)',
    body: 'Optional peek at local `.meshy-staging`. Prefer Import Model (mesh + maps) or Import textures so files appear under Meshes / Textures.',
  },
  'meshy.importMaps': {
    title: 'Import textures',
    body: 'Fetches separate PBR maps for this Meshy task (no generation spend) and imports them into Textures/<asset name> so they show in the Content Browser / Asset Viewer.',
  },
  'openart.characterOptions': {
    title: 'Character pose / objects',
    body: 'Shown when the Character prompt template is selected. Pose and Include objects are baked into Compose Prompt so the sketch is Meshy-ready (T/A-pose, weapons kept or excluded).',
  },
  'meshy.estimate': {
    title: 'Estimate Meshy cost',
    body: 'Validates settings, binds the exact CLI argv, runs `meshy make --dry-run` when possible, and quotes documented credits for the approved request. Does not create a paid task.',
  },
  'meshy.generate': {
    title: 'Generate with Meshy',
    body: 'Asks for explicit spend approval, then submits one `image-to-3d create --async` via the CLI. Exit code 10 / ambiguous submits are not auto-retried — recover the task first.',
  },
  'meshy.results': {
    title: 'Meshy result preview',
    body: 'Orbit/pan/zoom the staged GLB. Inspect triangle counts and embedded maps. Import Model and Discard live on the Results bar under the preview — there is no right-click menu on the 3D stage.',
  },
  'meshy.import': {
    title: 'Import Meshy model',
    body: 'Downloads the staged GLB into project Meshes via the existing mesh pipeline. Repositions the pivot to bottom-center (feet on the origin) and, for Character Age imports, scales so eyes hit the Adult / Teenager / Child eye line (defaults 1.60 / 1.50 / 1.20 m). A browser WebGL pass writes an Asset Viewer thumbnail afterward. Preserves embedded materials/textures. Does not create expensive colliders.',
  },
  'meshy.discard': {
    title: 'Discard Meshy result',
    body: 'Toolbar Discard clears the staged generation from Results and restores the default goblin preview (0 credits). Already-imported production mesh assets are kept; older staging jobs stay on disk but are no longer the active Result.',
  },

  // —— Project Art Library ——
  'projectArt.nav.filters': {
    title: 'Project Library',
    body: 'All Assets, Recent, and Favorites list across the library. Right-click the filters or the section title for the same shortcuts. Projects tree and gallery folders navigate the on-disk folder hierarchy.',
  },
  'projectArt.nav.externalLibraries': {
    title: 'External Libraries',
    body: 'Connect shared Google Drive folders as read-only art sources. Add a folder URL, use Log in when private access is required, then browse with the same gallery, tray, and region tools as Project Art. Right-click the section header for Add / Refresh / Log in.',
    tips: 'External folders never modify Drive files. Copy to Project Art Library before rename/move/delete. Generation downloads a local copy first so OpenArt/Meshy do not depend on temporary Drive URLs. OAuth credentials stay on the Vite server (.google-drive-oauth.json / tokens) — never in Git.',
  },
  'projectArt.googleLogin': {
    title: 'Log in with Google',
    body: 'Opens Google sign-in in your browser for read-only Drive access. Needed for private or shared folders under External Libraries.',
    tips: 'Requires .google-drive-oauth.json (or GOOGLE_DRIVE_CLIENT_ID / SECRET). Tokens stay on the local Vite server.',
  },
  'projectArt.googleLogout': {
    title: 'Log out of Google',
    body: 'Clears the local Google Drive tokens on this machine. External library folders stay listed but need Log in again to browse private content.',
  },
  'projectArt.nav.collections': {
    title: 'Collections',
    body: 'Named groups of library items (e.g. art-direction sets). Opening a collection filters the gallery to those items. Drag gallery images onto a collection to add them, or onto New to create a collection from the drop. Right-click the Collections header for New Collection.',
  },
  'projectArt.nav.tags': {
    title: 'Tags',
    body: 'Click a tag to filter the library. Edit tags on the Details tab of a selected image. Tags have no right-click menu.',
  },
  'projectArt.gallery': {
    title: 'Art gallery',
    body: 'Folder tiles open subfolders. Image tiles select assets (Ctrl/Cmd multi-select, Shift range, Ctrl+A all visible files). Right-click a tile (or the gallery with a selection) for Open Preview, Use as Reference, Send to OpenArt / Meshy, Favorites, Collections, Move/Copy, Rename, and Delete. Hover for title, path, tags, and other metadata. Drag local images onto Collections → New or an existing collection. Double-click opens the image in the Image Editor; right-click → Open Preview opens the floating preview. Drop OS image files onto the gallery to import.',
    shortcut: 'Ctrl+A',
    tips: 'Import requires an open local Project Art folder — not All Assets / Favorites / tag views / External Drive. Empty-gallery right-click is New Folder / Import / Refresh.',
  },
  'projectArt.floatViewer': {
    title: 'Project Art preview',
    body: 'Floating image preview that opens at half the picture size. A Level Editor drop opens it at the drop point. Opening another image keeps this window open; opening the same image raises it. Drag the header to move, including toward the bottom of the screen; the title bar stays reachable. Corner resizes. Right-click the image for the Project Art menu. Select Region and Edit Region keep that menu closed. Use as Reference, Send to OpenArt, Send to Meshy, Send to Tripo, and Send to Whiteboard branch the image out. Stays open across workspaces.',
  },
  'projectArt.floatViewer.close': {
    title: 'Close preview',
    body: 'Closes the Project Art floating preview window.',
  },
  'projectArt.floatViewer.stage': {
    title: 'Preview image',
    body: 'Shows the full Project Art image. Right-click opens the image menu unless Select Region or Edit Region is on. Select Region draws a rectangle; Edit Region moves the four corner points for a skewed item.',
  },
  'projectArt.floatViewer.resize': {
    title: 'Resize preview',
    body: 'Drag the bottom-right corner to resize the floating Project Art preview. Size and position are remembered in this browser.',
  },
  'projectArt.floatViewer.faceTexture': {
    title: 'Face texture intent',
    body: 'This preview is armed for a Level face. Select a region, then Generate Texture. Cancel clears the face intent without spending credits.',
  },
  'projectArt.import': {
    title: 'Import images',
    body: 'Import image files into the currently open Project Art folder. Disabled for Google Drive libraries (read-only) and until a local folder is open.',
  },
  'projectArt.tray': {
    title: 'Generation References tray',
    body: 'Pinned Project Art images that Asset Generation uses as references. Add from selection (+ / Use as Reference); remove with × on a thumb.',
  },
  'projectArt.region.select': {
    title: 'Select Region',
    body: 'Toggle region drawing on the preview, then drag a rectangle. After it is drawn, Edit Region can move each corner so the crop follows a skewed item.',
    tips: 'Send Region auto-composes a Wall Texture (or selected) template prompt. It does not reuse the concept’s original generation prompt. Clear Region removes the selection.',
  },
  'projectArt.region.clear': {
    title: 'Clear Region',
    body: 'Removes the temporary region selection from the preview and from the handoff store.',
  },
  'projectArt.detail.tabs': {
    title: 'Preview tabs',
    body: 'Details: metadata, tags, description. Prompt: editable working generation prompt. Generation: original prompt, provider/model, template, tiling, source region, and cropped-reference provenance.',
  },
  'projectArt.action.useAsReference': {
    title: 'Use as Reference',
    body: 'Pins the selected image(s) into the Generation References tray for Asset Generation. Does not start a job.',
  },
  'projectArt.action.sendToGeneration': {
    title: 'Send to OpenArt',
    body: 'Opens Asset Generation with this image as a reference and the current folder as the Project Art save target. A saved prompt is transferred when present; otherwise you choose a template or enter a prompt in Asset Generation. Prompt/credit checks happen at Estimate / Generate — not here.',
    tips: 'Works for local Project Art and Google Drive images. Drive files are downloaded into project storage before OpenArt runs.',
  },
  'projectArt.action.sendRegion': {
    title: 'Send Region to OpenArt',
    body: 'Crops the selected rectangle and stages that crop as the sole OpenArt --image reference (image2image). Auto-composes a template prompt (default Wall Texture). Does not carry the concept’s original generation prompt. Does not spend credits.',
    tips: 'Requires an active region. Flat tiling templates ask OpenArt to straighten skewed crops. Changing the template in Asset Generation recomposes the prompt (asks before replacing manual edits). Compose Prompt is optional recomposition. Then Estimate / Generate with spend approval.',
  },
  'projectArt.action.generateFaceTexture': {
    title: 'Generate Texture',
    body: 'Crops the selected region and opens OpenArt Asset Generation with a Wall Texture prompt for the armed face. Does not spend credits — Estimate / approve, then Accept to Face.',
    tips: 'Requires an active face intent (Face Texture → Generate Texture…) and a drawn region. The float stays open over AI Assets. Wall Texture prompts ask to straighten perspective-skewed crops.',
  },
  'projectArt.action.sendToMeshy': {
    title: 'Send to Meshy',
    body: 'Opens Meshy Image-to-3D with this image (or the selected region crop) as the reference and the Game Prop preset applied. No text prompt is required. Does not estimate or spend credits.',
    tips: 'For mansion furniture, crop the object or prepare an isolated reference with OpenArt’s 3D Model Reference template first, then Send to Meshy from the OpenArt result.',
  },

  // —— OpenArt / Asset Generation ——
  'openart.model': {
    title: 'Model',
    body: 'OpenArt model for this job, filtered to models that support the selected Mode. Schema fields refresh when the model or mode changes.',
  },
  'openart.mode': {
    title: 'Mode',
    body: 'Text/Image to image, Text/Image to video, Element to video, Preview shot plan, or Generate shot video when the catalog exposes them. Image to image and Image to video need a reference image (use the Reference image stage at the top of Generation Settings).',
    tips: 'OpenArt CLI 0.1.1 can Generate text2image, image2image, text2video, and image2video. Element/shot-plan modes can Estimate only until the CLI can select them.',
  },
  'openart.modeCliLimit': {
    title: 'CLI mode limit',
    body: 'This mode appears in OpenArt’s model catalog and can be cost-quoted, but generate image/video never selects it in CLI 0.1.1. Generate stays disabled so we never invent API flags.',
  },
  'openart.promptTemplate': {
    title: 'Prompt template',
    body: 'Category template that defines production-quality framing (what to generate, preserve, and exclude), technical constraints, output type, and whether tiling language applies. Includes Interior and Outdoor Environment Concept, wall/floor/ceiling textures, props, Character, 3D Model Reference, Sprite, and more. Selecting a template auto-composes the Prompt field.',
    tips: 'Outdoor Concept is style-neutral — it does not inject Victorian Gothic or other project art-direction. Style comes from the Prompt text (Compose, hand edit, or a transferred Project Art prompt). If you edited the prompt manually, you will be asked before a template change replaces it.',
  },
  'openart.generatePrompt': {
    title: 'Compose Prompt',
    body: 'Rebuilds the editable Prompt from the selected template’s framing, optional instructions, and region/crop context. Use after changing instructions or when you want a clean template body. Not required after Send Region or after changing the template (those already compose). Tiling sentences still come from the Tile checkboxes at submit time.',
    tips: 'Compose Prompt does not add a separate mansion/Gothic art-direction layer. Edit the Prompt field (or clear a transferred library prompt) to change style.',
  },
  'openart.prompt': {
    title: 'Prompt',
    body: 'Editable working prompt — the subject and style OpenArt will generate. Final submitted text is this field plus tiling from the checkboxes (see Final submitted prompt). Manual edits stay until you change template (with confirm) or click Compose Prompt. Attach references on the Reference image stage at the top of Generation Settings (not in this field).',
    tips: 'Hand-type or Compose for a fresh image. Transferred Project Art prompts may still contain older Gothic mansion wording — edit or replace them when you want a different look.',
  },
  'openart.savePrompt': {
    title: 'Save Prompt',
    body: 'Persists the working prompt into Project Art metadata and can attach it to the source library item for reuse.',
  },
  'openart.tiling': {
    title: 'Tiling options',
    body: 'Tile Horizontal / Tile Vertical append seamless-tiling language to the final submitted prompt (once). Use these checkboxes only — there are no duplicate tiling controls elsewhere.',
    tips: 'Both on → bidirectional tiling. Neither → no tiling sentence. Existing tiling wording in the body is not duplicated.',
  },
  'openart.estimate': {
    title: 'Estimate',
    body: 'Asks OpenArt for the credit cost of the current model, mode, and settings without spending.',
  },
  'openart.generate': {
    title: 'Generate…',
    body: 'Starts an OpenArt job after an explicit spend-approval confirmation. Never auto-spends credits. After a completed run, Generate re-estimates first so a spent estimate is never reused.',
    tips: 'Requires a connected CLI session and a non-empty prompt (plus reference when the mode needs one). Generates from whatever is in the Prompt field (composed and/or hand-edited).',
  },
  'openart.importTexture': {
    title: 'Import Texture',
    body: 'Registers the current generation result as a project texture asset for use in materials and the level.',
  },
  'openart.importVideo': {
    title: 'Import to Videos',
    body: 'Copies the staged OpenArt video into Content Browser under Videos/ as a video asset.',
  },
  'openart.acceptToFace': {
    title: 'Accept to Face',
    body: 'Imports the OpenArt result as a texture + material and assigns that material to the brush face armed by Generate Texture… Returns to the Level Editor.',
    tips: 'Same import path as Create Material, plus faceMaterials assignment. Cleared after apply.',
  },
  'openart.createMaterial': {
    title: 'Create Material',
    body: 'Creates a material asset from the imported (or importable) generation result texture.',
  },
  'openart.saveProjectArt': {
    title: 'Save to Project Art',
    body: 'Enabled after an image result. Writes the generated image into the Project Art Library — the folder from Send to OpenArt when set, otherwise the library root — then opens Project Art. Action buttons sit under the preview so they stay above the app status bar.',
    tips: 'Disabled until Generate completes with a staged image. Does not use the legacy Concept Library Save Concept path.',
  },
  'openart.discard': {
    title: 'Discard result',
    body: 'Clears the current OpenArt preview/result from the session without deleting imported project assets.',
  },

  'content.search': {
    title: 'Search Assets',
    body: 'Filters assets in the current Content Browser folder by name, id, type, or tags.',
  },
  'content.importTexture': {
    title: 'Import Texture',
    body: 'Imports PNG/JPEG/WebP/GIF/KTX2 textures or HDR/EXR environment maps into the project registry. HDR/EXR go under Environments and can be assigned in World Settings → Scene Lighting.',
  },
  'content.importMesh': {
    title: 'Import Mesh',
    body: 'Imports GLB/GLTF, FBX, OBJ, STL, PLY, Collada (.dae), or USDZ. Foreign formats convert to GLB for the production pipeline; the original source file is stored alongside. Unsupported features are reported as import notes. Units: meters in file, 100 editor units per meter.',
    tips: 'Click a mesh to inspect, simplify, generate LODs, or export. Source registry assets are never overwritten by simplify/LOD.',
  },
  'content.newMaterial': {
    title: 'New Material',
    body: 'Creates a material asset and bakes a lit-sphere thumbnail for the Asset Viewer grid using the same studio lighting as the detail preview (so metal/glass read correctly). If a texture is selected, it becomes the base color map. Older CPU thumbs upgrade automatically when the registry loads.',
  },
  'content.createPrefab': {
    title: 'Create Prefab',
    body: 'Creates a prefab asset from the current level selection (actors plus descendants), including cells and nested prefab instances.',
  },
  'content.gridView': {
    title: 'Grid View',
    body: 'Shows Asset Viewer assets as a thumbnail grid. Prefabs bake a WebGL preview (or reuse a mesh thumb) so they are not blank Pf badges.',
  },
  'content.listView': {
    title: 'List View',
    body: 'Shows Asset Viewer assets in a compact list.',
  },
  'content.asset': {
    title: 'Project Asset',
    body: 'Single click selects the asset (highlight + Details panel) for assigning. Double-click opens it in its editor: pictures open Edit Image, videos and timelines open Movie Works, levels open, Skyboxes open the Skybox Editor float (tiles use a globe icon), materials open the Material Editor, skeletal meshes open Avatars, and static meshes, prefabs and the rest open a preview window. Shift+click for a range, Ctrl/Cmd+click to toggle, Alt+click to remove. Drag meshes or prefabs into the viewport to place them. Drag a material onto a face (poly) to paint that surface, or onto empty selection space to apply to the selected actor.',
    tips: 'Right-click: Rename… (display name; id and path stay put), Duplicate (Name Copy), Move To Folder (moves the file on disk), Navigate to Asset Folder, Open in Explorer. Levels use Rename Level… / Delete Level… instead. Multi-select Move To Folder moves every selected asset. You can also drag a tile onto a Content Browser folder to move it there (not onto a Category header; levels and built-in controllers stay put).',
  },

  // —— Asset Viewer ——
  'details.asset': {
    title: 'Asset Details',
    body: 'Content Browser selection in Details: texture/mesh/material type editors. Double-click a texture in the Asset Viewer to open Edit Image; right-click → Open Preview opens the Texture Editor.',
  },
  'details.textureEditor': {
    title: 'Texture Editor',
    body: 'Floating dock tab. Unit grid (1 UV = 100 eu). WASD/LMB pan, wheel zoom, Reset view; sidebar Collapse All.',
  },
  'assetViewer.clear': {
    title: 'Close Preview',
    body: 'Closes the asset preview window.',
  },
  'assetViewer.preview': {
    title: 'Asset Preview',
    body: 'Live preview of the selected texture, material, or mesh in Details (or the larger temporary window when you click an asset). Esc or Close dismisses the window.',
  },
  'assetViewer.generateMeshIcon': {
    title: 'Generate Icon',
    body: 'Saves the current mesh preview camera view as the Asset Viewer thumbnail (square PNG). Orbit/pan/zoom first to frame the shot you want.',
  },
  'assetViewer.meshTools': {
    title: 'Mesh Asset Tools',
    body: 'Batch 7 tools: inspection (tris/verts/materials/bounds/relationships), non-destructive SimplifyModifier preview/save, auto LOD derived assets, and format export (GLB/GLTF/OBJ/STL/PLY/USDZ). Compression decode (DRACO/Meshopt/KTX2) is local; encode authoring is deferred.',
    tips: 'Simplified and LOD meshes are always new derived assets — the source GLB stays intact.',
  },
  'assetViewer.pivot': {
    title: 'Default Placement Pivot',
    body: 'Stores meta.defaultContentOffset for future mesh placements. Interactive Pivot Edit in the preview uses the translation gizmo; geometry stays fixed while the proposed pivot moves. Apply writes meta; Cancel/Escape discard the draft. Does not rewrite the source GLB and does not move actors already in levels.',
    tips: 'RGB axes mark the imported origin; gold marks the proposed placement pivot. Rot Y / Scale preview spins around that pivot without saving.',
  },
  'assetViewer.pivotEdit': {
    title: 'Asset Viewer Pivot Edit',
    body: 'Enables the translation gizmo on the mesh preview. Drag axes (with optional 25 eu snap), edit XYZ, or use presets. Apply saves defaultContentOffset for future placements only; Cancel or Escape restores the last saved meta.',
  },
  'details.staticMesh.autoLod': {
    title: 'Generate Auto LOD',
    body: 'Runs SimplifyModifier at default ratios (100% / 50% / 25%), saves L1/L2 as derived mesh assets, and assigns Static Mesh LOD distances. Collision stays on the actor collider and is independent of visual LODs.',
  },
  'assetViewer.editInMaterials': {
    title: 'Edit in Materials…',
    body: 'Opens the Materials workspace with this material selected for draft editing (Save / Cancel). Does not change the level until you assign the material to actors or faces.',
  },
  'assetViewer.generateMaterialIcon': {
    title: 'Generate Icon',
    body: 'Saves a center crop of the live material preview as the Asset Viewer thumbnail (square PNG) — same lighting and framing you see. Orbit/zoom first to frame the shot you want.',
  },
  'assetViewer.thumbSize': {
    title: 'Thumbnail Size',
    body: 'Scales Asset Viewer grid thumbnails. Preference is saved with the workspace layout.',
  },
  'texture.inspector': {
    title: 'Texture Inspector',
    body: 'Asset-level sampling (wrap, mag/min filter, mipmaps, anisotropy, color space) and transform (repeat, offset, rotation, center, flipY). Draft changes preview live; Apply writes texture meta and clears the GPU texture cache. GPU memory shown is an estimate, not a live query.',
    tips: 'Compressed KTX2 disables generateMipmaps and flipY. Sampling is shared by texture asset id — duplicate the asset for independent filters.',
  },
  'texture.transform': {
    title: 'Texture Transform',
    body: 'Asset-default UV matrix on the texture (repeat/offset/rotation/center). Center defaults to (0,0) like Three.js so repeat/rotation stay origin-anchored with brush density UVs. Distinct from surface face UV (Layer 1) and material UV (Layer 2). Material UV multiplies on top of the asset transform once.',
  },
  'materials.uvChannels': {
    title: 'UV Channels',
    body: 'Per-map geometry UV set (Three.js Texture.channel, UV0–UV3). Defaults are UV0; set AO/lightMap to UV1/UV2 when geometry has those sets. Missing channels warn at bind time. Does not bake lighting.',
  },
  'materials.uvLayers': {
    title: 'Material UV Layers',
    body: 'Layer 0 = authored geometry UVs. Layer 1 = per-face/surface UV. Layer 2 = material uvScale/offset/rotation applied to all maps. Texture Asset Viewer transform sits under Layer 2 and must not be double-applied.',
  },

  // —— Viewport chrome ——
  'viewport.camera': {
    title: 'Camera Mode',
    body: 'Perspective, isometric, or orthographic views (Top/Bottom/Front/Back/Left/Right) for this pane. Use Ctrl+1–9 / 1–9 for camera bookmarks (see Camera Bookmarks help).',
    tips: 'Ctrl+1–9 stores this pane’s view on the level (Save to keep); 1–9 recalls it. Perspective: hold Ctrl + move to orbit · Alt+Move/Rotate/Scale duplicates · RMB drag looks · LMB+RMB drag moves (strafe/up-down, no turn) · MMB measures · Shift+MMB pans · WASD free-fly. Ortho: RMB orbits.',
  },
  'viewport.cameraBookmarks': {
    title: 'Camera Bookmarks',
    body: 'Ctrl+1–9 (Cmd on macOS) stores the active viewport pane’s camera mode, position, and framing on the level. Press 1–9 alone to jump back. Undo clears a store. Save the level to keep bookmarks in the map JSON.',
    shortcut: 'Ctrl+1–9 / 1–9',
    tips: 'Numpad works too. Empty slot status tells you to Ctrl+# first. Not used in Play or the standalone player. Help → Keyboard Shortcuts… lists them under Camera.',
  },
  'viewport.display': {
    title: 'Display Mode',
    body: 'Shading for this pane: Lit, Unlit, Untextured, Wireframe, or Solid+Edges. Untextured hides surface maps and keeps lighting, so form stays readable. Defaults to Lit (solid mesh) for every camera mode, including ortho. Switching Cam resets to Lit; Wireframe stays available here.',
  },
  'viewport.showGrid': {
    title: 'Show Grid',
    body: 'Shows or hides the construction grid for this viewport pane. The Grid icon on the pane does the same. Game View (G) leaves the grid as you set it. Cell size stays on the Level top bar. Snap is the icon beside the Grid button and Show → Grid snap.',
    tips: 'On by default. Remembers per pane until you toggle it or reset viewport prefs. Snap still uses the top-bar Grid size when the overlay is hidden.',
  },
  'viewport.gameView': {
    title: 'Game View',
    body: 'Hides editor helpers in this viewport only — Unreal-style Game View. Does not move the camera or switch to Play. Selection gizmo, bounds, and tint stay. The construction grid stays as the Grid button left it. Off by default; remembers per pane. G toggles the active pane (Shift+G is still Snap). Edit → Settings → Game View chooses what G hides. W/E/R move, rotate, and scale actors.',
    shortcut: 'G',
  },
  'viewport.showFog': {
    title: 'Show Fog',
    body: 'Toggles distance fog for this viewport pane only. Does not change World Settings fog authorship. Mist particles are authored in World Settings → Fog (always previewed when enabled).',
    tips: 'Off by default in orthographic panes (they also use a dark editor clear instead of the map background). Perspective and Play keep authored fog unless you turn Show → Fog off.',
  },
  'viewport.showLensflare': {
    title: 'Show Lensflare',
    body: 'Toggles light lensflares for this viewport pane only. Does not change which lights have lensflare enabled in Details.',
    tips: 'On by default in perspective. The Show row is omitted in orthographic / isometric panes — flares are perspective-only. Play always shows authored flares.',
  },
  'viewport.showPostProcessing': {
    title: 'Show Post-Processing',
    body: 'Toggles map post-processing preview for this viewport pane only. Needs map Post Processing enabled (or an effect checked) and Editor Preview on.',
    tips: 'Perspective Lit only — the Show row is omitted in ortho / Unlit / Wireframe. Each perspective Lit pane can show or hide PP independently.',
  },
  'viewport.layout': {
    title: 'Viewport Layout',
    body: 'Open the layout chip to pick an image chip for one, two, three, or four panes. The same layout applies to the other displays. Each pane still has its own Cam, View, Show, a Grid icon, a Snap icon, and a Reset icon the same size as Maximize. Snap and Show → Grid snap start on. A maximize icon sits in the upper-right of a split pane.',
    tips: 'Also under View → Viewport Layout. Sky Works still opens as one pane; choosing a layout there updates the shared layout. The maximize icon is hidden when the pane already fills the display. Space restores a maximized pane (jumps in Play).',
  },
  'viewport.reset': {
    title: 'Reset Camera',
    body: 'The circular-arrow icon, the same size as Maximize, restores this pane’s resting orientation and default zoom for its camera mode (home pose + frustum / distance).',
    tips: 'Different from Focus (F), which frames the current selection. Camera bookmarks (Ctrl+1–9) store custom views on the level instead of the fixed home pose.',
  },
  'viewport.maximize': {
    title: 'Maximize Pane',
    body: 'Expands this viewport pane to fill the display. Hidden when the pane already fills the display.',
    shortcut: 'Space',
    tips: 'Also Window → Maximize Active View. Space restores a maximized pane; Space jumps in Play. Picking a layout chip also leaves maximize.',
  },
  'viewport.focus': {
    title: 'Focus Selection',
    body: 'Frames the selected actors in the active viewport pane.',
    shortcut: 'F',
    tips: 'View → Focus Selection. Use pane Reset for a fixed home view instead.',
  },

  // —— Panels / settings ——
  'panel.tutorials': {
    title: 'BloodBound Academy',
    body: 'Paper lesson catalog (educational — not level data or editor chrome). Opens from Help → Academy…. While a lesson or tour tip is showing, Academy hides so it does not cover the viewport. When you finish a lesson it reopens, marks that lesson Done, and lets you Exit or pick another.',
    tips: 'Also Window → Show Academy. Floating notepad (not a dock tab). Covers building, workspace, organizing, layers, meshes/tools, fog/PP, Project Art, and Asset Generation.',
  },
  'panel.tutorials.tour': {
    title: 'Tour all Academy',
    body: 'Academy → Tour all lessons (or Help → Tour all Academy…) walks every lesson and tip. Each tip is shown, then the instruction is performed on the practice level so you can see the change. A top banner shows progress while Academy stays hidden. The full catalog tour does not mark lessons Done. Esc, the banner Stop, or Help → Stop Academy Tour cancels and restores your project.',
    tips: 'Use Tour on a single lesson row to auto-walk only that lesson (marks Done when finished), or click the lesson to practice yourself. Set Speed (0.5×–3×) beside Tour all or on the tour banner; it persists.',
  },
  'panel.tutorials.tourSpeed': {
    title: 'Academy tour speed',
    body: 'Playback speed for Academy Tour (0.5×–3×). Faster shortens tip waits and cursor/orbit motion. Saved with tutorial progress and adjustable on the tour banner while a tour runs.',
    tips: '1× is the default. Change before or during a tour.',
  },
  'panel.tutorials.tourLesson': {
    title: 'Tour this lesson',
    body: 'Auto-walks every tip in this lesson: orbits/picks in the viewport and performs the steps. When it finishes, Academy reopens and the lesson is marked Done. Esc or Stop cancels.',
    tips: 'Click the lesson title/summary to practice the tasks yourself instead.',
  },
  'panel.layers': {
    title: 'Layers',
    body: 'Hierarchical authoring layers for organizing the level. Set Active for new actor membership; eye/lock/solo filter the viewport in edit mode only. Drag Outliner actors onto a layer to assign. Nested visibility/lock is self ∧ ancestors; solo restores the prior hidden map when cleared. Lock blocks edits through shared command paths (not only disabled UI); Layers controls stay available so you can unlock.',
    tips: 'Open from the Layers button left of Grid on the Level Editor toolbar (floats top-right) or Window → Show Layers. The button lights while the panel is open. Duplicate keeps source membership; new create/prefab place uses Active. Prefab assets strip map layer IDs. Not mapped to THREE.Layers.',
  },
  'layers.new': {
    title: 'New Layer',
    body: 'Creates a top-level authoring layer. Right-click a layer for New Child Layer, rename, delete (with actor reassignment), or select-all-in-layer.',
  },
  'layers.assignSelection': {
    title: 'Assign Selection',
    body: 'Moves the current selection onto the Active authoring layer (undoable).',
  },
  'layers.row': {
    title: 'Authoring Layer',
    body: 'Click to set Active (new actors join this layer). Double-click to select all actors on the layer. Drag the color swatch: middle of a row nests under it, top/bottom insert lines place beside it. Drop Outliner actors onto a row to assign membership.',
    tips: 'Right-click for rename, recolor, child layer, solo, and delete (actors reassign — never deleted).',
  },
  'layers.visibility': {
    title: 'Layer Visibility',
    body: 'Hides or shows actors on this layer in the edit viewport (self ∧ ancestors). Editor-only — does not change Play or serialized actor.visible.',
  },
  'layers.lock': {
    title: 'Layer Lock',
    body: 'Blocks shared edit paths for actors on this layer (transforms, delete, reparent, and similar). Layers panel controls stay available so you can unlock.',
  },
  'layers.solo': {
    title: 'Solo Layer',
    body: 'Temporarily hides every other layer so only this one is visible. Clearing Solo restores the previous hidden map.',
  },
  'layers.rowAssign': {
    title: 'Assign / Select Layer',
    body: 'With a selection: assigns those actors to this layer. With no selection: selects all actors already on the layer.',
  },
  'outliner.layerFilter': {
    title: 'Filter by Layer',
    body: 'Shows only actors on the chosen authoring layer (and their ancestors for hierarchy context). Does not replace parent-based Outliner tree.',
  },
  'outliner.category': {
    title: 'Outliner Category',
    body: 'Section headers for grouping root actors in the Outliner list — they are not part of the actor hierarchy. Actors that follow a category (until the next one) sit under it; click to collapse. Category deletes the header only. Drag actors onto a category to place them in that section.',
    tips: 'Use the Category button in the Outliner toolbar. Right-click a category to rename, recolor the icon, or delete.',
  },
  'outliner.collapseAll': {
    title: 'Collapse All',
    body: 'Collapses every Outliner category and parent. Expand All opens only roots (nested hierarchies stay collapsed). Or use a row chevron.',
  },
  'panel.outliner': {
    title: 'Scene Outliner',
    body: 'Hierarchical list of level actors. Select, hide/lock, reparent by drag, and filter by name or authoring layer. Optional Category headers group root actors in list order (same idea as Content Browser categories). Right-click a Folder to select the whole hierarchy (Select Hierarchy) for group Duplicate/Delete/Focus. Right-click → Move to Folder, Add to New Folder (asks for a name), Navigate to Folder. Right-click → Icon Color… tints the row icon (#rrggbb).',
  },
  'panel.details': {
    title: 'Details',
    body: 'Inspects and edits the current selection (transform, brush, materials, lights, assets). Selecting an actor or asset brings this tab forward. Level ambient/scene/renderer live on the World Settings dock tab. Collapse All folds every Details section (same control as Content Browser / Outliner).',
  },
  'panel.worldSettings': {
    title: 'World Settings',
    body: 'Level-wide Play / Camera (player controller + boom settings), ambient fill, scene background/fog/HDRI, and renderer. Own dock tab beside Details (Window → World Settings). Selecting an actor or asset switches back to Details.',
  },
  'details.collapseAll': {
    title: 'Collapse All',
    body: 'Collapses every Details section. Expand All opens only root sections (nested subsections stay collapsed).',
  },
  'panel.content': {
    title: 'Content Browser',
    body: 'Folder tree of project content under public/assets/, with Category section headers, Collapse All, multi-select, and Icon Color. Pair with Asset Viewer for the selected folder’s assets.',
    tips: 'New / Category / Collapse All sit in the Folders header. Shift/Ctrl/Alt multi-select; drag middle to nest, top/bottom edges to reorder beside.',
  },
  'panel.assetViewer': {
    title: 'Asset Viewer',
    body: 'Grid/list for the Content Browser folder. Sub-folders of the open folder appear first as folder tiles (double-click or Enter opens one, or drag one onto a Content Browser folder to move it; the search box filters them by name). Single-click an asset to select it for assigning; double-click opens its editor. Docks under the Viewport between side panels. Import, drag into the level. Right-click for Rename…, Duplicate, Move To Folder, Navigate to Asset Folder, and Open in Explorer.',
    tips: 'Skybox tiles show a globe icon. Levels use Rename Level… / Delete Level… instead of Rename / Duplicate.',
  },
  'details.pivot.presets': {
    title: 'Pivot Presets',
    body: 'Snaps the actor pivot to bounds presets (center, faces, corners) without moving world geometry. Same idea as Asset Viewer placement-pivot presets.',
  },
  'details.surface.clear': {
    title: 'Clear Surface Selection',
    body: 'Deselects the picked face (edge highlight and Selected Surface controls go away) until you pick again.',
  },
  'details.extrude': {
    title: 'Extrude Face',
    body: 'Creates a new prism brush grown from the selected ConvexBrush face by the Extrude depth.',
    tips: 'Requires Face mode with a face selected.',
  },
  'details.clipPick': {
    title: 'Pick 3 Points',
    body: 'Starts a clip session — click three world points in the viewport to define the cut plane.',
  },
  'details.clipByFace': {
    title: 'Clip by Face',
    body: 'Uses the selected ConvexBrush face as the clip plane instead of three picks.',
  },
  'details.clipCancel': {
    title: 'Cancel Clip',
    body: 'Ends the active clip session without cutting.',
    shortcut: 'Esc',
  },
  'details.material.save': {
    title: 'Save Material',
    body: 'Writes the shared material draft back to the project asset. Other actors using this material update on next bind.',
  },
  'details.material.cancel': {
    title: 'Cancel Material Edits',
    body: 'Discards unsaved changes to this material draft and restores the last saved asset.',
  },
  'details.material.openWorkspace': {
    title: 'Open Materials Workspace',
    body: 'Switches to the Materials workspace for the full library, preview sphere, and PBR map generator.',
  },
  'details.light.shadowReset': {
    title: 'Reset Shadow Defaults',
    body: 'Restores bias, normal bias, radius, blur samples, and shadow camera near/far/size to editor defaults for this light.',
  },
  'details.staticMesh.clearOverrides': {
    title: 'Clear Material Overrides',
    body: 'Removes per-slot material overrides so the Static Mesh uses the asset’s default materials again.',
  },
  'details.staticMesh.clearLod': {
    title: 'Clear LOD Levels',
    body: 'Removes authored LOD distance entries from this actor (does not delete derived mesh assets).',
  },
  'world.scene.clearEnvironment': {
    title: 'Clear Environment Map',
    body: 'Removes the authored HDRI/EXR and returns to RoomEnvironment studio IBL driven by World Ambient.',
  },
  'materials.library.new': {
    title: 'New Material',
    body: 'Creates a new project material asset and opens it in the editor draft.',
  },
  'materials.library.duplicate': {
    title: 'Duplicate Material',
    body: 'Copies the selected material asset into a new id and opens the copy.',
  },
  'materials.library.item': {
    title: 'Material Asset',
    body: 'Select to edit. Drag to reorder or drop onto a category. Right-click for Open / Duplicate / Move to…',
  },
  'materials.library.category': {
    title: 'Material Category',
    body: 'Optional section header (not a Content Browser folder). Drag materials into it; right-click to rename, tint the icon, or delete the header.',
  },
  'materials.library.folder': {
    title: 'Material Folder',
    body: 'Auto section from the asset’s Content Browser folder. Collapse with the chevron or Collapse All. Move assets between folders in the Content Browser.',
  },
  'materials.library.collapseAll': {
    title: 'Collapse All Sections',
    body: 'Collapses every Materials library folder/category. Expand All opens root sections only.',
  },
  'materials.library.showAll': {
    title: 'Show All Materials',
    body: 'Toggle: hide Content Browser folder sections and list every material in one flat list. Manual categories still appear. Toggle off to restore folder grouping.',
  },
  'materials.textureLibrary.item': {
    title: 'Texture Asset',
    body: 'Select to highlight. Double-click (or RMB → Assign as Base Color) to set the open material’s Base Color map. Drag onto any map swatch to assign, or reorder / drop onto a category in this list.',
  },
  'materials.textureLibrary.category': {
    title: 'Texture Category',
    body: 'Optional section header (not a Content Browser folder). Drag textures into it; right-click to rename, tint the icon, or delete the header.',
  },
  'materials.textureLibrary.folder': {
    title: 'Texture Folder',
    body: 'Auto section from the asset’s Content Browser folder. Collapse with the chevron or Collapse All. Move assets between folders in the Content Browser.',
  },
  'materials.textureLibrary.collapseAll': {
    title: 'Collapse All Texture Sections',
    body: 'Collapses every Texture library folder/category. Expand All opens root sections only.',
  },
  'materials.textureLibrary.showAll': {
    title: 'Show All Textures',
    body: 'Toggle: hide Content Browser folder sections and list every texture in one flat list. Manual categories still appear. Toggle off to restore folder grouping.',
  },
  'materials.draft.undo': {
    title: 'Material Draft Undo',
    body: 'Undoes the last finished numeric scrub in this material draft. Separate from Level Undo.',
  },
  'materials.draft.redo': {
    title: 'Material Draft Redo',
    body: 'Redoes a draft-local numeric material adjustment.',
  },
  'materials.draft.cancel': {
    title: 'Cancel Material Draft',
    body: 'Discards unsaved draft edits and reloads the last saved material asset.',
  },
  'materials.draft.save': {
    title: 'Save Material Draft',
    body: 'Writes the material draft to disk. Level actors using this material refresh on the next bind.',
  },
  'materials.previewShape': {
    title: 'Preview Shape',
    body: 'Chooses the Material Editor preview mesh from the shape bar (sphere, cube, plane, cylinder, cone, or torus) without changing the asset.',
  },
  'materials.previewFloor': {
    title: 'Preview Floor',
    body: 'Shows or hides the soft ground disc under the Material Editor preview mesh. Off by choice only — does not change the material asset.',
  },
  'materials.resetGroup': {
    title: 'Reset Material Group',
    body: 'Restores this section’s fields to factory defaults in the current draft (Save to keep).',
  },
  'texture.apply': {
    title: 'Apply Texture Meta',
    body: 'Writes sampling and transform draft values into the texture asset and clears the GPU texture cache so the level reloads them.',
  },
  'texture.reset': {
    title: 'Reset Texture Draft',
    body: 'Restores sampling and transform controls to defaults in the inspector draft (Apply to write).',
  },
  'texture.channel': {
    title: 'Channel View',
    body: 'Isolates R, G, B, A, or full RGBA in the texture preview for sampling diagnostics.',
  },
  'assetViewer.simplify': {
    title: 'Simplify Mesh',
    body: 'Non-destructive SimplifyModifier preview and Save derived — always creates a new mesh asset; source GLB stays intact.',
  },
  'assetViewer.lod': {
    title: 'Generate LOD Assets',
    body: 'Builds simplified L1/L2 derived meshes and default distance entries. Collision stays on the actor collider.',
  },
  'assetViewer.pivot.apply': {
    title: 'Apply Placement Pivot',
    body: 'Saves meta.defaultContentOffset for future mesh placements from this asset.',
  },
  'assetViewer.pivot.cancel': {
    title: 'Cancel Pivot Draft',
    body: 'Discards the interactive pivot draft and exits Pivot Edit.',
    shortcut: 'Esc',
  },
  'assetViewer.pivot.presets': {
    title: 'Placement Pivot Presets',
    body: 'Snaps the proposed defaultContentOffset to bounds presets for future placements.',
  },
  'assetViewer.export': {
    title: 'Export Mesh',
    body: 'Downloads the mesh in the chosen format (GLB/GLTF/OBJ/STL/PLY/USDZ). Never overwrites registry source assets.',
  },
  'creation.dragHandle': {
    title: 'Move Creation Toolbar',
    body: 'Drag to float the toolbox or snap it flush to the Viewport top, left, right, or bottom edge. Near an edge docks; away from edges floats at the pointer.',
  },
  'concept.area.new': {
    title: 'New Concept Area',
    body: 'Creates an area folder for concept images, prompts, and art direction notes.',
  },
  'concept.tabs': {
    title: 'Concepts / Prompts',
    body: 'Toggle the center pane between concept image cards and reusable prompt entries for the selected area.',
  },
  'concept.import': {
    title: 'Import Concept',
    body: 'Imports an image file into the selected Concept Library area (subject to per-area limits).',
  },
  'concept.generate': {
    title: 'Generate Concept',
    body: 'Creates a new concept image for the selected area using the active AI image provider.',
  },
  'concept.prompt.new': {
    title: 'New Prompt',
    body: 'Adds a prompt entry linked to the selected area (and optional concept references).',
  },
  'concept.analyze': {
    title: 'Vision Analysis',
    body: 'Runs vision analysis on the concept image to help seed prompts and metadata when the provider supports it.',
  },
  'concept.area.actions': {
    title: 'Area Actions',
    body: 'Rename, duplicate, or delete the selected Concept Library area. Deleting removes concept images for that area; production textures/materials are untouched.',
  },
  'concept.card': {
    title: 'Concept Card',
    body: 'Reorder concepts, mark a primary reference image, or open the detail inspector for titles, notes, and generation.',
  },
  'concept.detail.save': {
    title: 'Save Concept',
    body: 'Writes title and metadata edits for this concept image back to the library.',
  },
  'concept.generateAsset': {
    title: 'Generate Asset From Concept',
    body: 'Sends this concept (and optional prompt) into Asset Generation — typically OpenArt — with the image staged as a reference when supported.',
  },
  'concept.delete': {
    title: 'Delete Concept',
    body: 'Removes this concept image from the library. Does not delete production textures or materials already imported.',
  },
  'assetViewer.clearPreview': {
    title: 'Clear Preview Spin',
    body: 'Resets temporary Rot Y / Scale preview around the proposed placement pivot without changing saved meta.',
  },
  'viewport.viewHelper': {
    title: 'ViewHelper',
    body: 'Corner axis gizmo on Level perspective panes and on Avatars / Motion Shop / Meshy / Asset mesh preview canvases. Click an axis to animate the camera toward that view around the orbit focus. Hidden in orthographic Level panes and Play. Material Editor preview keeps classic LMB orbit.',
    tips: 'Character/Animation/Meshy/Asset mesh previews match Level: RMB look, LMB+RMB strafe/elevate, Ctrl+move orbit, MMB pan, wheel zoom, WASD/QE after focusing the canvas. LMB does not orbit there.',
  },
  'settings.dialog': {
    title: 'Editor Settings',
    body: 'Appearance, viewport colors, grid, camera feel (orbit / pan / free-fly), Play look sensitivity, and Hover Help. Edit → Settings…',
    tips: 'Use Search to filter settings. Drag the title bar to move. Collapse All / Expand All is at the top. Save as Default stores prefs; Reset Defaults restores them.',
  },
  'settings.search': {
    title: 'Search settings',
    body: 'Filters Editor Settings by label or hint. Matching categories expand; empty ones hide.',
  },
  'settings.saveAsDefault': {
    title: 'Save as Default',
    body: 'Stores the current Editor Settings (including grid size/snap) as your personal defaults for Reset Defaults.',
  },
  'settings.resetDefaults': {
    title: 'Reset Defaults',
    body: 'Restores your saved personal defaults, or factory defaults if none were saved.',
  },
  'settings.camera': {
    title: 'Camera Feel',
    body: 'Orbit speed, Camera Damping, wheel zoom, middle-mouse measure (units in Settings), Shift+middle-mouse pan (default fast), free-fly look/speed/boost, LMB+RMB move (strafe/up-down at fly speed; freelook pauses), and Invert Y. Camera Damping 0 stops orbit and pan when you release. Zoom does not coast.',
  },
  'settings.appearance': {
    title: 'Appearance',
    body: 'UI scale (chrome only, not browser zoom), Asset Viewer grid/list preference, Creation toolbox dock/scale, Open floating windows already tabbed (Texture / Material / Image Editor; Layers always floats), and Show notice dialogs (off keeps Notices on the status bar only). View → Theme switches chrome colors.',
  },
  'settings.cameraDamping': {
    title: 'Camera Damping',
    body: 'How much editor 3D cameras keep drifting after you release orbit or pan. 0 stops immediately; higher values feel floatier. Zoom does not coast. Play cameras are unchanged.',
  },
  'menu.play': {
    title: 'Play In Editor',
    body: 'Same as the toolbar Play button — enters Play mode with the authored level.',
    shortcut: 'Alt+P',
  },
  'menu.selectAll': {
    title: 'Select All',
    body: 'Selects every actor in the current level.',
    shortcut: 'Ctrl+A',
  },
  'menu.deselect': {
    title: 'Deselect',
    body: 'Clears the current actor selection.',
    shortcut: 'Esc',
  },
  'menu.reloadLevel': {
    title: 'Reload Level',
    body: 'Reloads the active level file from disk, discarding unsaved level edits.',
  },
  'menu.saveAs': {
    title: 'Save Level As',
    body: 'Opens the file browser to save the current level as a new .json under this project’s Levels folders.',
  },
  'menu.layouts': {
    title: 'Workspace Layouts',
    body: 'Save, load, rename, or reset docked panel arrangements. Factory Default is protected; dirty rearrangements autosave to Autosaved.',
  },
  'menu.cascade': {
    title: 'Cascade',
    body: 'Stacks the open floating windows on the current workspace so each title bar stays visible. Minimized or maximized windows return to their normal size.',
  },
  'view.theme': {
    title: 'Theme',
    body: 'Switches Grid Works chrome colors: Dark, Graphite, Midnight, High Contrast, or Custom. Edit Custom Theme sets app background, panels, text, accent, selection, and borders.',
  },
  'window.minimizedTray': {
    title: 'Minimized window',
    body: 'Restores this floating window from the tray above the status bar. The chip uses that window’s workspace color.',
  },
  'window.minimizedTrayClose': {
    title: 'Close minimized window',
    body: 'Closes this floating window from the tray.',
  },
};

export function getHelpEntry(id) {
  if (!id) return null;
  return HELP_CONTENT[id] || collapsibleHelpFallback(id);
}

export function listHelpIds() {
  return Object.keys(HELP_CONTENT);
}
