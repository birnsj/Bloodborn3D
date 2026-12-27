# Acceptance — Asset Details in Details Panel

**Status:** Implemented (Content Browser asset inspect/edit via Details).

## Goal

Clicking an asset in the Asset Viewer shows its details and editable properties in the
existing **Details** dock panel — not a separate Asset Viewer side pane or window.

## Behaviour

| Action | Result |
| --- | --- |
| Single-click asset | Deselect actors, select asset, ensure Details panel, show `AssetDetailsSection` |
| Multi-select | Details follows the primary (last) selection; shows “N selected” |
| Double-click / Open Preview | Static meshes/materials: preview dialog; skeletal meshes: Avatars (matching character when one uses that mesh); textures: floating **Texture Editor** (one tab bar: empty stretch moves; drag the tab to move the window and dock it) |
| Viewport / Outliner actor select | Details returns to actor properties (actor wins when selected) |
| Texture selected (Details) | Identity + sampling/transform via `AssetInspector` / `TextureInspector` |
| Texture double-click | Floating Texture Editor (one tab bar moves the window; drag the tab to move the window and dock it on the layout; a floating window does not take the dock; the bar close dismisses). Preview pan/zoom + Reset view; sidebar Identity / Sampling / Transform |
| Mesh selected | Pivot, simplify, LOD, export via `MeshAssetTools` + live preview |
| Material selected | Full `MaterialDefinitionEditor` (Save/Cancel) + live preview |
| Prefab selected | Identity + actor count / root summary |
| Category dropdowns | Vertical `Collapsible` sections (Identity, Preview, Texture/Mesh/Material…) with persisted open state |

## Files

- `src/editor/details/AssetDetailsSection.jsx`
- `src/editor/assets/AssetInspector.jsx`
- `src/editor/layout/DetailsPanel.jsx`
- `src/editor/layout/AssetViewer.jsx`
- `src/tests/assetViewerInspector.test.js`

## Manual checks

1. Open Level Editor with Details visible. Click a texture in Asset Viewer → Details shows path/id and sampler controls (no new side pane in Asset Viewer).
2. Click a mesh → Details shows preview + pivot tools.
3. Click a material → edit + Save in Details.
4. Select an actor in the viewport → Details switches back to actor properties.
5. Double-click a static mesh still opens the optional large preview; Esc closes it. Double-click a skeletal mesh opens Avatars and does not open that preview.
