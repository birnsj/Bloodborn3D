# Acceptance — Animation workspace v0

## Ownership split

| Workspace | Owns |
| --- | --- |
| **Characters** | Body: mesh, height, Show Rig / Show Weights / Wireframe / Metrics, ragdoll, Test/* rig-check clips. Rig hierarchy / attachments planned here. |
| **Animation** | Motion: Text-to-Motion prompt, Meshy Auto-rig… when target lacks meshyRigTaskId, preview, Add to library, rename/delete/duplicate/save-as, Disable root motion, clip list, bottom transport editor + clip edits (Trim / Recommend loop / Speed / Reverse / Strip root) |

## Behaviour

- Animation nav item is **live** (library | preview + **Animation Editor** | inspector — editor sits under the preview between the side panels; resizable with play / scrub / loop / Duplicate / Save as / Rename plus clip-level **Set In / Out → Recommend → Match ends → Okay**, **Stop** to clear marks, **Speed + Apply**, **Reverse**, **Strip root** — edits overwrite the saved clip after confirm; Recommend only sets marks; Match ends morphs Out → In over the Blend scrub; Speed rate is a scrub until Apply). With **In and Out** set, **Play stays in that range** (Loop wraps In→Out). Scrubber shows **loop-end ticks** (when Loop is on), **In/Out marks + band**, and a **Loop seam** Good/Fair/Poor readout (0↔end or In↔Out)
- Library of engine-neutral clip JSON under `public/animations/` (`index.json` + `<id>.json`)
- Clip docs store **tracks only** (path / valueType / times / values) — no mesh, no Three.js class names
- **Target character** supplies mesh + `meshyRigTaskId` for retarget and preview (Animation can Meshy Auto-rig a project `.glb` to create the task id when missing)
- **Preview IK** (editor only, inspector section): Plant feet / hands / look-at with per-feature **horizontal** strength sliders (enabled when checked), feet L/R + floor offset — CCD after mixer update; not on the bar; not in the player yet
- **Text to Motion → Add to library** extracts `retarget_clip` (or first clip) from the staged preview GLB
- Selecting a library clip **starts playback from 0**; Pause / Stop / scrub in the bottom pane drive the preview (TTM preview still auto-plays)
- **Show Rig**, **Show Weights**, **Wireframe**, **Show Grid**, **World/Local**, and **Measuring rig** sit on the bar under the workspace tabs. World/Local is the same shared gizmo space as the Level toolbar. Show Rig is shared with Characters and Meshy. Show Weights / Wireframe are Characters + Animation only. Measuring rig toggles the Metrics height ruler in this preview and in Meshy.
- **Material maps** under the preview start collapsed (same strip as Meshy / Tripo / Characters).
- Characters no longer hosts TTM or the clip library UI
- Materials-style categories + Collapse All on both libraries; RMB on library items (Select, Rename, Delete, Move), empty pane (New/Category/Refresh), detail preview, and inspector
- Hover help on Animation Editor controls (transport, Duplicate / Save as / Rename / Loop) and bar overlays; Encyclopedia terms for Characters, Animation, Animation Editor, Show Weights / Wireframe, Measuring rig, Skeleton spec, Material maps

## Out of scope (v0)

- State machines, blend trees, keyframe / track timeline editing
- Retarget authoring UI beyond Meshy Animate
- Level / Play runtime character animation
- Rig hierarchy / attachment editors (Characters backlog)

## Verify

- Automated: `animationClipSchema.test.js`, `measuringRigBar.test.js`, `animationEditorPane.test.js`, `editAnimationClip.test.js`, `loopSeamScore.test.js`, `recommendLoopPoints.test.js`, `skinWeightOverlay.test.js`, `hoverHelp.test.js`, `encyclopedia.test.js`, `scrubParameters.test.js` (Blend / Speed scrub fields); help ids `animation.textToMotion`, `animation.addToLibrary`, `animation.editorPane`, `animation.transport`, `animation.duplicate`, `animation.saveAs`, `animation.rename`, `animation.loop`, `animation.applyTrim`, `animation.recommendLoop`, `animation.smoothLoopWindow`, `animation.speedRate`, `animation.speed`, `animation.reverse`, `animation.stripRoot`, `animation.scrubMarks`, `animation.loopSeam`, `characters.showWeights`, `characters.showWireframe`, `characters.rigCheck`, `measuringRig.toggle`, `meshy.materialMaps`
- Manual: Animation → pick character → TTM → Add to library → clip in left list; resize center editor; scrub / play / Duplicate; Loop on → blue end ticks; Set In/Out or drag flags → Recommend (frame-match near marks) → seam; Okay; Stop clears marks; scrub Blend / Speed then Apply / Reverse / Strip root (confirm overwrite); hover Duplicate / transport / Show Weights; Characters → Test/Wave only (no TTM panel); RMB rename/delete on library + detail + inspector
