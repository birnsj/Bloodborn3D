/** Hover-help for Characters workspace and bind-pose preview overlays. */

export const CHARACTERS_HELP = {
  'workspace.characters': {
    title: 'Characters',
    body: 'Controllers (default Play pawn + collision) and skeletal character bodies. Pick a Controller on the Measuring Rig bar; pick a Character in Details (skeletal only). Left panel is Hierarchy. Center preview; right inspector with Collision / Play / Camera (controller) or Mesh / Preview / Rig check / Ragdoll. The bar has Show Rig, Show Weights, Wireframe, Sky, Measuring rig, Controllers, and grid/snap. Motion prompting lives in Animation.',
    tips: 'First Person is the default Controller. New Character… needs a skeletal mesh (Meshy Auto-rig → Import Model). Material maps under the preview start collapsed.',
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
    body: 'Only skinned / rigged mesh assets appear here (Tripo or Meshy Auto-rig imports, or meshes tagged rigged / meta.hasSkinned). Static props are excluded from Characters.',
    tips: 'Run Auto-rig, then Import Model. An unrigged Tripo or Meshy mesh stays out of this list.',
  },
  'characters.meshRig': {
    title: 'Mesh rig',
    body: 'Detected from bone names on the loaded mesh: Mixamo matches Animation library clips best; Tripo native uses different names (Animation preview remaps + rescales, but Spec=Mixamo still binds cleanest). Also listed under Mesh info.',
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
    body: 'Collapsible sections for character identity, skeletal mesh, preview controls (view/light), mesh stats, Rig check (Test/*), Settings, and Ragdoll. The bar under the tabs has Show Rig, Show Weights, Wireframe, Sky, Measuring rig, Controllers, and grid/snap. Right-click for Rename / Delete / Metrics / Stop.',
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
    body: 'Test ragdoll arms the session and enters Aim mode (camera look + click a bone to shove that part). Or set Force then Apply (hips by default, or the last Aim bone). Reset restores standing immediately. Hinged hips/shoulders/spine/knees/elbows/ankles; limbs collide with the torso and the opposite side. Show collision draws wireframe capsules + floor on the standing pose and during the limp. Settle after a hit also Reset-restores standing when Auto reset is on.',
    tips: 'Hit Test ragdoll and left-click a bone, or set Force then Apply. Restart fall rebuilds without a shove.',
  },
  'characters.ragdollForce': {
    title: 'Ragdoll hits',
    body: 'Test ragdoll arms the session and enters Aim mode (pick the hit bone in the preview). Force and Sim length sit below. Buttons are Apply / Reset: Apply arms and fires; Reset stands up.',
    tips: 'Test ragdoll or Apply to start. In Aim mode, left-click the preview to fire.',
  },
  'characters.ragdollNavAim': {
    title: 'Test ragdoll',
    body: 'Arms the ragdoll session and turns on Aim mode: “Aim mode” label and a red look ray along the camera (XZ). Hover highlights a bone (yellow); left-click fires Apply on that bone along the look direction. Right-click freelooks — it does not open Rename or Delete. Click again to exit Aim mode and disarm. Session-only — not saved on the character.',
    tips: 'RMB look, hover the bone you want, then left-click. Click Test ragdoll again to exit.',
  },
  'characters.ragdollShotTrace': {
    title: 'Show shot trace',
    body: 'Draws a red incoming shot into the hit bone (Force sets length). Aim mode always shows a live look ray (and turns this on). The limp shove continues that same way. Hidden when aim is random and Aim mode is off. Session-only — not saved on the character.',
    tips: 'Turn on Test ragdoll to preview the shot and shove along the camera.',
  },
  'characters.ragdollForceAmount': {
    title: 'Force',
    body: 'Horizontal shove strength for the next Apply (or Aim mode left-click). Shows Force units (0–1.5, saved on the character) and the resulting shove speed (~84 m/s per unit) so you can match weapon knockback. Drag the slider or type the unit value.',
    tips: '0.12 ≈ 10 m/s. Keep it low for a collapse in place; raise it for a harder shove.',
  },
  'characters.ragdollSimSpeed': {
    title: 'Sim speed',
    body: 'Preview clock multiplier for the limp (0.05–2×). Session-only — not saved on the character. Does not change Force or Sim length.',
    tips: 'Lower it to scrub a fall in slow motion; raise it to settle faster while testing.',
  },
  'characters.ragdollForceApply': {
    title: 'Apply force',
    body: 'Arms the ragdoll if needed and fires a hit using the current Force slider. In Aim mode, left-click a bone instead to choose the target; Apply without a recent Aim hit shoves the hips. Uses camera look when Test ragdoll is on.',
    tips: 'Set Force, then Apply or left-click a bone in Aim mode. Reset stands up.',
  },
  'characters.ragdollAutoReset': {
    title: 'Auto reset',
    body: 'When on, the preview Reset-restores standing after the limp stays still for Sim length. When off, the corpse stays down until you hit Reset. Session-only — not saved on the character.',
    tips: 'Uncheck to inspect a finished death pose without it snapping back.',
  },
  'characters.ragdollSimLength': {
    title: 'Sim length',
    body: 'Settle wait before Auto reset: after a hit, once the body is nearly still, wait this many seconds (0.25–8 s) then stand back up. Ignored while Auto reset is off. Does not change how fast the limp plays (that is Sim speed).',
    tips: 'Raise this if auto-Reset feels too quick after a hard shove.',
  },
  'characters.ragdollReset': {
    title: 'Reset',
    body: 'Stops the preview limp and restores the standing pose immediately. You can Apply again right away. Also runs automatically when Auto reset is on and the limp settles (see Sim length).',
    tips: 'Sits next to Apply. Use Restart fall to rebuild the limp in place without a shove.',
  },
  'characters.ragdollPresets': {
    title: 'Ragdoll presets',
    body: 'Built-in starters (Default, Heavy / thud, Light / floaty, Stiff corpse, Dramatic knockback) plus user presets under public/characters/ragdoll-presets/. All built-ins keep joint limits on and enough angular damping that arms stay out of the face on hard hits. Choosing a preset immediately writes its tuning into the sliders (Enable is unchanged). Apply re-applies the current selection after manual tweaks. Save as… stores the current sliders; Delete removes a user preset only.',
  },
  'characters.showRig': {
    title: 'Show Rig',
    body: 'Draws the skeleton over the mesh when the GLB is skinned. The same checkbox on the bar under the workspace tabs applies in Characters, Animation, and Meshy. On by default. Nothing is drawn when the mesh has no skeleton.',
    tips: 'Use after Meshy Auto-rig Import to confirm bones sit inside the mesh. Magenta bone lines draw on top of the mesh.',
  },
  'characters.classicOrbit': {
    title: 'Orbit',
    body: 'Classic preview orbit: left-drag rotates, right-drag pans, wheel zooms (no ViewHelper freelook). Off (default) keeps Level-like navigation — RMB look, LMB+RMB strafe/elevate, Ctrl+move orbit, MMB pan, WASD/QE, corner ViewHelper. Shared on Characters, Animation, Meshy, Tripo, and Tripo Studio.',
    tips: 'Turn Orbit on if you prefer the old LMB spin around the model.',
  },
  'characters.showWeights': {
    title: 'Show Weights',
    body: 'Colors the skinned mesh by bone influence (each bone a different hue, blended by skin weights). Characters and Animation bar only. Off by default. Combines with Wireframe for colored weight edges.',
    tips: 'Use with Show Rig or Wireframe to see which bones drive which parts of the mesh.',
  },
  'characters.showWireframe': {
    title: 'Wireframe',
    body: 'Shows the preview mesh as edges only (same as Preview → Wireframe). Characters and Animation bar only. Off by default. Works together with Show Weights (colored weight edges).',
    tips: 'Handy with Show Rig to see how the mesh wraps the bones.',
  },
  'characters.plantFeet': {
    title: 'Plant feet',
    body: 'Preview IK inspector only (not the Measuring Rig bar). While a Rig check clip plays, CCD plants Left/Right feet on the ground plane. Same as Animation → Preview IK. Check to enable the Feet strength and Floor offset sliders. Not in the player yet.',
  },
  'characters.plantLeft': {
    title: 'Left foot',
    body: 'When Plant feet is on, run CCD on the left leg chain only.',
  },
  'characters.plantRight': {
    title: 'Right foot',
    body: 'When Plant feet is on, run CCD on the right leg chain only.',
  },
  'characters.plantFloorOffset': {
    title: 'Floor offset',
    body: 'Horizontal slider (−0.5…0.5 m) for the foot plant plane. Shown when Plant feet is checked.',
  },
  'characters.plantFeetBlend': {
    title: 'Feet strength',
    body: '0 keeps the animated feet pose; 1 applies full foot plant. Enabled only while Plant feet is checked.',
  },
  'characters.plantHands': {
    title: 'Plant hands',
    body: 'Preview IK inspector: CCD arm reach toward chest-forward targets while a Rig check clip plays. Same as Animation → Plant hands. Check to enable Hands strength.',
  },
  'characters.plantHandLeft': {
    title: 'Left hand',
    body: 'When Plant hands is on, solve the left arm chain.',
  },
  'characters.plantHandRight': {
    title: 'Right hand',
    body: 'When Plant hands is on, solve the right arm chain.',
  },
  'characters.plantHandsBlend': {
    title: 'Hands strength',
    body: '0 keeps the animated arm pose; 1 applies full hand reach. Enabled only while Plant hands is checked.',
  },
  'characters.lookAt': {
    title: 'Look at camera',
    body: 'Preview IK inspector: aim Head toward the preview camera. Same as Animation → Look at camera. Check to enable Look-at strength.',
  },
  'characters.lookAtBlend': {
    title: 'Look-at strength',
    body: '0 keeps the animated head pose; 1 applies full look-at. Enabled only while Look at camera is checked.',
  },
  'characters.showGrid': {
    title: 'Show Grid',
    body: 'Shows or hides the floor grid in the Animation preview. Same style as Show Rig on the bar under the workspace tabs. On by default.',
  },
  'characters.scaleMarks': {
    title: 'Scale marks',
    body: 'Same height ruler as Measuring rig on the bar under the workspace tabs (Adult / Teenager / Child eye lines from Edit → Settings, wall module 3.0 m). Prefer the Measuring rig checkbox; this entry remains for older help links.',
    tips: 'Use Measuring rig on the Characters bar next to Show Rig.',
  },
  'characters.skyRig': {
    title: 'Sky',
    body: 'Checkbox on the bar next to Show Rig (Characters, Animation, and Meshy). Shows the last Sky Box you picked. Unchecked is no sky. The ground disc and the shadow stay on either way. The last Sky Box is remembered for the session when you leave and come back.',
    tips: 'Off until you pick a sky. Pick one in the Sky Box dropdown to turn this on. Uncheck to hide the sky without forgetting that pick.',
  },
  'characters.castShadows': {
    title: 'Cast shadows',
    body: 'Preview-only. The character mesh always casts a shadow onto the ground disc from the key light.',
    tips: 'The ground disc stays visible in Characters, Animation, and Meshy previews.',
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
