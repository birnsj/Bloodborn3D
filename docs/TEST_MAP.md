# Test Map — what protects what

Tests are named by build phase. This maps them to features. Manual sections refer to
[`MANUAL_LEVEL_EDITOR_ACCEPTANCE_CHECKLIST.md`](./MANUAL_LEVEL_EDITOR_ACCEPTANCE_CHECKLIST.md) (A–G).
Automated tests run in Node (no GPU). A few run React components in jsdom (see "UI component tests" below); anything visual still relies on the manual checks.

Last verified: 1697 tests / 199 files passing; build passes (editor + player pages).

| Feature | Automated tests (`src/tests/`) | Manual |
|---|---|---|
| Architecture rules (core/runtime/editor boundaries) | architectureBoundaries (multiline + dynamic `import()`; neutral layers never reach three/react/Rapier, transitive) | — |
| Save / load / schema / data integrity | serialization, levelSchemaVersion, phase2f7eDataIntegrity, phase2gPrerequisites, consolidationC6Foundation, dirtyTracking, saveAllRegistry | A |
| Undo / commands / hierarchy | history, componentPropertyCommands, deleteHierarchy, hierarchy, promptCreateFolder, outlinerFolderSelection, createFolderFromSelection | A |
| New Map / starter lighting | newMapFactory, newMapLightingPrompt, lightingRigToolbar | New Map setup window: Additive/Subtractive + Sky Yes/No |
| Play / Stop / runtime lifecycle | gameRuntimeLifecycle, playRestore, playStartupEditGate, physicsWorldDisposal, phase2f7fPhysics, phase2f7fStabilization, playerGamepad, worldPlay, playerPawn, playControllerAssets, playControllerContract | G; `ACCEPTANCE_PLAY_CONTROLLERS.md` |
| Construction (walls, stairs, ramps, arches, curved, ceilings, openings) | brushFactory, wallJoin, wallOpenings, stair, curvedStair, ramp, curvedWall, archGeometry, ceilingBrush, creationToolbar (incl. recentCreationAssets), surfacePlacement, gridSnap, units, multilevelAcceptance, *Acceptance (curved*, creationToolbar) | B |
| Subtractive maps / carving / batching | brushBoolean, phase2f7aSubtractive, worldSolidFit, subtractiveMazeFactory, newMapFactory (incl. starter Lighting Rig + sky), phase2gRenderBatching, phase2gRenderingIntegration, subtractiveSurfaceMaterials | B |
| Convex brush geometry editing | phase2f0ConvexBrush, phase2f1FaceEditing, phase2f2EdgeEditing, phase2f3VertexEditing, phase2f4ExtrusionClipping, phase2f5Integration, batch5Geometry | B |
| Surfaces / UV / align | surfaces, surfaceSelection, alignSurfaces, faceUvFit, uvMapping, batch8UvRegression, phase2e5Persistence | C |
| Materials / textures / PBR | batch2Materials, batch8Textures, textureInspectorFields, materialDraft, materialLibraryLayout, textureLibraryLayout, materialMapDrop, libraryFolderGroups, materialPreviewBake, materialThumbnailBake, pbrGeneration | C |
| Static meshes / assets / pivot | batch6StaticMeshes, batch6AcceptanceCorrections, batch7AssetTools, batch71PivotEditing, batch7AcceptanceVerification, glbPivot, meshThumbnail, prefabThumbnail, contentFolders, listMultiSelect, folderForKind, sampleAssets, retryableAssetLoads, meshyStagingBrowse, assetViewerInspector, assetImportOriginals, assetDiskLayout, assetDiskMirrorApi, levelAssets, contentBrowserDiskSafety (incl. kind-bucket casing + folder nest move), assetFolderDrop (drag Asset Viewer tile onto a Content Browser folder → `move-asset`), assetViewerFolders (Asset Viewer sub-folder tiles), levelContentBrowserActions (level open/rename/delete rules + `/api/levels` PATCH/DELETE), renameAsset (Asset Viewer display-name rename), duplicateAsset (Asset Viewer Duplicate), materialTextureClone | C; `ACCEPTANCE_DISK_MIRRORED_CONTENT_BROWSER.md`, `ACCEPTANCE_LEVELS_CONTENT_BROWSER.md` |
| Lighting / environment / atmosphere / post-processing | batch3Lighting, batch4Environment, worldEnvironment, worldSceneRenderer, atmosphereController, postProcessing | D |
| Prefabs / cells / authoring layers | prefab, prefabHardening, batch9AuthoringLayers, batch9AcceptanceClosure | E |
| Multi-viewport / cameras / selection | phase2f6MultiViewport, viewportCameras, cameraBookmarks, dualButtonElevate, measureTool, viewportIsolation, viewportRenderIsolation, viewportPrefs, paneScissor, marqueeSelection, brushGizmo, lightClickTargets, lightIcons, selectionBoundsToggle, outlinerVisibilityEye, listDropEdge, outlinerLayout, iconColor, colorHistory | F |
| GPU lifecycle / performance / sync | gpuResources, c5GpuLifecycle, sceneViewStaleMaterials, phase2f7bAssetLifecycle, phase2f7cIncrementalSync, performanceStabilization, phase2f7gStabilization, consolidationC4Geometry | F, G |
| Editor shell (layouts, dialogs, menus, settings, help) | dockLayout, floatingDragGrab, worldSettingsDock, workspaceLayouts, editorLifecycle, editorDialogs, draggableDialog, windowCloseButton, editorContextMenu, editorSettingsPrefs, editorSettingsCollapse, persistedCollapseSet, hoverHelp, encyclopedia, colorThemes, collapsibleGroup, viewScale, sessionRecorder, stickyNotes, checklists, levelChecklist, navigateToAssetFolder, openInExplorer, viewportContextMenuTarget, askChatgpt, askChatgptTracked, openaiAsk, askProjectContext | — |
| Lensflare workspace / assets / texture recipes / viewport drop | lensflareAssets, lensflareDrop | B |
| Skybox assets / workspace / preview sky library (HDR) / Grid and snap top bar | skyboxAssets, skyboxGridSnapBar, materialEditorWindow | B |
| Skybox Preview display drop (Skybox asset or sky-image texture → draft look / imageAssetId) | skyboxPreviewDrop | B |
| Skybox actor (one per level, Environment folder, scene override, placeable Sky precedence) / Export to level | skyboxActorLevel, skyboxExportToLevel | B |
| Tutorial context module (provider exports only the component; hook lives in tutorialContext.js) | tutorialContextModule | Dev hot-reload fix |
| Skybox actor duplicate refusal status | skyboxDuplicateStatus | B |
| Dialog call shape (no object passed to confirm, prompt or alert) | dialogCallShape | Dialog fix |
| Procedural sky dome, look fields (horizon/zenith tint, sun size, scale) and shader patch | proceduralSkyLook | Skybox Part C |
| Skybox PNG/JPG panorama flag (LDR detection, 2:1 check, Sky image picker filter, Texture inspector toggle) | skyImageFlag | Skybox Part C |
| Skybox Generate sky (OpenAI estimate/approve gate, PNG header 2:1 check, saved-file step, mount and routes; mocked network) | openaiImage, skyboxGenerateSection | Skybox Part C |
| World Settings PNG/JPG environment map (flagged environment picker predicate, import accept list and flag-on-import) | worldEnvironment, skyImageFlag | Skybox Part C |
| Crop to 2:1 rule and Crop section (source list, crop, import and flag) | skyCrop | Skybox Part C |
| Sky scene backdrop spike (activation, content replacement and disposal, parallax clamp, draw order) | skySceneBackdrop | Skybox Part D (spike) |
| Sky scene level choice (Skybox actor first, then World Settings; level URL; unsafe names refused) | skySceneRule | Skybox Part D (render) |
| Sky scene controller (load, reuse, clear and dispose, stale loads dropped, Skybox actor refused, fetch errors) | skySceneController | Skybox Part D (render) |
| Sky scene file API (`/api/sky-scenes`: save and read back in skyboxes folder, Skybox actor refused, 404, unsafe names refused, Skybox asset definitions in the same folder refused with 409 on read and write) | skySceneFileApi | Skybox Part E (save) |
| Nested sky scene editor (loads and saves its own file through the sky scene source, never the Levels folder; Play refused; reports dirty state; Content Browser on the left, Asset Viewer under the viewport, Outliner and Details on the right; drag sashes resize panels) | skySceneEditor, skySceneLayout | Skybox Part E (editor) |
| Skybox workspace draft (unsaved edits kept when the same Skybox is rewritten in the registry; another Skybox loads its saved copy) | skyboxDraftEdits | Skybox sky scene save (stale draft fix) |
| Asset registry refresh (a refresh that read the registry before a save does not overwrite the save; a refresh with no save in between still commits) | assetRegistryRefresh | Skybox sky scene save (stale draft fix) |
| Sky scene viewport scope (own prefs key; no session layout push; no live viewport slot; Level scope unchanged) | viewportScopeStorage | Skybox Part E (layout isolation) |
| Meshy Image-to-3D / character form | meshyImageTo3d, meshyCapabilities, meshyUiFormPersistence, meshyDownloadSelect, meshyRigging, meshyStagingBrowse | docs/DIAGNOSTIC_MESHY_CHARACTER.md |
| Tutorials | tutorials (incl. Academy tour queue / speed prefs), coachMark | — |
| AI assets (OpenArt, Meshy, ElevenLabs, Drive, Project Art) | phase2h1aOpenArt, phase2h1bOpenArtEditor, phase2h1cAiAssetsWorkspace, phase2h1dConceptLibrary, projectArtSchema, projectArtLibraryUi, projectArtFloatViewer, projectArtDrag, projectArtMenus, faceTextureIntent, promptComposition, generationFrame, regionHandoff, cropRegionImage, sendToGenerationOptionalPrompt, meshyCapabilities, meshyImageTo3d, meshyRigging, googleDriveExternalLibrary, pipelineHardening, elevenLabsAiAssets, elevenLabsResultPanels (Result column grouped into Preview / Trim / Transcript & Align / Import panels), audioPlayerBar, openArtVideoModes | Float preview + region; gallery → Collections drag; Face Generate Texture → OpenArt → Accept to Face; wall/floor deskew prompts — `ACCEPTANCE_FACE_GENERATE_TEXTURE.md`; ElevenLabs Sound Generation + Result Preview trim/STT/align — `ACCEPTANCE_ELEVENLABS_AI_ASSETS.md`; OpenArt video/shot modes + `Videos/` — `ACCEPTANCE_OPENART_VIDEO_MODES.md` |
| Characters (body/rig) | characterSchema, ragdollPresets, characterPreviewOverlays, previewTestClips, previewRagdoll, previewRagdollSimulation, ragdollHumanTemplate, skeletalMeshAssets, itemLibraryLayout, playerPawnHierarchy, pawnHierarchyPreview, previewGrid, previewSkyRig, characterPreviewSkyBox, measuringRigBar, proceduralCapsuleWireframe, playControllerAssets | Characters: Controller dropdown on Measuring Rig bar; Character dropdown in Details (skeletal only); left Hierarchy; creatable controllers with play+pawn; skeletal mesh picker; Play / Camera + hierarchy; bar Grid/Snap/Rot/Scale + World/Local; Sky/ground checkbox next to Show Rig (Light → sun orbit); dark-grey ground disc always shown in the Characters and Animation previews; Sky Box picker + Rotate in the Preview section (Characters and Animation) and on the Meshy, Asset Viewer and PBR previews; procedural low-poly capsule wireframe; height/ragdoll; motion in Animation |
| Play window size | playWindowPresets, playWindowLayout, playWindowSize, externalPlayWindow, editorSettingsPrefs, appErrorBoundary | Play ▾: Full / This monitor / fixed (incl. 2560×1600); 1080 stays 1080 on a 1600 display |
| Animation (v0 library) | animationClipSchema, meshyTextToMotion, stripRootMotion, listMeshAnimationClips, itemLibraryLayout, measuringRigBar, previewGrid | Animation: TTM + Add to library; category list + expand/collapse + RMB; preview on target character; Measuring Rig bar Grid/Snap/Rot/Scale shared with Characters/Meshy |
| Standalone player (runs a level without the editor) | standalonePlayer, architectureBoundaries (player closure) | Open `/player.html?level=<name>` |
| Subtract fill hide / opacity; light helper hide | subtractDisplayPrefs, editorSettingsPrefs | Toolbar: Lights / Subtract checkboxes + Opacity slider |
| Top bar Materials / Textures tabs (after World Map) | textureEditorTabs, materialEditorWindow | Top bar: World Map, then Materials and Textures; each opens its docked editor (switches to Level) |
| Brush edge outlines follow View mode | brushEdgeOutlines | View: Lit / Unlit / Textured hide the white brush outlines; Solid+Edges and Wireframe show them |
| PlayerSpawn editor marker (facing arrow) | playerSpawnArrow | Editor only: green floor arrow points where Play starts the player looking (rotate the actor to aim it) |
| UI component tests (Details panel sections, Details panel inside the editor, Project Art gallery / tray / preview) | detailsPanelSections, detailsPanelWiring, projectArtPanels (shared helper: `src/tests/helpers/reactTestUtils.js`) | Look and feel, real drag gestures, Project Art on a real library |
| File size limits (stops giant files regrowing) | fileSizeBudget | — |
| Whole-editor integration | integratedEditorAcceptance, phase2b, phase2bManualChecks, phase2cVerification, phase2f7hAuditCorrections | G |

## Known gaps

- UI component tests cover the Details panel (every section, plus the panel wired to the real editor state) and the Project Art gallery, references tray and preview detail. Still no component tests for the Outliner, Content Browser, Viewport, World Settings, Light / Environment / Mesh sections, or the OpenArt / Meshy panels.
- Component tests use jsdom and React's `act` with no Testing Library (no extra dependency). jsdom has no layout, so gestures that depend on real geometry (the Project Art marquee uses stubbed rectangles) and anything visual are still checked by hand.
- To write a new one: start the file with `// @vitest-environment jsdom`, build elements with `createElement` (test files are `.js`), and use the helpers in `src/tests/helpers/reactTestUtils.js`.
- No rendering tests: how things look, GPU memory and frame rate are checked only by manual checks and browser harnesses (`src/dev/*Acceptance.js`).
- No automated end-to-end test of Save As, drag-and-drop, or Prefab apply/revert UI (manual only).
- The standalone player's actual rendering and movement are verified by hand in a browser (Gothic mansion verified); Node tests cover its asset loading and its isolation from editor code.
- Three geometry-editing fixture levels (`acceptance-convex-brushes`, `-extrusion-clipping`, `-vertex-editing`) reference placeholder material names that are not in the registry. Exempted by name in `standalonePlayer.test.js`.
- Placeholder workspaces (World Map, Characters, Animation, Visual Scripting, Dialogue, UI Editor) have no code to test.
