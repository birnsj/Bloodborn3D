# Acceptance — Motion Shop (Animation) v0

**2026-12-21:** Motion Shop opens as a floating dockable window over Level Editor, Project Art, AI Assets, or Whiteboard. It does not replace the fullscreen shell.

## Ownership split

| Editor | Owns |
| --- | --- |
| **Avatars** (Characters) | Body: mesh, height, Show → Rig / Weights, View Wireframe, Show → Measuring, ragdoll, Test/* rig-check clips. Rig hierarchy / attachments planned here. |
| **Motion Shop** (Animation) | Motion: Text-to-Motion prompt, Meshy Auto-rig… when target lacks meshyRigTaskId, preview, Add to library, rename/delete/duplicate/save-as, Disable root motion, clip list, bottom transport editor + clip edits (Trim / Recommend loop / Speed / Reverse / Strip root) |

## Behaviour

- Motion Shop nav item is **live** and opens as a floating window (library | preview + **Animation Editor** | inspector — editor sits under the preview between the side panels; resizable with play / scrub / loop / Duplicate / Save as / Rename plus clip-level **Set In / Out → Recommend → Match ends → Okay**, **Stop** to clear marks, **Speed + Apply**, **Reverse**, **Strip root** — edits overwrite the saved clip after confirm; Recommend only sets marks; Match ends morphs Out → In over the Blend scrub; Speed rate is a scrub until Apply). With **In and Out** set, **Play stays in that range** (Loop wraps In→Out). Scrubber shows **loop-end ticks** (when Loop is on), **In/Out marks + band**, and a **Loop seam** Good/Fair/Poor readout (0↔end or In↔Out)
- Library of engine-neutral clip JSON under `public/animations/` (`index.json` + `<id>.json`)
- Clip docs store **tracks only** (path / valueType / times / values) — no mesh, no Three.js class names
- **Target character** supplies mesh + `meshyRigTaskId` for retarget and preview (Animation can Meshy Auto-rig a project `.glb` to create the task id when missing)
- **Preview IK** (editor only, inspector section): Plant feet / hands / look-at with per-feature **horizontal** strength sliders (enabled when checked), feet L/R + floor offset — CCD after mixer update; not on the bar; not in the player yet
- **Text to Motion → Add to library** extracts `retarget_clip` (or first clip) from the staged preview GLB
- Selecting a library clip **starts playback from 0**; Pause / Stop / scrub in the bottom pane drive the preview (TTM preview still auto-plays)
- **Target** is one selector: Character or Weapon, with the matching existing asset picker. Character stages the skeletal mesh. Weapon stages the resolved prefab at its authored rest pose, even when no clip is assigned. Selecting a bound Weapon clip switches Target to that Weapon and leaves Target Character unchanged. Selecting a library clip does not change Target Character.
- Weapon hierarchy rows are selectable. The existing transform gizmo poses the selected preview part. Pose writes stay on preview nodes. Prefab JSON and Player attachment values stay unchanged.
- **New** creates a Weapon clip from the staged rest pose. **Record key** writes or replaces the selected part pose at the playhead. **Delete key** removes that part’s keys at the playhead. Duration can be edited. Pause and scrub, including clip end, keep the preview on that playhead. Keys stay on a draft until **Save**. Undo / Redo cover those draft edits. Duplicate / Save As of a Weapon clip keep null character and mesh ids.
- When Target is Character and the selected clip is a character clip, the center preview stays on the Target character, including Character Prefab attachments and bone-bound sockets. Socket editing stays in Avatars.
- **Show** on the Motion Shop display lists **Rig**, **Weights**, **Grid**, **Orbit**, **Sky**, and **Measuring**. **View** sets Wireframe. **World/Local** stays on the Motion Shop window bar when the Level toolbar is hidden, and uses the same shared gizmo space. Rig is shared with Avatars and Meshy. Weights are Avatars + Motion Shop only. Measuring toggles the Metrics height ruler on every 3D display. Last Show choices are remembered.
- **Material maps** under the preview start collapsed (same strip as Meshy / Tripo / Avatars).
- Avatars no longer hosts TTM or the clip library UI
- Materials-style categories + Collapse All on both libraries; RMB on library items (Select, Rename, Delete, Move), empty pane (New/Category/Refresh), detail preview, and inspector
- Hover help on Animation Editor controls (transport, Duplicate / Save as / Rename / Loop) and Show rows; Encyclopedia terms for Avatars, Motion Shop, Animation Editor, Show Weights / Wireframe, Measuring rig, Skeleton spec, Material maps

## Out of scope (v0)

- State machines, blend trees, curve editor, IK, animation layering
- Retarget authoring UI beyond Meshy Animate
- Level / Play runtime character animation
- Rig hierarchy / attachment editors (Characters backlog). Character Prefab attachments play on the Target character preview; bone assignment stays in Avatars.

## Verify

- Automated: `animationClipSchema.test.js`, `weaponClipPreview.test.js`, `weaponClipKeys.test.js`, `measuringRigBar.test.js`, `animationEditorPane.test.js`, `animationUiStore.test.js`, `editAnimationClip.test.js`, `loopSeamScore.test.js`, `recommendLoopPoints.test.js`, `skinWeightOverlay.test.js`, `hoverHelp.test.js`, `encyclopedia.test.js`, `scrubParameters.test.js` (Blend / Speed scrub fields); help ids `animation.textToMotion`, `animation.addToLibrary`, `animation.editorPane`, `animation.transport`, `animation.duplicate`, `animation.saveAs`, `animation.rename`, `animation.loop`, `animation.applyTrim`, `animation.recommendLoop`, `animation.smoothLoopWindow`, `animation.speedRate`, `animation.speed`, `animation.reverse`, `animation.stripRoot`, `animation.scrubMarks`, `animation.loopSeam`, `animation.targetKind`, `animation.targetWeapon`, `animation.recordKey`, `animation.newWeaponClip`, `characters.showWeights`, `characters.showWireframe`, `characters.rigCheck`, `measuringRig.toggle`, `meshy.materialMaps`
- Manual: Motion Shop → pick character → TTM → Add to library → clip in left list; resize center editor; scrub / play / Duplicate; Loop on → blue end ticks; Set In/Out or drag flags → Recommend (frame-match near marks) → seam; Okay; Stop clears marks; scrub Blend / Speed then Apply / Reverse / Strip root (confirm overwrite); hover Duplicate / transport / Show Weights; Avatars → Test/Wave only (no TTM panel); RMB rename/delete on library + detail + inspector
- Manual 2026-12-29 Weapon clips: the left Library listed Blockout Pistol Fire, Equip, Reload, Holster, and Idle. Selecting Fire loaded the Blockout Pistol, showed the look-only hierarchy with parts and sockets, and advanced playback on the 0.15 s clip.
- Manual 2026-12-31: Motion Shop Target character Lighthouse Keeper, library clip `run`, showed the Character Prefab Verify Cube on the RightHand socket while the clip played.
- Manual 2026-12-31 Weapon authoring: Target Weapon Blockout Pistol previewed with a selectable hierarchy and no clip selected. **New** created **Verify Slide** from the rest pose. Pause and **Go to end** held the playhead. The Slide gizmo posed the part; **Record key**, Undo, Redo, **Delete key**, and **Save** updated the draft. Reopen kept the end pose. Prefab Editor Fire assignment played in editor Play and `player.html?level=combat-test-room` (slide X 0 → about 0.12 m, then rest). Prefab Slide rest stayed `0 / 3.2 / -7`. Player `weaponAttach` stayed `14 / -11 / -32`. Verification clip, Fire assignment, and index were restored afterward.
