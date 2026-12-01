/** Hover-help for Characters workspace and bind-pose preview overlays. */

export const CHARACTERS_HELP = {
  'workspace.characters': {
    title: 'Characters',
    body: 'Controllers (default Play pawn + collision) and skeletal character bodies. Pick a Controller on the Measuring Rig bar; pick a Character in Details (skeletal only). Left panel is Hierarchy. Center preview; right inspector with Collision / Play / Camera (controller) or Mesh / Preview / Rig check / Ragdoll. Show Rig is on the bar. Motion prompting lives in Animation.',
    tips: 'First Person is the default Controller. New Character… needs a skeletal mesh (Meshy Auto-rig → Import Model).',
  },
  'characters.controllers': {
    title: 'Controllers',
    body: 'Play controller assets (built-in First / Third / Isometric plus custom). The Measuring Rig bar dropdown loads a controller’s PlayerPawn hierarchy and Collision capsule into the preview and Details without needing a Character.',
    tips: 'Choose New Controller… in the dropdown to create JSON under Controllers/. Edit Collision in the right panel.',
  },
  'content.newController': {
    title: 'New Controller',
    body: 'Creates a Play controller asset under Controllers/ with a default PlayerPawn hierarchy and collision capsule. Edit it from Characters → Controller dropdown or apply its mode via Details → Apply to World Play.',
  },
  'characters.collision.shape': {
    title: 'Collision shape',
    body: 'Collider primitive for Play physics and the hierarchy wireframe: capsule, sphere, box, or cylinder.',
  },
  'characters.collision.height': {
    title: 'Collision height',
    body: 'Vertical size of the collider in editor units (100 eu = 1 m). For capsules, total height includes the end caps.',
  },
  'characters.collision.radius': {
    title: 'Collision radius',
    body: 'Horizontal radius of the capsule, sphere, or cylinder in editor units.',
  },
  'characters.collision.width': {
    title: 'Collision width',
    body: 'Box collider width (X) in editor units.',
  },
  'characters.collision.depth': {
    title: 'Collision depth',
    body: 'Box collider depth (Z) in editor units.',
  },
  'characters.meshAsset': {
    title: 'Skeletal mesh',
    body: 'Only skinned / rigged mesh assets appear here (Meshy Auto-rig imports, or meshes tagged rigged / meta.hasSkinned). Static props are excluded from Characters.',
    tips: 'Use Meshy Auto-rig → Import Model to add a skeletal mesh.',
  },
  'characters.library': {
    title: 'Character',
    body: 'Details dropdown of skeletal characters (mesh marked skinned / rigged). None keeps Controller-only editing. New Character… creates a character from the first available skeletal mesh.',
    tips: 'Static / non-skinned meshes never appear here. Assign a different skeletal mesh under Mesh after selecting a character.',
  },
  'characters.category': {
    title: 'Category',
    body: 'Adds a section header in the character list (same pattern as Materials / Content Browser). Categories are organization chrome only — they do not change character files.',
  },
  'characters.collapseAll': {
    title: 'Collapse All / Expand All',
    body: 'Folds every category section, or Expand All opens root categories only.',
  },
  'characters.inspector': {
    title: 'Character inspector',
    body: 'Collapsible sections for character identity, skeletal mesh, preview controls (view/light/scale marks), mesh stats, Rig check (Test/*), Settings, and Ragdoll. Show Rig is on the bar under the workspace tabs. Right-click for Rename / Delete / Metrics / Stop.',
  },
  'characters.collapseSections': {
    title: 'Collapse All / Expand All',
    body: 'Folds every Characters inspector section, or Expand All opens root sections only (nested stay collapsed).',
  },
  'characters.rigCheck': {
    title: 'Rig check',
    body: 'Preview-only Test/Idle, Wave, Look, Run generated from the skeleton so you can validate bones without authored clips.',
    tips: 'Not Animation-library assets. Generate and save motions in the Animation workspace.',
  },
  'characters.settings': {
    title: 'Settings',
    body: 'Character authoring settings: height in meters (bind-pose reference). Saved on the character JSON document.',
  },
  'characters.ragdoll': {
    title: 'Ragdoll',
    body: 'Enable runs a meshyrig human limp (preview-only, not saved): hinged spine/knees/elbows/ankles, spherical hips/shoulders, limbs vs torso collision. Show collision draws wireframe capsules + floor. Sim speed is a range slider (session-only) that slows or speeds the fall live. The ragdoll weighs about 70 kg: Death impulse is roughly 12 m/s per unit and Death torque about 250 rad/s per unit on the target body, so keep both low for a collapse in place. Restart fall rebuilds from the rest pose and re-applies the shove.',
    tips: 'Drag Sim speed while Enable is on to scrub the fall. Keep Death torque low. Show collision for capsules. Body collision + joint limits on for a readable limp. Rig check clips stay disabled while ragdoll is on.',
  },
  'characters.ragdollPresets': {
    title: 'Ragdoll presets',
    body: 'Built-in starters (Default, Heavy / thud, Light / floaty, Stiff corpse, Dramatic knockback) plus user presets under public/characters/ragdoll-presets/. Choosing a preset immediately writes its tuning into the sliders (Enable is unchanged). Apply re-applies the current selection after manual tweaks. Save as… stores the current sliders; Delete removes a user preset only.',
  },
  'characters.showRig': {
    title: 'Show Rig',
    body: 'Draws the skeleton over the mesh when the GLB is skinned. The same checkbox on the bar under the workspace tabs applies in Characters, Animation, and Meshy. On by default. Nothing is drawn when the mesh has no skeleton.',
    tips: 'Use after Meshy Auto-rig Import to confirm bones sit inside the mesh. Magenta bone lines draw on top of the mesh.',
  },
  'characters.scaleMarks': {
    title: 'Scale marks',
    body: 'Same height ruler as Measuring rig on the bar under the workspace tabs (eye 1.6 m, Meshy ~1.7 m, import ~1.75 m, wall module 3.0 m). Prefer the Measuring rig checkbox; this entry remains for older help links.',
    tips: 'Use Measuring rig on the Characters bar next to Show Rig.',
  },
  'characters.skyRig': {
    title: 'Sky / ground',
    body: 'Checkbox on the bar next to Show Rig. Turns on a procedural sky and ground disc in Characters, Animation, and Meshy previews. While it is on, the Preview Light slider becomes Sun orbit and rotates the key light with the sky sun.',
    tips: 'Off by default. Use it to read silhouette and ground contact; turn it off for the flat editor backdrop.',
  },
  'characters.castShadows': {
    title: 'Cast shadows',
    body: 'Preview-only. When on, the character mesh casts a shadow onto the ground disc from the key / sun light. Most useful with Sky / ground enabled so the floor can receive the shadow.',
    tips: 'Off by default. Pair with Sky / ground and orbit the sun to check contact shadows.',
  },
  'characters.cameraView': {
    title: 'Camera view',
    body: 'Opens a floating window that shows the live view through the Controllers hierarchy Camera node (FOV / ortho from the active controller Play settings). Drag the title bar to move it, drag the bottom-right corner to resize, and uncheck or press × to close.',
    tips: 'Characters Controllers only. Useful while adjusting boom, camera, or collision to see what Play will frame.',
  },
  'characters.openMetrics': {
    title: 'Metrics…',
    body: 'Opens Help → Encyclopedia on the Building set term (wall, floor, door, character, texture tile). Same glossary as Help → Encyclopedia….',
  },
};
