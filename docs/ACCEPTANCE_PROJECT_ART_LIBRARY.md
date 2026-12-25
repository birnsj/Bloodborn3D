# Phase 2H.1E — Project Art Library

**Status:** Done (Bridge redesign + Face Generate Texture + Edit Region corner handles + flat-texture deskew prompts)  
**Scope:** Filesystem-driven Adobe Bridge–style Project Art Library: browse, organize, inspect, and hand off to Asset Generation. The library is **not** a second asset generator.  
**Related:** [`ACCEPTANCE_FACE_GENERATE_TEXTURE.md`](./ACCEPTANCE_FACE_GENERATE_TEXTURE.md)

## Goals

1. Rename Concept Library → **Project Art Library**.
2. Filesystem under `project-art/` is authoritative for image discovery.
3. Metadata, collections, prompts, and associations live in `project-art/.bb-art/library.json`.
4. Multi-select + persistent **Generation References** tray across folders and workspace switches.
5. Inspector tabs: **Details** / **Prompt** / **Generation** (saved prompts + provenance; no new-request construction).
6. **Send to OpenArt** / **Use as Reference** hand off into Asset Generation — estimate/spend remains manual.
7. Floating preview + region crop; **Face Generate Texture** from Level faces into OpenArt → Accept to Face.

## Layout

Top-level workspaces (no longer AI Assets tabs):

1. **Project Art** — Bridge three-column browser (`ProjectArtWorkspace`)
2. **AI Assets** — Asset Generation only (OpenArt + Meshy)

Project Art columns (resizable):

| Column | Contents |
| --- | --- |
| Left | Project Library filters (All / Recent / Favorites), Projects folder tree, **External Libraries** (Google Drive), Collections, Tags |
| Center | Breadcrumb, search/sort/import, thumbnail grid, status bar, Generation References tray |
| Right | Large preview + Details / Prompt / Generation tabs + Send to OpenArt / Use as Reference |

Shell-mounted **floating preview** (right-click a gallery image → Open Preview; a gallery double-click opens the Image Editor instead, changed 2026-12-07): drag header, corner-resize (persisted), **Select Region** / Send Region (or Face **Generate Texture** when intent is armed). Stays open across every workspace. **2026-12-24:** the float also has **Use as Reference**, **Send to OpenArt**, **Send to Meshy**, **Send to Tripo**, and **Send to Whiteboard**. A selected region makes Meshy / Tripo send the crop. These buttons do not estimate or spend credits. The zoom slider is gone; the window opens at half the image size plus the header and action row. A Level Editor drop opens the preview at the drop point. Dragging the header can move the window toward the bottom of the screen; the title bar stays reachable. Opening another image keeps the first preview open. Opening the same image again raises that window. Right-click the preview image for the Project Art image menu. Select Region and Edit Region keep that menu closed so drawing and corner edits stay on the left mouse button. The overlay **Send Region to OpenArt** and **Generate Texture** buttons keep the accent fill and dark label, including on hover.

**Level Editor (2026-12-24):** Edit → Settings → Appearance → **Show Project Art under Content Browser** is on by default. The Level Content Browser panel then shows Project Art under the folder tree. The rail title is **Project Art**, with **New** on that bar. **All Assets**, **Recent**, and **Favorites** sit under it as one compact row. **Gallery** beside Collapse All turns that gallery off or on. The Content Browser stays wide enough for that header, including Gallery. **Gallery** and **Size** sit above the thumbnails; Size changes the thumbnail size (also used by the AI Assets left rail). The largest Size fills the panel with a single image. Left-panel title bars use a darker blue bar with the bright heading color. Click a thumbnail to select it. Drag an image anywhere in the Level Editor to open this same floating preview at the drop point. Dropping on a Project Art folder or collection still moves or adds the image. Thumbnails and folders use the existing Project Art right-click menu, including Use as Reference, Send to OpenArt, Send to Meshy, Send to Tripo, and Send to Whiteboard. The floating preview keeps those same branch-out buttons and opens at half the image size. Right-click the preview image for the same Project Art menu unless Select Region or Edit Region is on. More than one preview window can stay open at once.

## Split of responsibilities

| Concern | Project Art Library | Asset Generation |
| --- | --- | --- |
| Browse / organize / tags / collections | Yes | — |
| Edit saved working prompt + metadata | Yes | — |
| View original prompt / provenance | Yes | — |
| Prompt template / instructions / Compose Prompt | — | Yes |
| Region selection on preview (Send Region / Face Generate Texture) | Yes (float or detail pane) | Crops region → OpenArt `--image` |
| Horizontal / vertical tiling | — | Yes |
| Estimate / spend / OpenArt form | — | Yes |
| Accept to Face (material → brush face) | Intent from Level | Results column when face intent armed |
| Persistent reference tray | Yes (source of truth) | Shows tray thumbs when composing |

## Persistence

| Item | Path |
| --- | --- |
| Artwork files | `project-art/**` (gitignored binaries) |
| Metadata DB | `project-art/.bb-art/library.json` (tracked) |
| Thumb cache dir | `project-art/.bb-art/thumbs/` (gitignored; optional) |
| External Drive libs | `project-art/.bb-art/external-libraries.json` |
| Drive materialize cache | `project-art/.bb-art/gdrive-cache/` (gitignored) |
| Gameplay assets | unchanged under `public/assets/` |

See also `ACCEPTANCE_GOOGLE_DRIVE_EXTERNAL_LIBRARY.md` for OAuth setup and Drive browse acceptance.

Legacy `concept-library/` remains readable for one-shot migration when the project-art library is empty.

## Vision / prompts

- OpenArt CLI has no separate image-analysis API — `VISION_UNSUPPORTED` for captioning.
- **Compose Prompt** (Asset Generation) builds template wording (`source: 'template'`). Visual material comes from the attached cropped **image reference** submitted to Nano Banana 2 via `--image`.
- Final OpenArt composition still uses existing tiling helpers — do not double-append tiling in Send to OpenArt.

## Prompt Templates + selected region

- **Templates** (`promptTemplates.js`, `PROMPT_TEMPLATES`) are data-driven definitions (framing, technical constraints, orthographic / isolated / tiling-relevant flags, output type). Includes Interior/Outdoor **Environment Concept**, surface textures, object categories, **Object List** (multi-prop reference sheet for Meshy / Tripo concepts; not single-isolated), **3D Model Reference** and **Sprite**. Every category uses production-quality Compose Prompt framing (what to generate, what to preserve, what to exclude). `ASSET_CATEGORIES` is derived for dropdown labels.
- **Flat surface deskew:** After Select Region, **Edit Region** moves the four corner points so the selection can follow a skewed item. A skewed crop is perspective-warped into a rectangle. Wall Texture enables full orthographic constraints. Wall / floor / ceiling / full-wall (and other tiling-relevant region handoffs) still ask the model to straighten leftover perspective.
- **Asset Generation → Prompt Templates**: picking a template **auto-composes** the Prompt field (confirms before replacing intentional manual edits). **Compose Prompt** is optional explicit recomposition. Output is template-based; the cropped reference supplies visual detail. The composed body has **no tiling sentences** — tiling is appended once from the existing Tile Horizontal / Vertical checkboxes (and `composeGenerationPrompt` skips the append if the body already says "seamless … tiling"). The **Final submitted prompt** preview matches Estimate / Generate. **Save Prompt** writes a Project Art prompt and, when the origin has `sourceItemId`, updates that item's `generationPrompt`.
- **Save to Project Art** (OpenArt Result): always enabled after an image result — saves into the Send-to-Generation folder when set, otherwise Project Art root — then opens the Project Art workspace. Legacy **Save Concept** (Concept Library area gate) is removed from this panel. A second **Generate** re-estimates first so a spent estimate is never reused.
- **Region workflow**: in the Project Art preview (library detail or floating window), **Select Region** → drag a rectangle (stored normalized 0..1 against the image's natural size in `aiAssetsUiStore.selectedRegion`) → optional **Edit Region** to drag each corner → **Send Region to OpenArt** (or Face **Generate Texture**). An axis-aligned rectangle is **cropped**. A skewed quad is perspective-warped into a rectangle. The crop is uploaded into `.openart-staging` as the **sole** OpenArt `--image` reference (image2image) — never the full concept image. `x/y/width/height` stay the axis-aligned bounds; optional `corners` stores the four points. The handoff **auto-composes** a template prompt (default Wall Texture / current selection) and **does not** carry the source concept's original generation prompt. Source image, region coordinates, cropped staging metadata, template id, and source item travel in `generationOrigin` (`sourceRegion`, `croppedReference`, `promptTemplateId`, `sourceItemId`). No separate vision analysis step.
- **Face Generate Texture**: Level face RMB → Face Texture → **Generate Texture…** arms `faceTextureIntent`. Float **Generate Texture** opens **AI Assets / OpenArt**. After generate, **Accept to Face** creates a material and assigns `faceMaterials`. See `ACCEPTANCE_FACE_GENERATE_TEXTURE.md`.
- **Provenance**: saving a result to Project Art records `promptTemplateId`, `assetCategory`, `sourceRegion`, `sourceItemId`, `croppedReference` alongside the existing prompt and tiling fields.

## Acceptance checklist

| Criterion | Verify |
| --- | --- |
| Gallery hover info | Mouse over an image tile shows title, path, tags, description, favorite/rating (native tooltip) |
| Gallery context menu | RMB on a tile (or empty gallery with selection) opens common item actions: Open Preview, Use as Reference, Send to OpenArt / Meshy, Favorites, Add to Collection, Move/Copy, Rename, Delete. Empty gallery with no selection: New Folder / Import / Refresh |
| Section / pane headers | Library, Projects, Collections, External Libraries, gallery toolbar, Preview, and Generation References headers expose common actions via RMB. Tags suppress the menu (click to filter only) |
| Thumbnail size slider | Size control ranges 48–320 px |
| Open Preview (right-click) image preview | Floating window: drag header, corner-resize (persisted), **Select Region** + **Send Region to OpenArt** (Wall Texture handoff); stays open across workspaces; Esc/Close dismisses that window. The window opens at half the image size; there is no zoom slider. A second image opens another window; the same image raises the existing one |
| Preview image controls (floating window) | **Select Region** draws a rectangle on the fitted image. **Edit Region** then drags each corner for a skewed item. The region overlay stays on the image |
| Meshy reference image (AI Assets > Meshy) | Double-click the reference image, or right-click → Select Region, to open the same floating preview. **Select Region** then **Use Region as Reference** crops the region and replaces the Meshy reference (staging only; no estimate, no credits). The region is kept out of the Project Art region store, so it never feeds OpenArt |
| OpenArt reference image (AI Assets > OpenArt, 2026-12-15) | Same Meshy-style stage at the **top** of Generation Settings (above Mode/Model): drop / **Import Image…** / tray pin; double-click or RMB → Select Region. Optional in text modes (attach switches to Image to image). Tray strip only when pins exist |
| Meshy / Tripo Results stage (2026-12-15) | No greyed RMB popup on the 3D preview. **Import Model** and **Discard** live on the Results bar only; Discard restores the default goblin seed |
| Face Generate Texture | Level face RMB → Face Texture → **Generate Texture…**; float banner + region (any workspace) → **Generate Texture** opens OpenArt; **Accept to Face** assigns material — see dedicated acceptance doc |
| Flat texture deskew prompts | Wall / floor / ceiling / full-wall region prompts include straighten / orthographic / axis-align language |
| Import multiple images | Gallery Import / OS drop into folder |
| Organize folders | mkdir / rename / delete / move / Explorer open |
| Collections | Create via **New** (uses current selection); drag gallery images onto **New** or an existing collection to add; RMB Add to Collection still works |
| Move / copy images by dragging | Drag a gallery image (or the whole selection, if the dragged tile is selected) onto a folder in the **Projects** tree, onto a **gallery folder tile**, or onto **Project Art** (root). Local images **move** on disk (same op as RMB Move to Folder). Google Drive images **copy** into that Project Art folder (same op as RMB Copy to Project Art Library, destination = the drop folder — no prompt). The target shows a dashed highlight; you stay in the folder you were viewing. Already-there local images are skipped. Gallery folder tiles only accept drops while browsing local Project Art (not while browsing Drive folders). Browser-verified 2026-12-09 (designer) |
| Reference tray | Multi-select → Use as Reference / +; or **drag gallery (local or Drive) images onto the tray strip** to pin. Survives folder + tab switch. Drag onto OpenArt / Meshy / Tripo reference stages to set the active generation reference (Drive materializes first). |
| Prompt edit/save | Prompt tab edits working prompt; Save Prompt persists |
| Send to OpenArt | Seeds OpenArt; no auto estimate/spend |
| Use as Reference | Adds to tray without replacing generation prompt |
| Generation construction only in Asset Generation | Category / Compose Prompt / tiling absent from library inspector |
| Save generation into folder | **Save to Project Art** after an image result (handoff folder or library root) |
| Rename/move preserves IDs | item id stable; `relativePath` updated |
| Restart persistence | library.json + folders survive reload |
| No credit spend in tests | Unit tests + mocked flows only |

## Primary files

- `src/editor/projectArt/*` (`ProjectArtWorkspace.jsx`, panel, `ProjectArtFolderTree.jsx`, `projectArtMenus.js`, `projectArtPanelChrome.jsx`, store, schema, `artItemHoverTitle.js`, `projectArtDrag.js`, `generationHandoff.js`, `ProjectArtFloatViewer.jsx`, `faceTextureIntent.js`, `promptTemplates.js`)
- `src/editor/viewport/faceTextureMenuItems.js`
- `vite-plugins/projectArtApi.js`
- `src/io/projectArtClient.js`
- `src/editor/aiAssets/AiAssetsWorkspace.jsx` (generation only), `aiAssetsUiStore.js`
- `src/editor/layout/editorWorkspaceBridge.js` (handoff → workspace switch)
- `src/editor/layout/LevelContentBrowserSplit.jsx`, `LevelProjectArtRail.jsx`, `levelProjectArtPreviewDrop.js` (Level Editor Content Browser rail)
- `src/tests/levelContentBrowserSplit.test.js`, `levelProjectArtPreviewDrop.test.js`, `levelProjectArtSplitPrefs.test.js`
- `src/editor/openart/OpenArtControls.jsx`, `OpenArtResults.jsx` (Accept to Face)
- `src/tests/projectArtSchema.test.js`, `projectArtLibraryUi.test.js`, `projectArtFloatViewer.test.js`, `faceTextureIntent.test.js`
