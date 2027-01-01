/** Hover help for Motion Shop v0. */

export const ANIMATION_HELP = {
  'workspace.animation': {
    title: 'Motion Shop',
    body: 'Motion library: left clip list, center preview + Animation Editor, right inspector (side panels full height). Opens as a floating window over Level Editor, Project Art, AI Assets, or Whiteboard, and can dock into that shell. Target is Character or Weapon. Weapon staging selects parts, poses them with the gizmo, and records keys at the playhead. Duplicate, Save, Save As and Rename are on the inspector action bar. Avatars owns the body/rig; this window owns prompting and saved clips.',
    tips: 'Weapon keys stay on the clip. Prefab rest poses and Player attachment stay unchanged. Clips store under public/animations/. Drag the split above the editor to resize.',
  },
  'animation.editorPane': {
    title: 'Animation Editor',
    body: 'Center column under the preview (between Library and Inspector). Transport for the selected library clip and grouped tools: Record / Replace / Delete key for a selected Weapon part; Set In / Out + Recommend; Blend + Match ends; Speed / Reverse / Strip root; then Stop (clear marks) and Okay (bake In–Out). The scrubber shows key ticks for the selected part, loop-end ticks when Loop is on, In/Out marks, and a Loop seam Good/Fair/Poor readout. Weapon key edits stay on the draft until Save. Duplicate, Save As and Rename are on the action bar in the Inspector on the right. Drag the bar above it to resize.',
  },
  'animation.trimIn': {
    title: 'Set In',
    body: 'Marks the trim start at the current playhead. Use Set Out, then Okay to crop and overwrite the saved clip.',
  },
  'animation.trimOut': {
    title: 'Set Out',
    body: 'Marks the trim end at the current playhead. Out must be after In. Okay crops tracks to that range.',
  },
  'animation.applyTrim': {
    title: 'Okay',
    body: 'Bakes the In–Out marks into the selected library clip (crop + retime keys to start at 0) and overwrites the saved JSON after confirm.',
  },
  'animation.clearTrim': {
    title: 'Stop',
    body: 'Clears the In and Out trim marks without changing the saved clip. Does not undo Match ends or other baked edits.',
  },
  'animation.recommendLoop': {
    title: 'Recommend',
    body: 'Suggests In and Out for a clean loop. With marks set (Set In/Out or drag the flags), it frame-matches nearby poses to snap the seam. With no marks, it uses Hips speed to skip end slowdown, then pose-matches. Sets marks only — preview Loop and the seam score, then Okay to bake.',
    tips: 'Drag In/Out near the cycle you want, then Recommend to snap by pose match.',
  },
  'animation.smoothLoopWindow': {
    title: 'Blend window',
    body: 'How many seconds before Out are morphed toward the In pose (Match ends). Match ends also inserts dense frames in that window so the morph is strong and smooth. Wider = longer, softer lead-in; narrower = shorter morph near Out. In itself is not changed.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'animation.smoothLoop': {
    title: 'Match ends',
    body: 'Match Out → In: keeps the In pose, morphs the last Blend seconds so Out equals In, and adds frames in that window for a stronger smooth morph (0↔end when marks are unset). Root XZ is left alone. Overwrites the saved clip after confirm.',
    tips: 'Preview In–Out with Loop on first. Raise Blend if the wrap still pops; lower it if the end of the stride looks mushy.',
  },
  'animation.speedRate': {
    title: 'Speed rate',
    body: 'Playback rate to bake into the clip (0.25×–4×). 1× is unchanged. Faster shortens track times; slower lengthens them. Does nothing until you click Apply.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'animation.speed': {
    title: 'Apply',
    body: 'Bakes the Speed rate into track times and overwrites the saved clip after confirm. Faster shortens the clip; slower lengthens it.',
  },
  'animation.reverse': {
    title: 'Reverse',
    body: 'Reverses the selected clip’s keys in time and overwrites the saved clip after confirm.',
  },
  'animation.stripRoot': {
    title: 'Strip root',
    body: 'Bakes Disable root motion into the saved clip: locks Hips / pelvis / root XZ to the first key (keeps Y). Same idea as the preview checkbox, but permanent on the library file.',
  },
  'animation.transport': {
    title: 'Transport',
    body: 'Play / pause / stop and scrub the selected clip on the target character. With In and Out set, Play stays inside that range (Loop wraps In→Out). Start/End jump to In/Out when marks are set. Selecting a library clip starts playback from the beginning.',
  },
  'animation.duplicate': {
    title: 'Duplicate',
    body: 'Creates a new library clip named “… copy”. When In and Out are set, duplicates that region only (including Match ends already baked into the source). Stop (clear marks) first for a full-clip copy.',
  },
  'animation.saveAs': {
    title: 'Save as',
    body: 'Prompts for a name, then saves a new library clip from the selection. When In and Out are set, it crops the new clip to that region (so a matched loop becomes its own clip). Stop (clear marks) first to copy the full duration.',
  },
  'animation.rename': {
    title: 'Rename',
    body: 'Renames the selected library clip. Same as Rename on the clip in the left list or Selected clip in the inspector.',
  },
  'animation.loop': {
    title: 'Loop',
    body: 'When on, Play repeats: the full clip, or just In→Out when both marks are set. The scrubber shows loop-end ticks (and a light band) at 0 and the clip end when there are no marks. When off, playback stops at the clip end or at Out.',
  },
  'animation.scrubMarks': {
    title: 'Scrubber marks',
    body: 'Labeled flags above the bar: blue L = loop ends (when Loop is on), green In / amber Out = trim marks. Drag In or Out (flag or tick) to move them. The tinted band on the rail is the loop or In–Out region. Drag the scrubber thumb to seek.',
  },
  'animation.loopSeam': {
    title: 'Loop seam',
    body: 'Compares pose samples at the loop start vs end (0↔clip end, or In↔Out when both marks are set). Good / Fair / Poor uses weighted track differences (root position weighted highest). Lower score is cleaner. Use marks to move the seam, then Okay to bake it.',
    tips: 'Preview-only metric on the saved tracks — it does not change the file until you Okay or another edit.',
  },
  'animation.library': {
    title: 'Animation library',
    body: 'Saved clips with Materials-style categories. Category adds a section; Collapse All / Expand All folds the list. Right-click empty list for Category / Refresh; right-click a category to rename, recolor, or delete; right-click a clip for Play / Rename / Delete / Move.',
  },
  'animation.category': {
    title: 'Category',
    body: 'Adds a section header in the clip list (same pattern as Materials / Avatars). Categories organize the list only.',
  },
  'animation.collapseAll': {
    title: 'Collapse All / Expand All',
    body: 'Folds every category section, or Expand All opens root categories only.',
  },
  'animation.inspector': {
    title: 'Animation inspector',
    body: 'Collapsible Target (Character or Weapon), Preview (Light + Disable root motion), Mesh info, Text to Motion, and Selected clip. The action bar has Save, Undo, Redo, New, Duplicate, Save As and Rename; the bottom Animation Editor has play/scrub and clip edits. Show lists Rig, Weights, Grid, Orbit, Sky, and Measuring. View chip sets Wireframe.',
  },
  'animation.collapseSections': {
    title: 'Collapse All / Expand All',
    body: 'Folds every Motion Shop inspector section, or Expand All opens root sections only (nested stay collapsed).',
  },
  'animation.targetKind': {
    title: 'Target',
    body: 'Character stages a skeletal mesh for Text-to-Motion and library preview. Weapon stages a Weapon prefab for part animation. The last pick is remembered like Sky Box.',
  },
  'animation.targetCharacter': {
    title: 'Target character',
    body: 'Character whose mesh and Meshy rig task are used for Text-to-Motion retarget and library preview. Defaults to the first character; swap anytime. The last pick is remembered like Sky Box. Selecting a library clip does not change this. Create characters in Avatars.',
  },
  'animation.targetWeapon': {
    title: 'Target weapon',
    body: 'Weapon prefab staged in Motion Shop. The preview uses the resolved prefab actors at their authored rest poses. Assign saved clips on the Weapon in Prefabs.',
  },
  'animation.saveClip': {
    title: 'Save',
    body: 'Writes the current Weapon clip draft, including recorded keys, to the library file.',
  },
  'animation.undoClip': {
    title: 'Undo',
    body: 'Undoes the last Weapon clip draft edit, including record, replace, delete, and duration.',
  },
  'animation.redoClip': {
    title: 'Redo',
    body: 'Redoes the last undone Weapon clip draft edit.',
  },
  'animation.newWeaponClip': {
    title: 'New',
    body: 'Creates a library clip from the staged Weapon rest pose. Record keys on selected parts, then Save. Assign the clip on the Weapon in Prefabs.',
  },
  'animation.recordKey': {
    title: 'Record key',
    body: 'Writes the selected part pose at the playhead. If a key already sits there, this replaces it. Pause playback, pose with the gizmo, then record.',
  },
  'animation.deleteKey': {
    title: 'Delete key',
    body: 'Removes the selected part keys at the playhead. The clip keeps its other tracks.',
  },
  'animation.clipDuration': {
    title: 'Duration',
    body: 'Clip length in seconds. Recording a key past the end extends duration. Save writes the draft.',
  },
  'animation.targetRig': {
    title: 'Target rig',
    body: 'Detected from bone names on the loaded mesh: Mixamo (Meshy / Tripo Spec=Mixamo) for Animation library clips, Tripo native for Spec=Tripo, or Other. Preview remaps Mixamo clip names onto Tripo-native bones and rescales positions; Spec=Mixamo still binds cleanest.',
  },
  'animation.textToMotion': {
    title: 'Text to Motion',
    body: 'Paid Meshy flow: Text-to-Motion then Animate retarget onto the target character’s Meshy rig. Estimate → confirm spend, then preview plays retarget_clip. Add to library extracts tracks (no mesh) into this library.',
    tips: 'Needs meshyRigTaskId on the character. If missing (e.g. Tripo-only), use Meshy Auto-rig… here first.',
  },
  'animation.meshyAutoRig': {
    title: 'Meshy Auto-rig',
    body: 'Paid Meshy Auto-rig on the target character’s .glb (Tripo or other). Creates a real Meshy rig task id, imports the Meshy-rigged mesh, and updates the character so Text-to-Motion can run. Estimate → confirm spend; does not invent a fake id.',
    tips: 'Prefer this when the character was created from Tripo without a Meshy rig task.',
  },
  'animation.addToLibrary': {
    title: 'Add to library',
    body: 'Extracts animation tracks from the Text-to-Motion preview GLB and saves an engine-neutral clip document linked to the target character and mesh.',
  },
  'animation.disableRootMotion': {
    title: 'Disable root motion',
    body: 'Locks Hips X/Z to the first keyframe so locomotion stays centered in preview. Y bob is kept.',
  },
  'animation.plantFeet': {
    title: 'Plant feet',
    body: 'Preview IK inspector only (not the Measuring Rig bar). After each clip frame, CCD pulls Left/Right feet onto the ground plane. Off by default. Check the box to enable the Feet strength and Floor offset sliders. Not in the standalone player yet.',
    tips: 'Pairs well with Disable root motion on in-place loops.',
  },
  'animation.plantLeft': {
    title: 'Left foot',
    body: 'When Plant feet is on, run CCD on the left UpLeg→Leg→Foot chain only. Off skips the left side.',
  },
  'animation.plantRight': {
    title: 'Right foot',
    body: 'When Plant feet is on, run CCD on the right UpLeg→Leg→Foot chain only. Off skips the right side.',
  },
  'animation.plantFloorOffset': {
    title: 'Floor offset',
    body: 'Horizontal slider (−0.5…0.5 m) added to the plant plane (default y = 0). Shown when Plant feet is checked. Raise or lower where soles target.',
  },
  'animation.plantFeetBlend': {
    title: 'Feet strength',
    body: '0 keeps the animated feet pose; 1 applies full foot-plant CCD. Enabled only while Plant feet is checked.',
  },
  'animation.plantHands': {
    title: 'Plant hands',
    body: 'Preview IK inspector: CCD arm reach toward chest-forward targets (not the floor). Off by default. Check to enable the Hands strength slider. Needs Arm→ForeArm→Hand chains. Not in the player yet.',
  },
  'animation.plantHandLeft': {
    title: 'Left hand',
    body: 'When Plant hands is on, solve the left arm chain. Off skips the left hand.',
  },
  'animation.plantHandRight': {
    title: 'Right hand',
    body: 'When Plant hands is on, solve the right arm chain. Off skips the right hand.',
  },
  'animation.plantHandsBlend': {
    title: 'Hands strength',
    body: '0 keeps the animated arm pose; 1 applies full hand-reach CCD. Enabled only while Plant hands is checked.',
  },
  'animation.lookAt': {
    title: 'Look at camera',
    body: 'Preview IK inspector: CCD aims Head (via Neck when present) toward the preview orbit camera. Off by default. Check to enable Look-at strength. Not in the player yet.',
  },
  'animation.lookAtBlend': {
    title: 'Look-at strength',
    body: '0 keeps the animated head pose; 1 applies full look-at CCD. Enabled only while Look at camera is checked.',
  },
  'animation.clipDetails': {
    title: 'Selected clip',
    body: 'Metadata and rename/delete for the library clip selected on the left.',
  },
  'measuringRig.toggle': {
    title: 'Measuring rig',
    body: 'Show → Measuring on every 3D display. Turns on the Metrics height ruler: Adult / Teenager / Child eye lines (Edit → Settings → Character heights), and wall module 3.0 m. The same flag applies across Level, Avatars, Motion Shop, Sky Works, Visual FX, Materials, Asset Viewer, Light Works, Meshy, and Tripo. Age marks are where eyes should sit.',
    tips: 'Off by default — turn it on when comparing height to the building set. The choice is remembered. Motion Shop Show keeps Rig, Weights, Grid, Orbit, and Sky.',
  },
};
