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
    body: 'Only skinned / rigged mesh assets appear here (Tripo or Meshy Auto-rig imports, or meshes tagged rigged / meta.hasSkinned). Static props are excluded from Characters. You can also drag a skeletal mesh from Asset Viewer onto the Characters preview to assign it.',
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
    body: 'Preview Rapier limp for this character. Test ragdoll enters Aim mode (camera look + click a bone). Or set Force / impulse then Apply (hips by default, or the last Aim bone). Gravity scale, damping, and contact fields below tune how the body falls. Reset restores standing. Show collision draws wireframe capsules + floor. Auto reset stands back up after Sim length once the body settles.',
    tips: 'Hit Test ragdoll and left-click a bone, or set Force then Apply. Restart fall rebuilds without a shove.',
  },
  'characters.ragdollNavAim': {
    title: 'Test ragdoll',
    body: 'Turns on Aim mode: “Aim mode” label and a red look ray along the camera (XZ). Hover highlights a bone (yellow); left-click fires Apply on that bone along the look direction. Right-click freelooks — it does not open Rename or Delete. Click again to exit Aim mode. Session-only — not saved on the character.',
    tips: 'RMB look, hover the bone you want, then left-click. Click Test ragdoll again to exit.',
  },
  'characters.ragdollEdit': {
    title: 'Edit ragdoll',
    body: 'Opens the Ragdoll Editor float for this character: Height / Build / Weight quick setup plus per-joint bend limits (degrees). Click a bone in the preview or pick from the list; a cyan arc shows the allowed hinge range. Limits save on the character and drive Test limp and Play NPC ragdoll. Closes Aim mode while open.',
    tips: 'Start with Height / Build / Weight, then tighten knees or elbows if a limb bends too far.',
  },
  'characters.ragdollEditorView': {
    title: 'Display angles',
    body: 'Left viewport shows the character and collision capsules. Front / Side / Back / Top snap the camera; then drag to orbit, scroll to zoom, right-drag to pan. Red capsules mark overlapping limbs. Standing while idle; live limp helpers after Apply.',
    tips: 'Snap to Side or Top, then orbit for a better look at limb poke-through.',
  },
  'characters.ragdollEditorShade': {
    title: 'Shade',
    body: 'How the character is drawn in the editor viewport: Textured, Untextured, Wireframe, or Capsules only (collision helpers without the mesh). No skybox in this view.',
    tips: 'Capsules only makes overlaps easiest to see.',
  },
  'characters.ragdollEditorFloor': {
    title: 'Floor',
    body: 'Shows or hides the ground disc and grid in the Ragdoll Editor viewport. The white collision-floor helper is never shown here.',
  },
  'characters.ragdollEditorOverlap': {
    title: 'Overlap status',
    body: 'Counts capsule pairs that intersect (skipping jointed links and same-side stacks). Standing uses bind-pose helpers; Live limp uses the falling body.',
  },
  'characters.ragdollHeight': {
    title: 'Height',
    body: 'How tall the body is treated (Child → Adult tall). Writes standing stature on the character and keeps the Height dropdown for reload. Does not clear custom joint limits.',
    tips: 'Match the mesh’s intended age/size before tuning joints.',
  },
  'characters.ragdollBuild': {
    title: 'Build',
    body: 'Capsule thickness for the limp (Slim → Bulky). Mainly radius scale, with a light damping nudge so bulky limbs windmill less.',
    tips: 'Stocky/Bulky first if limbs poke through the torso.',
  },
  'characters.ragdollWeight': {
    title: 'Weight',
    body: 'How heavy the limp feels (Light → Massive). Mainly density scale, with gravity scale nudges for Heavy/Massive.',
    tips: 'Massive for a thud; Light for a floatier fall.',
  },
  'characters.ragdollJointList': {
    title: 'Joint',
    body: 'Hinges from the human ragdoll template that expose bend limits. A • marks joints with a custom override. Selecting here or clicking the bone in the preview updates the arc.',
  },
  'characters.ragdollBendMin': {
    title: 'Bend min',
    body: 'Lower hinge angle in degrees (stored as radians on the character). Measured from the spawn/standing pose along the joint’s hinge axis.',
  },
  'characters.ragdollBendMax': {
    title: 'Bend max',
    body: 'Upper hinge angle in degrees (stored as radians). Tighten max on knees/elbows to stop over-bend; use Test ragdoll → Apply to feel it.',
  },
  'characters.ragdollResetJoint': {
    title: 'Reset joint',
    body: 'Removes the custom override for the selected joint so the built-in template limits apply again.',
  },
  'characters.ragdollShotTrace': {
    title: 'Show shot trace',
    body: 'Draws a red incoming shot line into the hit bone. Length scales with Force. Aim mode always shows a live look ray and turns this on. Hidden when aim is random and Aim mode is off. Session-only — not saved on the character.',
    tips: 'Use with Test ragdoll to preview shove direction before you click.',
  },
  'characters.ragdollForceAmount': {
    title: 'Force',
    body: 'Horizontal shove strength for the next Apply or Aim left-click. Drag the slider or type units (0–1.5, saved on the character). The ~m/s readout is shove speed (~84 m/s per unit) for matching weapon knockback.',
    tips: '0.12 ≈ 10 m/s. Keep it low for a collapse in place; raise it for a harder shove.',
  },
  'characters.ragdollForceApply': {
    title: 'Apply',
    body: 'Fires a hit with the current Force, Death torque, and Impulse up bias. Apply / Reset sit together: Apply starts the limp; Reset stands up. Without a recent Aim bone pick, Apply shoves the hips. With Test ragdoll on, shove follows camera look on XZ.',
    tips: 'Set Force, then Apply — or left-click a bone in Aim mode.',
  },
  'characters.ragdollReset': {
    title: 'Reset',
    body: 'Stops the preview limp and restores the standing pose immediately. You can Apply again right away. Also runs automatically when Auto reset is on and the limp settles (see Sim length).',
    tips: 'Use Restart fall to rebuild the limp in place without a shove.',
  },
  'characters.ragdollAutoReset': {
    title: 'Auto reset',
    body: 'When on, the preview stands back up after the limp stays still for Sim length. When off, the body stays down until you hit Reset. Session-only — not saved on the character.',
    tips: 'Uncheck to inspect a finished death pose without it snapping back.',
  },
  'characters.ragdollSimLength': {
    title: 'Sim length',
    body: 'Settle wait before Auto reset: after a hit, once the body is nearly still, wait this many seconds (0.25–8 s) then stand back up. Ignored while Auto reset is off. Does not change how fast the limp plays (that is Sim speed).',
    tips: 'Raise this if auto-Reset feels too quick after a hard shove.',
  },
  'characters.ragdollSimSpeed': {
    title: 'Sim speed',
    body: 'Preview clock multiplier for the limp (0.05–2×). Session-only — not saved on the character. Does not change Force or Sim length.',
    tips: 'Lower it to scrub a fall in slow motion; raise it to settle faster while testing.',
  },
  'characters.ragdollShowCollision': {
    title: 'Show collision',
    body: 'Draws wireframe ragdoll capsules and the floor plane on the standing pose and while limp. Useful when tuning Capsule radius scale or checking limb self-collision. Session-only — not saved on the character.',
    tips: 'Turn on before Apply so you can see helpers on the standing pose too.',
  },
  'characters.ragdollRestartFall': {
    title: 'Restart fall',
    body: 'Rebuilds the limp simulation in place without applying a new shove. Keeps current Force / tuning. Only available while the ragdoll is active.',
    tips: 'Use after changing Bodies or Contacts mid-fall to see the new setup.',
  },
  'characters.ragdollResetDefaults': {
    title: 'Reset defaults',
    body: 'Restores this character’s ragdoll sliders (Forces / Bodies / Contacts / Sim length) to the built-in Default values. Does not change Aim mode, Show shot trace, Auto reset, or Sim speed.',
    tips: 'Prefer a Preset if you want a named starting point instead of the Default.',
  },
  'characters.ragdollPresets': {
    title: 'Ragdoll presets',
    body: 'Built-in starters (Default, Heavy / thud, Light / floaty, Stiff corpse, Dramatic knockback) plus user presets under public/characters/ragdoll-presets/. Choosing a preset writes its tuning into the sliders immediately (Aim mode / session toggles stay as they are).',
    tips: 'Apply re-applies after manual tweaks. Save as… stores the current sliders; Delete removes a user preset only.',
  },
  'characters.ragdollPresetApply': {
    title: 'Apply preset',
    body: 'Re-writes the selected preset’s Forces / Bodies / Contacts / Sim length onto this character. Use after you changed sliders and want the preset values back.',
  },
  'characters.ragdollPresetSave': {
    title: 'Save as…',
    body: 'Stores the current ragdoll sliders as a new user preset (JSON under public/characters/ragdoll-presets/). Built-ins are never overwritten.',
  },
  'characters.ragdollPresetDelete': {
    title: 'Delete preset',
    body: 'Removes the selected user preset from disk. Built-in presets cannot be deleted.',
  },
  'characters.ragdollGravityScale': {
    title: 'Gravity scale',
    body: 'Multiplies world gravity on ragdoll bodies (Rapier). Higher values make the corpse drop harder and settle faster; lower values float longer.',
    tips: 'Default is above 1 so deaths read weighty without raising Force.',
  },
  'characters.ragdollDeathTorque': {
    title: 'Death torque',
    body: 'Extra spin applied with the death shove. Small values add a natural twist; large values cartwheel the torso. Saved on the character.',
    tips: 'Keep near zero unless you want a spun knockdown.',
  },
  'characters.ragdollImpulseUpBias': {
    title: 'Impulse up bias',
    body: 'How much of the death shove lifts upward versus staying horizontal. 0 is flat knockback; higher values pop the body off its feet.',
    tips: 'Pair with Force when matching an explosive or shotgun lift.',
  },
  'characters.ragdollRadiusScale': {
    title: 'Capsule radius scale',
    body: 'Scales every ragdoll capsule radius. Larger capsules collide sooner (less limb poke-through); too large and limbs jam against the torso.',
    tips: 'Turn on Show collision while you scrub this.',
  },
  'characters.ragdollDensityScale': {
    title: 'Density scale',
    body: 'Scales body mass. Heavier bodies resist Force more and settle with more thud; lighter bodies fly farther for the same shove.',
  },
  'characters.ragdollLinearDamping': {
    title: 'Linear damping',
    body: 'Drag on linear velocity each physics step. Higher values kill slide across the floor sooner after a hit.',
  },
  'characters.ragdollAngularDamping': {
    title: 'Angular damping',
    body: 'Drag on spin. Higher values keep arms and torso from whipping (helps stop hands flopping into the face on hard hits).',
    tips: 'Built-in presets keep this high enough for stable limbs.',
  },
  'characters.ragdollFloorFriction': {
    title: 'Floor friction',
    body: 'Friction between ragdoll capsules and the preview floor. Higher values grip sooner; lower values let the body slide after impact.',
  },
  'characters.ragdollBodyFriction': {
    title: 'Body friction',
    body: 'Friction between ragdoll capsules when limbs hit each other or the torso (self-collision). Higher values reduce slipping through contacts.',
  },
  'characters.ragdollRestitution': {
    title: 'Restitution (bounce)',
    body: 'Bounciness on contacts (0–0.8). 0 is a dead thud; higher values make limbs rebound off the floor or torso.',
    tips: 'Leave at 0 for a corpse-like fall.',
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
