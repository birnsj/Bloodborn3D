# Shared owned-map editing (2026-12-28)

Sky Works and the Prefab Editor now share one set of scene-editing pieces in `src/editor/ownedMap/`. Both are still their own editors. Save formats and the runtime sky backdrop are unchanged. The Level editor and Characters keep their own viewports.

## What is shared

- `OwnedMapViewport.jsx`: canvas, Level-like camera, pane layout, click selection, gizmo moves, Asset Viewer drops and the drop highlight.
- `ownedMapEdit.js`, `ownedMapPlacement.js`, `ownedMapViewPrefs.js`: gizmo editing, drop placement and camera framing.
- `OwnedMapHierarchyPanel.jsx`: the actor tree with folders, search, reordering and a context menu. The left toolbar is **Add**, **Folder**, and **Collapse All**. **Add** opens Shape, and, in the Prefab Editor, Socket. Shape lists the same primitive tools currently shown on the Level Editor toolbar. Folder uses the existing name dialog, defaulting to Folder; Enter accepts that name. New shapes are named by type (`Box`, `Box 1`, `Box 2`). A new item is parented under the current selection. Right-click a socket for Select, Rename, and Delete.
- `useOwnedMapHotkeys.js`: shortcuts pressed inside the editor act on that editor's map. Delete and Backspace remove the selection, Ctrl+D duplicates it, Ctrl+A selects every actor and F frames the selection. W/E/R, Tab, the grid keys and Save All still work. Level-only shortcuts (G, U, P, Escape, Space, camera bookmarks) and the Level fly camera ignore key presses made in these editors. Save All aside, Ctrl+S there saves only that editor's unsaved draft.

## What each editor adds

- **Sky Works** (`skybox/SkySceneWorkspacePreview.jsx`, `skybox/skySceneViewportAddon.js`): the draft sky and clouds, the look spheres and wire dome, and the 250 m camera range. Skybox and texture drops go to the stage so they still change the draft look.
- **Prefab Editor** (`prefabs/PrefabEditorPreview.jsx`, `prefabs/prefabEditorDrop.js`): refuses dropping a prefab that would nest the open prefab inside itself. Opening a Weapon prefab frames its actors. Sockets are a Prefab-only viewport addon and hierarchy list.

A new scene-editing feature for both editors goes in the owned-map modules. A feature for one editor is passed in through the viewport props (`createSceneAddon`, `acceptsDrag`, `dropOptions`, `checkPrefab`).

## Scaling and Avatars drops

R always shows the axis scale gizmo in these editors, including for brushes. The Level editor keeps its own face-resize toggle.

Avatars places drops with `placeOwnedMapDrop`, so a prefab instance arrives with its parent's contents.

## Status messages

Asset Browser `setStatus` and `notify` messages, including placed and refused drops, appear on the status bar through `assets/assetStatusBridge.js`.

## Removed

The unused shell sky-scene session (`beginSkySceneSession`, `endSkySceneSession`, `saveSkySceneAs`, `isSkyScene`), the Level editor's `allowSkyboxActor` flag and the sky-scene `viewportScope`. The Sky Works editing flag went too, so Play, New Level, Open Level, Reload Level and Open Recent stay available while a sky map is open, as they do for the Prefab Editor.

## Testing points

Run these in Sky Works on a skybox with a sky scene, then in the Prefab Editor.

1. The view opens as one perspective pane and shows the scene's actors.
2. Sky Works also shows the draft sky, clouds when set, the two look spheres and the wire dome. Changing rotation or exposure updates that sky.
3. Pan, fly with WASD, and switch the pane layout. The layout mode change applies in this view. With Camera Damping at 0, middle-mouse pan and Ctrl-orbit stop when the mouse stops. A nonzero Camera Damping value coasts pan and orbit. Zoom does not coast.
4. Drag a mesh over the view: the highlight and placement ghost appear. Drag away: both clear.
5. Drop a mesh, a prefab and a particle FX. Each lands under the cursor and appears in the hierarchy.
6. Drop a material. Nothing is placed.
7. Click an actor. It is selected in the hierarchy too. Move, rotate and scale it with W, E and R.
8. In the hierarchy, search, use **Folder** to create a folder (Enter accepts the default name Folder), add a shape from **Add** using the Level Editor primitive list, drag an actor into a folder, rename one and duplicate one. In the Prefab Editor, **Add** also lists Socket. Sky Works **Add** lists Shape only. Delete a socket or actor from the context menu or with Delete, then undo. The toolbar stays on one row: Add, Folder, Collapse All.
9. Select an actor in the open level first, then select one in this editor and press Delete. Only this editor's actor is removed. Ctrl+Z brings it back.
10. Press Backspace inside a text field. The text changes and no actor is deleted.
11. In Sky Works, drop a Skybox asset or sky image. The draft look changes and no actor is placed.
12. In Sky Works on a skybox without a sky scene, drop a mesh. The sky scene opens with that mesh placed.
13. In the Prefab Editor, drop the open prefab onto itself. It is refused.
14. Save, close and reopen. The edits, including folders and parenting, are still there. The Level editor stayed on its own map throughout.
15. Close Sky Works, then check that the Level editor can open levels, run Play and remember its viewport layout.
16. With a level actor selected, use Ctrl+A, Ctrl+D and F in this editor. This editor's actors are selected and duplicated and its camera frames them. Press G, U, P, Escape, Space and 1. The level's selection, tool, actors and camera stay as they were.
17. Place and refuse a drop. Each result appears in the status bar at the bottom of the window.
18. Select a brush, press R once and drag a scale handle. The brush scales.
19. In Avatars, drop a prefab instance whose parent holds actors. The parent's actors are placed on the character's Prefab. This drop saves at once, so remove them afterwards.
20. Make an unsaved edit in a sky scene. Play the level and stop it; the edit is still there. The File menu offers New Level, Open Level, Reload Level and Open Recent, and reloading the level keeps the unsaved sky edit.

## Verification

Automated: `ownedMapViewport`, `ownedMapPlacement`, `ownedMapEdit`, `ownedMapViewPrefs`, `ownedMapHierarchyPanel`, `ownedMapHotkeys`, `prefabEditorDrop`, `skyboxSkySceneAutoOpen` (Sky Works shows the hierarchy and sky-scene viewport before the scene file finishes loading, with the hierarchy disabled until then), `prefabInspectorChrome`, `editorProviderWiring`, `assetBrowserProviderWiring`, `statusBarWorkspace`, `characterPrefabDrop`. `smoke:webgl` step `asset-editor-previews` waits for the Sky Works owned-map canvas while the sky scene is open. Selected actors use Location / Rotation / Scale. Actor deletion is hierarchy, keyboard, and context menu; the inspector has no Delete selected.

Browser (2026-12-28, edits discarded): Sky Works showed the hierarchy, sky, clouds and 250 m camera range; drops highlighted and placed under the cursor, including the first drop from the look preview; gizmo move, folder creation, Delete and Ctrl+Z worked with the level's selected actor untouched. The Prefab Editor placed, selected and deleted actors and refused nesting itself. In both editors Ctrl+A, Ctrl+D and F acted on that editor only, Level-only shortcuts left the level unchanged, and drop results showed in the status bar. One R press scaled a brush in both editors. With an unsaved sky edit open, the File menu offered every level command, and opening another level, reloading it and playing and stopping it kept that edit. Viewport rigs were released when the editors closed. The Avatars drop (19) was checked by tests only, because a live drop saves the character Prefab immediately. Save and reopen (14) and Play (15) still need a manual pass.

Browser 2026-12-29: opening Blockout Pistol in the Prefab Editor framed the gun without Reset, listed the five parts and Grip / Muzzle / Mag sockets, and drew socket helpers. A Mag move and Undo left the prefab unsaved.

Browser 2026-12-30 (edits discarded): Prefab Editor Add listed Folder, Shape, and Socket. Shape listed Box Prim, Plane, Sphere, Capsule, Cylinder, and Cone. Folder opened the name dialog defaulting to Folder, and Enter created Folder. Box then Box 1 parented under the selection, with no Copy suffix. Socket add, context-menu Delete, keyboard Delete, actor context-menu Delete, and Undo worked. The 240 px hierarchy toolbar stayed on one row with Add and Collapse All. Sky Works Add listed Folder and Shape only; adding Box named it Box, and Undo restored the sky scene. Pistol, the sky scene, and the level were not saved.

Browser 2026-12-30 toolbar pass (edits discarded): Prefab Editor and Sky Works show Add, Folder, Collapse All on one row. Folder is no longer on Add. Sky Works Add listed Shape only and placed Box, then Undo. Prefab Editor Folder defaulted to Folder, Enter parented it under Barrel, Box parented under Barrel, Add listed Shape and Socket, socket keyboard Delete and context-menu Delete worked, and Undo restored Blockout Pistol. Pistol, the sky scene, and the level were not saved.

Browser 2026-12-30 inspector pass: Prefab Editor search hid unmatched sections; Collapse All flipped to Expand All; Fire sound, Fire animation, and Hit decal used asset pickers; Cancel restored Pistol. Blockout Pistol Mag and Slide showed Location / Rotation / Scale with no Delete selected. Mag Y 2.2 to 2.3 and Slide Y 3.2 to 3.3 undid. Slide Y 3.3 survived Save, close, and reopen. Player Health kept Remove Health; Player weapon attach Location Y undid. Narrow Prefab inspector wrapped Collapse All onto a second row. Blockout Pistol, Pistol, Player, the sky scene, and the level were restored or left unsaved.
