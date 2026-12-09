# Acceptance — Animation workspace v0

## Ownership split

| Workspace | Owns |
| --- | --- |
| **Characters** | Body: mesh, height, Show Rig / Metrics, ragdoll, Test/* rig-check clips. Rig hierarchy / attachments planned here. |
| **Animation** | Motion: Text-to-Motion prompt, preview, Add to library, rename/delete/duplicate/save-as, Disable root motion, clip list, bottom transport editor |

## Behaviour

- Animation nav item is **live** (top row: library | preview | inspector; resizable **bottom Animation Editor** with play / scrub / loop / Duplicate / Save as / Rename)
- Library of engine-neutral clip JSON under `public/animations/` (`index.json` + `<id>.json`)
- Clip docs store **tracks only** (path / valueType / times / values) — no mesh, no Three.js class names
- **Target character** supplies mesh + `meshyRigTaskId` for retarget and preview
- **Text to Motion → Add to library** extracts `retarget_clip` (or first clip) from the staged preview GLB
- Selecting a library clip **pauses at 0**; Play / scrub in the bottom pane drive the preview (TTM preview still auto-plays)
- **Show Rig** and **Measuring rig** sit on the bar under the workspace tabs. Show Rig is shared with Characters and Meshy. Measuring rig toggles the Metrics height ruler in this preview and in Meshy.
- Characters no longer hosts TTM or the clip library UI
- Materials-style categories + Collapse All on both libraries; RMB on library items (Select, Rename, Delete, Move), empty pane (New/Category/Refresh), detail preview, and inspector

## Out of scope (v0)

- State machines, blend trees, keyframe / track timeline editing
- Retarget authoring UI beyond Meshy Animate
- Level / Play runtime character animation
- Rig hierarchy / attachment editors (Characters backlog)

## Verify

- Automated: `animationClipSchema.test.js`, `measuringRigBar.test.js`, `animationEditorPane.test.js`; help ids `animation.textToMotion`, `animation.addToLibrary`, `animation.editorPane`, `animation.transport`, `animation.duplicate`, `animation.saveAs`, `characters.rigCheck`, `measuringRig.toggle`
- Manual: Animation → pick character → TTM → Add to library → clip in left list; resize bottom editor; scrub / play / Duplicate; Characters → Test/Wave only (no TTM panel); RMB rename/delete on library + detail + inspector
