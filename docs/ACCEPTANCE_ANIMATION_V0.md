# Acceptance — Animation workspace v0

## Ownership split

| Workspace | Owns |
| --- | --- |
| **Characters** | Body: mesh, height, Show Rig / Metrics, ragdoll, Test/* rig-check clips. Rig hierarchy / attachments planned here. |
| **Animation** | Motion: Text-to-Motion prompt, preview, Add to library, rename/delete, Disable root motion, clip list |

## Behaviour

- Animation nav item is **live** (3-column: library | full-bleed preview | inspector with collapsible Target / Preview / Mesh info / TTM / clip)
- Library of engine-neutral clip JSON under `public/animations/` (`index.json` + `<id>.json`)
- Clip docs store **tracks only** (path / valueType / times / values) — no mesh, no Three.js class names
- **Target character** supplies mesh + `meshyRigTaskId` for retarget and preview
- **Text to Motion → Add to library** extracts `retarget_clip` (or first clip) from the staged preview GLB
- **Show Rig** and **Measuring rig** sit on the bar under the workspace tabs. Show Rig is shared with Characters and Meshy. Measuring rig toggles the Metrics height ruler in this preview and in Meshy.
- Characters no longer hosts TTM or the clip library UI
- Materials-style categories + Collapse All on both libraries; RMB on library items (Play/Select, Rename, Delete, Move), empty pane (New/Category/Refresh), detail preview, and inspector

## Out of scope (v0)

- State machines, blend trees, timeline editing
- Retarget authoring UI beyond Meshy Animate
- Level / Play runtime character animation
- Rig hierarchy / attachment editors (Characters backlog)

## Verify

- Automated: `animationClipSchema.test.js`, `measuringRigBar.test.js`; help ids `animation.textToMotion`, `animation.addToLibrary`, `characters.rigCheck`, `measuringRig.toggle`
- Manual: Animation → pick character → TTM → Add to library → clip in left list; Characters → Test/Wave only (no TTM panel); RMB rename/delete on library + detail + inspector
