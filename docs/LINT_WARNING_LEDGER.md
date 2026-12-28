# Lint warning ledger

**Date:** 2026-12-27. **Count:** 110 warnings, 0 errors (111 until Light Works stopped writing its draft refs during render; 113 until 2026-12-22, when two unused optional hooks were deleted) (`npm run lint`, oxlint). Baseline at the start of the engineering-backlog work was 115.

Every remaining warning is listed below with its cause. None is hidden: there are no `oxlint-disable` comments, no rule is turned off or downgraded, no production directory is excluded and no threshold was raised. Regenerate the table with the script described in `docs/audits/ENGINEERING_BACKLOG_REMEDIATION_*.md` (group `oxlint -f json` output by rule).

## Why these remain

The editor is built on two deliberate design decisions that the newer React Compiler style rules object to:

1. **The level world and the asset registry are mutated in place** (commands mutate `world`; `HistoryStack` undoes them). Identity never changes, so React cannot see edits. The editor publishes a monotonically increasing `revision` counter (`bump()`), and memoised readers list `revision` as a dependency purely as an invalidation key. `exhaustive-deps` reports that dependency as "unnecessary" because the callback does not read it. Removing it makes the Outliner, Layers panel, asset browser and similar views go stale after an edit, which is a functional bug. Class **A**.
2. **`EditorProvider` keeps the latest world / selection / mode in refs** so long-lived callbacks (runtime frame loops, pointer handlers, command executors) never close over stale values. Writing them during render is what `react(refs)` flags (class **B**), and mutating the `world` argument in the extracted hooks is what `react(immutability)` flags (class **E**). Moving the writes into effects changes the ordering guarantees child effects rely on. `EditorContext.jsx` is also on the do-not-grow list. A fix is an architectural change (an external store with `useSyncExternalStore`), not a lint cleanup, and needs the designer's approval.

Other classes: **C** are "reset local state when the selected asset or item changes" or "load on mount" effects. The idiomatic replacements (a `key` on the parent, or comparing the previous prop during render) change mount timing for large panels that hold uncontrolled drafts, and these panels have no mounted tests. **D** are context modules that export a Provider plus its hook; splitting them only restores Fast Refresh state preservation during development and would touch hundreds of imports. **F** are effects keyed on an id on purpose: adding the whole object would reset the user's draft on every edit.

## Fixed in this change

- `AssetViewer.jsx`: removed the unused `refreshRegistry` binding (the only `no-unused-vars`).
- `RegionPreview.jsx`: replaced "reset a flag in an effect when `cropSrc` changes" with derived state (`failedCropSrc !== cropSrc`). Same behaviour, one fewer effect.

## 2026-12-27: 113 -> 110

The count had drifted to 113, three over the cap. `EditorSettingsDialog.jsx` and `MaterialDefinitionForm.jsx`
now write their refs in `useLayoutEffect` instead of during render. The table below was also re-synced:
three newer warnings (`useAssetLookups`, `MaterialEditorDockPanel`, `MaterialConvertPanel`) had not been listed.

## Remaining warnings, by class

### Class A: Invalidation key for in-place mutated data (32)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/assets/AssetBrowserContext.jsx:87` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetFolders.js:21` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetFolders.js:26` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetLookups.js:23` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetLookups.js:34` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetLookups.js:44` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetLookups.js:60` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/browser/useAssetLookups.js:88` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/browser/usePrefabAssets.js:59` | exhaustive-deps | React Hook useCallback has unnecessary dependency: revision |
| `src/editor/assets/TextureEditorDockPanel.jsx:31` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/EditorContext.jsx:712` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/layout/LayersPanel.jsx:57` | exhaustive-deps | React Hook useMemo has unnecessary dependency: world.authoringLayers |
| `src/editor/layout/LayersPanel.jsx:57` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/layout/LayersPanel.jsx:62` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/layout/LayoutContext.jsx:416` | exhaustive-deps | React Hook useMemo has unnecessary dependency: layoutRevision |
| `src/editor/layout/LayoutContext.jsx:416` | exhaustive-deps | React Hook useMemo has unnecessary dependency: layout.activeLayoutId |
| `src/editor/layout/LayoutContext.jsx:421` | exhaustive-deps | React Hook useMemo has unnecessary dependency: layoutRevision |
| `src/editor/layout/SceneOutliner.jsx:164` | exhaustive-deps | React Hook useMemo has unnecessary dependency: world.authoringLayers |
| `src/editor/layout/SceneOutliner.jsx:164` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/layout/SceneOutliner.jsx:190` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/layout/SceneOutliner.jsx:195` | exhaustive-deps | React Hook useMemo has unnecessary dependency: world.actors |
| `src/editor/layout/SceneOutliner.jsx:195` | exhaustive-deps | React Hook useMemo has unnecessary dependency: world.outliner |
| `src/editor/layout/SceneOutliner.jsx:195` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/lensflare/LensflareWorkspace.jsx:112` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/lensflare/LensflareWorkspace.jsx:164` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/materials/MaterialEditorDockPanel.jsx:129` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/materials/MaterialEditorDockPanel.jsx:205` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/postprocessing/PostProcessingSettings.jsx:315` | exhaustive-deps | React Hook useMemo has unnecessary dependency: revision |
| `src/editor/projectArt/panel/useProjectArtLibraryView.js:11` | exhaustive-deps | React Hook useMemo has unnecessary dependency: store |
| `src/editor/projectArt/panel/useProjectArtLibraryView.js:16` | exhaustive-deps | React Hook useMemo has unnecessary dependency: store.library |
| `src/tutorials/TutorialProvider.jsx:108` | exhaustive-deps | React Hook useMemo has unnecessary dependency: editor.revision |
| `src/tutorials/TutorialProvider.jsx:108` | exhaustive-deps | React Hook useMemo has unnecessary dependency: viewportTick |

### Class B: Latest-value ref written during render (33)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/EditorContext.jsx:84` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:88` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:91` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:118` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:147` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:170` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:172` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:174` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:176` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:178` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:190` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:295` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:296` | refs | Cannot access refs during render |
| `src/editor/EditorContext.jsx:297` | refs | Cannot access refs during render |
| `src/editor/layout/LayoutContext.jsx:99` | refs | Cannot access refs during render |
| `src/editor/layout/LayoutContext.jsx:104` | refs | Cannot access refs during render |
| `src/editor/layout/LevelDockWorkspace.jsx:53` | refs | Cannot access refs during render |
| `src/editor/meshy/MeshyModelPreview.jsx:212` | refs | Cannot access refs during render |
| `src/editor/meshy/MeshyModelPreview.jsx:303` | refs | Cannot access refs during render |
| `src/editor/meshy/MeshyModelPreview.jsx:304` | refs | Cannot access refs during render |
| `src/editor/meshy/MeshyModelPreview.jsx:305` | refs | Cannot access refs during render |
| `src/editor/meshy/MeshyModelPreview.jsx:306` | refs | Cannot access refs during render |
| `src/editor/postprocessing/PostProcessingSettings.jsx:287` | refs | Cannot access refs during render |
| `src/editor/postprocessing/PostProcessingSettings.jsx:424` | refs | Cannot access refs during render |
| `src/editor/postprocessing/PostProcessingSettings.jsx:424` | refs | Cannot access refs during render |
| `src/editor/postprocessing/PostProcessingSettings.jsx:424` | refs | Cannot access refs during render |
| `src/editor/postprocessing/PostProcessingSettings.jsx:424` | refs | Cannot access refs during render |
| `src/editor/provider/useRuntimeAttach.js:17` | refs | Cannot access refs during render |
| `src/editor/sessionRecorder/useSessionRecorder.js:13` | refs | Cannot access refs during render |
| `src/editor/sessionRecorder/useSessionRecorder.js:20` | refs | Cannot access refs during render |
| `src/tutorials/TutorialProvider.jsx:124` | refs | Cannot access refs during render |
| `src/ui/Collapsible.jsx:174` | refs | Cannot access refs during render |
| `src/ui/dialogs/EditorDialogContext.jsx:63` | refs | Cannot access refs during render |

### Class C: State reset or async load inside an effect (27)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/assets/MeshAssetTools.jsx:59` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/assets/TextureInspector.jsx:56` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/characters/CharactersWorkspace.jsx:299` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/characters/CharactersWorkspace.jsx:303` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/creation/CreationToolbar.jsx:279` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/details/MaterialDefinitionEditor.jsx:37` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/details/PlayerSpawnDetailsSection.jsx:19` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/EditorSettingsDialog.jsx:245` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/materials/MaterialConvertPanel.jsx:47` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/lensflare/LensflareWorkspace.jsx:188` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/materials/PbrGeneratorPanel.jsx:108` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/materials/PbrGeneratorPanel.jsx:230` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/materials/useMaterialDraft.js:85` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/meshy/MeshyStagingBrowser.jsx:49` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/openart/controls/useOpenArtPromptTemplate.js:37` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/openart/controls/useOpenArtReference.js:50` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/projectArt/ArtPreviewDetail.jsx:66` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/editor/projectArt/ProjectArtFloatWindow.jsx:86` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/tutorials/TutorialCoachMark.jsx:36` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/tutorials/TutorialCoachMark.jsx:41` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/tutorials/TutorialProvider.jsx:226` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/tutorials/TutorialProvider.jsx:319` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/tutorials/TutorialProvider.jsx:335` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/ui/Collapsible.jsx:191` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/ui/dialogs/EditorDialogContext.jsx:163` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/ui/hoverHelp/HoverHelpContext.jsx:115` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |
| `src/ui/ScrubNumberInput.jsx:162` | set-state-in-effect | Calling setState synchronously within an effect can trigger cascading renders |

### Class D: Context module co-locates Provider and hook (8)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/assets/AssetBrowserContext.jsx:368` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/editor/EditorContext.jsx:918` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/editor/EditorSettingsContext.jsx:76` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/editor/layout/LayoutContext.jsx:671` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/ui/contextMenu/EditorContextMenu.jsx:280` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/ui/contextMenu/EditorContextMenu.jsx:294` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/ui/dialogs/EditorDialogContext.jsx:588` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |
| `src/ui/hoverHelp/HoverHelpContext.jsx:250` | only-export-components | Fast refresh only works when a file only exports components. Use a new file to share const |

### Class E: Hook mutates the live world it was handed (6)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/aiAssets/PreviewCanvasViewport.jsx:63` | immutability | Cannot access variable while it is being initialized |
| `src/editor/provider/useAuthoringLayers.js:22` | immutability | This value cannot be modified |
| `src/editor/provider/useAuthoringLayers.js:22` | immutability | Cannot modify local variables after render completes |
| `src/editor/provider/useAuthoringLayers.js:22` | immutability | Cannot modify local variables after render completes |
| `src/editor/provider/useOutlinerLayout.js:23` | immutability | This value cannot be modified |
| `src/editor/provider/useTransformEditing.js:437` | immutability | This value cannot be modified |

### Class F: Effect intentionally keyed on an id, not object identity (4)

| File:line | Rule | Detail |
| --- | --- | --- |
| `src/editor/assets/MeshAssetTools.jsx:59` | exhaustive-deps | React Hook useEffect has a missing dependency: 'asset' |
| `src/editor/assets/MeshPreviewCanvas.jsx:667` | exhaustive-deps | React Hook useEffect has a missing dependency: 'definition' |
| `src/editor/projectArt/ArtPreviewDetail.jsx:68` | exhaustive-deps | React Hook useEffect has missing dependencies: 'item.tags', 'item', 'item.associatedPrompt |
| `src/tutorials/TutorialProvider.jsx:359` | exhaustive-deps | React Hook useEffect has a missing dependency: 'runtime' |
