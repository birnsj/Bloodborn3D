/** Hover help for Animation workspace v0. */

export const ANIMATION_HELP = {
  'workspace.animation': {
    title: 'Animation',
    body: 'Motion library: left clip list, center preview, right inspector with collapsible Target / Preview / Mesh info / Text to Motion / Selected clip. Characters owns the body/rig; this workspace owns prompting and saved clips.',
    tips: 'State machines and timeline editing come later. Clips store under public/animations/.',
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
    body: 'Collapsible Target character, Preview (view/light + Disable root motion), Mesh info, Text to Motion, and Selected clip. Show Rig is the checkbox on the bar under the workspace tabs. Right-click for Generate / Add to library / root-motion toggle / Rename / Delete.',
  },
  'animation.collapseSections': {
    title: 'Collapse All / Expand All',
    body: 'Folds every Animation inspector section, or Expand All opens root sections only (nested stay collapsed).',
  },
  'animation.targetCharacter': {
    title: 'Target character',
    body: 'Character whose mesh and Meshy rig task are used for Text-to-Motion retarget and library preview. Create characters in the Characters workspace.',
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
    body: 'Shows the Metrics height ruler in Characters, Animation, and Meshy previews: eye 1.6 m, Meshy ~1.7 m, import ~1.75 m, and wall module 3.0 m. The same checkbox applies across those screens. Feet stay on the grid; the marks are meters above that plane.',
    tips: 'On by default off — turn it on when comparing character height to the building set. Show Rig on this bar also covers Characters.',
  },
};
