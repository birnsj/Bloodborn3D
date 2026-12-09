/** Hover help for Animation workspace v0. */

export const ANIMATION_HELP = {
  'workspace.animation': {
    title: 'Animation',
    body: 'Motion library: left clip list, center preview, right inspector, and a resizable bottom Animation Editor (play / scrub / Duplicate / Save as). Characters owns the body/rig; this workspace owns prompting and saved clips.',
    tips: 'Keyframe / track editing comes later. Clips store under public/animations/. Drag the split above the editor to resize.',
  },
  'animation.editorPane': {
    title: 'Animation Editor',
    body: 'Bottom pane under the preview. Transport for the selected library clip (play, pause, stop, scrub, loop) plus Duplicate, Save as, and Rename. Drag the bar above it to resize. No keyframe editing yet.',
  },
  'animation.transport': {
    title: 'Transport',
    body: 'Play / pause / stop and scrub the selected clip on the target character. Loop repeats the clip. Selecting a clip pauses at the start so you can scrub before playing.',
  },
  'animation.duplicate': {
    title: 'Duplicate',
    body: 'Creates a new library clip with the same tracks, named “… copy”, and selects it.',
  },
  'animation.saveAs': {
    title: 'Save as',
    body: 'Prompts for a name, then saves a new library clip with the same tracks as the selection. Use this to keep a variant without overwriting the original.',
  },
  'animation.rename': {
    title: 'Rename',
    body: 'Renames the selected library clip. Same as Rename on the clip in the left list or Selected clip in the inspector.',
  },
  'animation.loop': {
    title: 'Loop',
    body: 'When on, Play repeats the selected clip. When off, playback stops at the end.',
  },
  'animation.library': {
    title: 'Animation library',
    body: 'Saved clips with Materials-style categories. Category adds a section; Collapse All / Expand All folds the list. Right-click empty list for Category / Refresh; right-click a category to rename, recolor, or delete; right-click a clip for Play / Rename / Delete / Move.',
  },
  'animation.category': {
    title: 'Category',
    body: 'Adds a section header in the clip list (same pattern as Materials / Characters). Categories organize the list only.',
  },
  'animation.collapseAll': {
    title: 'Collapse All / Expand All',
    body: 'Folds every category section, or Expand All opens root categories only.',
  },
  'animation.inspector': {
    title: 'Animation inspector',
    body: 'Collapsible Target character, Preview (view/light + Disable root motion), Mesh info, Text to Motion, and Selected clip. The bottom Animation Editor has play/scrub and Duplicate / Save as. The bar under the tabs is Show Rig, Show Weights, Wireframe, Show Grid, and Measuring rig.',
  },
  'animation.collapseSections': {
    title: 'Collapse All / Expand All',
    body: 'Folds every Animation inspector section, or Expand All opens root sections only (nested stay collapsed).',
  },
  'animation.targetCharacter': {
    title: 'Target character',
    body: 'Character whose mesh and Meshy rig task are used for Text-to-Motion retarget and library preview. Defaults to the first character; swap anytime. The last pick is remembered like Sky Box. Selecting a library clip does not change this. Create characters in the Characters workspace.',
  },
  'animation.targetRig': {
    title: 'Target rig',
    body: 'Detected from bone names on the loaded mesh: Mixamo (Meshy / Tripo Spec=Mixamo) for Animation library clips, Tripo native for Spec=Tripo, or Other. Preview remaps Mixamo clip names onto Tripo-native bones and rescales positions; Spec=Mixamo still binds cleanest.',
  },
  'animation.textToMotion': {
    title: 'Text to Motion',
    body: 'Paid Meshy flow: Text-to-Motion then Animate retarget onto the target character’s Meshy rig. Estimate → confirm spend, then preview plays retarget_clip. Add to library extracts tracks (no mesh) into this library.',
    tips: 'Requires a character created after Meshy Auto-rig so meshyRigTaskId is set.',
  },
  'animation.addToLibrary': {
    title: 'Add to library',
    body: 'Extracts animation tracks from the Text-to-Motion preview GLB and saves an engine-neutral clip document linked to the target character and mesh.',
  },
  'animation.disableRootMotion': {
    title: 'Disable root motion',
    body: 'Locks Hips X/Z to the first keyframe so locomotion stays centered in preview. Y bob is kept.',
  },
  'animation.clipDetails': {
    title: 'Selected clip',
    body: 'Metadata and rename/delete for the library clip selected on the left.',
  },
  'measuringRig.toggle': {
    title: 'Measuring rig',
    body: 'Shows the Metrics height ruler in Characters, Animation, Meshy, and Tripo previews: eye 1.6 m, Adult / Teenager / Child (Edit → Settings → Character heights), and wall module 3.0 m. The same checkbox applies across those screens. Animation’s bar keeps Show Rig, Show Weights, Wireframe, Show Grid, and Measuring rig (no Sky / Snap / gizmo). Feet stay on the grid; the marks are meters above that plane.',
    tips: 'On by default off — turn it on when comparing character height to the building set. Show Rig on this bar also covers Characters.',
  },
};
