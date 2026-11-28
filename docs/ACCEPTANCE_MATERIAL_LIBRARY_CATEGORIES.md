# Acceptance — Materials library categories

Category section headers in the Materials workspace library pane (same idea as Outliner / Content Browser categories).

## Behaviour

- **Category** in the Material Library header creates a named section header.
- Categories are list-order chrome only — they are not folders and do not change asset `folder` paths.
- Materials that follow a category in library order (until the next category) render under it and collapse with the header.
- **Collapse All** collapses every category that currently has materials.
- Drag materials onto a category to place them in that section; drag categories to reorder.
- Search hides empty categories and expands matches.
- Delete category removes the header only; materials stay in the library.
- Right-click → **Icon Color…** opens the shared color picker for the category icon (`materialLibrary.categories[id].iconColor`). Clear removes the tint.
- Persisted on the asset registry as `materialLibrary: { itemOrder, categories }` (no schema bump).

## Verify

- Automated: `materialLibraryLayout.test.js`
- Manual: Materials → Category → drag materials under it → collapse → **Collapse All** → Delete category (materials remain) → Icon Color → reload project.
