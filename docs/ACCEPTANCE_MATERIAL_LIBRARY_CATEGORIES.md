# Acceptance — Materials / Texture library categories

Folder auto-sections plus optional category headers in the Materials workspace Material Library and Texture Library panes.

## Behaviour

- Assets not under a manual category are **auto-grouped by Content Browser `folder`** (collapsible folder sections).
- **Category** / **Collapse All** / **Show All** in each library header. Collapse All collapses folders and categories. **Show All** toggles a flat list with no folder sections (manual categories remain).
- Manual categories are list-order chrome only — they are not folders and do not change asset `folder` paths. Items that follow a category in library order (until the next category) render under it instead of their folder section.
- Drag items onto a category to place them in that section; drag categories to reorder. Folder headers are not renamed/deleted here (move assets in Content Browser).
- Search hides empty sections and expands matches.
- Persisted on the asset registry as `materialLibrary` / `textureLibrary`: `{ itemOrder, categories }` (no schema bump).
- Texture selection is local to the Materials workspace (does not switch the active material).

## Verify

- Automated: `materialLibraryLayout.test.js`, `textureLibraryLayout.test.js`
- Manual: Materials → Material Library and Texture Library → Category → drag under it → collapse → **Collapse All** → Delete category → reload project.
