/** Hover-help for Characters workspace and bind-pose preview overlays. */

export const CHARACTERS_HELP = {
  'workspace.characters': {
    title: 'Characters',
    body: 'Character body library: left list, center preview, right inspector with collapsible Character / Mesh / Preview (Show Rig, scale marks, Metrics) / Mesh info / Rig check / Settings / Ragdoll. Motion prompting and the clip library live in the Animation workspace.',
    tips: 'Create from Content Browser skeletal meshes or Meshy Auto-rig → Import → Create Character.',
  },
  'characters.meshAsset': {
    title: 'Skeletal mesh',
    body: 'Only skinned / rigged mesh assets appear here (Meshy Auto-rig imports, or meshes tagged rigged / meta.hasSkinned). Static props are excluded from Characters.',
    tips: 'Use Meshy Auto-rig → Import Model to add a skeletal mesh.',
  },
  'characters.library': {
    title: 'Character library',
    body: 'List of character documents with Materials-style categories. Use Category to add a section; Collapse All / Expand All folds the list. Right-click empty list for New / Category / Refresh; right-click a category to rename, recolor, or delete; right-click a character for Select / Rename / Delete / Move.',
  },
  'characters.category': {
    title: 'Category',
    body: 'Adds a section header in the character list (same pattern as Materials / Content Browser). Categories are organization chrome only — they do not change character files.',
  },
  'characters.collapseAll': {
    title: 'Collapse All / Expand All',
    body: 'Folds or opens every category section in the character library list.',
  },
  'characters.inspector': {
    title: 'Character inspector',
    body: 'Collapsible sections for character identity, skeletal mesh, preview controls (view/light/Show Rig/scale marks), mesh stats, Rig check (Test/*), Settings, and Ragdoll. Right-click for Rename / Delete / Metrics / Stop.',
  },
  'characters.collapseSections': {
    title: 'Collapse All / Expand All',
    body: 'Folds or opens every section in the Characters inspector.',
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
    body: 'Draws a SkeletonHelper over the bind-pose mesh when the GLB has a SkinnedMesh. On by default in Characters. Disabled when the selected mesh has no skeleton.',
    tips: 'Use after Meshy Auto-rig Import to confirm bones sit inside the mesh. Magenta bone lines draw on top of the mesh.',
  },
  'characters.scaleMarks': {
    title: 'Scale marks',
    body: 'Shows colored height lines at Metrics heights: eye 1.6 m, Meshy ~1.7 m, import ~1.75 m, and wall module 3.0 m. The mesh stands on the preview grid (y = 0); marks are meters above that plane and the ruler sits on a grid cell line. Legend lists the same marks under the toolbar.',
    tips: 'On by default in Characters. Compare the mesh height to the building-set scale.',
  },
  'characters.openMetrics': {
    title: 'Metrics…',
    body: 'Opens Help → Encyclopedia on the Building set term (wall, floor, door, character, texture tile). Same glossary as Help → Encyclopedia….',
  },
};
