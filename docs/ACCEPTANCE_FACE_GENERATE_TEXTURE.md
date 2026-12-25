# Face Generate Texture

**Status:** Done (session feature on Project Art + OpenArt)  
**Scope:** Level brush-face → Project Art region → OpenArt Wall Texture → material assigned to that face.  
**See also:** [`ACCEPTANCE_PROJECT_ART_LIBRARY.md`](./ACCEPTANCE_PROJECT_ART_LIBRARY.md), [`ACCEPTANCE_OPENART_EDITOR.md`](./ACCEPTANCE_OPENART_EDITOR.md)

## Goal

From a structural **face right-click**, generate a flat surface texture from Project Art, then apply it as a Content Browser material on that face (`faceMaterials`). Spend still goes through Estimate → approve. No silent paid generation.

## Flow

1. Level Editor: right-click a brush / World Solid / compatible structural face → **Face Texture** → **Generate Texture…**
2. Session intent stores `{ actorId, surfaceId }` (`faceTextureIntent.js`). Cleared on Play, Cancel, or successful Accept.
3. If the Project Art float already has an image → stay / return to **Level** with the float; banner “Generating for face …”.
4. If no preview → **Project Art** to pick art (double-click opens float); float open with intent returns to **Level**.
5. **Select Region** on the float (works over any workspace — float is shell-mounted).
6. Float **Generate Texture** crops the region, seeds Wall Texture (or selected tiling template), and opens **AI Assets / OpenArt** (Asset Generation). Float stays open.
7. **Estimate** → approve → generate as today.
8. Results: **Accept to Face** (Create Material when intent is armed) imports texture + material, assigns via `assignSelectedSurfaceMaterial`, returns to **Level**, clears intent.

## Flat-surface deskew

After **Select Region**, **Edit Region** moves the four corner points independently so the selection can follow a skewed or trapezoidal item. A skewed crop is **perspective-warped** into a rectangle before it is staged as the OpenArt reference. Wall / floor / ceiling / full-wall (and other tiling-relevant region handoffs) still ask the image model to straighten leftover perspective into orthographic flat textures.

## Acceptance checklist

| Criterion | Verify |
| --- | --- |
| Menu entry | Face RMB → Face Texture → **Generate Texture…** when a face is picked |
| Intent + float | Banner on Project Art float; Cancel clears intent; Play clears intent |
| Region any workspace | Select Region on float while on Level / Project Art / AI Assets / … |
| Generate opens OpenArt | Float **Generate Texture** switches to AI Assets with Wall Texture seed (no spend until Estimate) |
| Accept to Face | After a result: button labels **Accept to Face (surfaceId)**; creates material; face shows it; assets in Content Browser |
| Spend gates | Estimate / approve unchanged; unit tests do not spend credits |
| Deskew prompts | Wall Texture (and flat tiling templates) include orthographic + straighten / rectify language on region handoff |
| Edit Region corners | After a region is drawn, Edit Region drags each corner; a skewed crop is warped to a rectangle |

## Primary files

- `src/editor/projectArt/faceTextureIntent.js`
- `src/editor/viewport/faceTextureMenuItems.js`
- `src/editor/projectArt/ProjectArtFloatViewer.jsx`
- `src/editor/openart/OpenArtResults.jsx`
- `src/editor/projectArt/promptTemplates.js` (deskew / orthographic flat surfaces)
- `src/tests/faceTextureIntent.test.js`

## Manual browser check

RMB face → Generate Texture… → open/pick Project Art → Select Region → Generate Texture → Estimate / approve → Accept to Face → confirm material on face and Texture/Material assets in the browser.
