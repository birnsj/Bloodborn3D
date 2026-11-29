# Acceptance — Help Encyclopedia

Searchable concept glossary under Help → Encyclopedia….

## Behaviour

- Help → **Encyclopedia…** opens a modal dialog (Esc / backdrop / Close dismiss).
- Left pane: search filter + terms grouped by category.
- Right pane: selected term title, category, definition, and **See also** links that jump to related terms.
- Content is a curated glossary (Brush, Cell, Prefab, Surface, eu, World Solid, Project Art, Face Generate Texture, OpenArt, Lensflare asset / Spread / Flare chip, …), not a dump of Hover Help control tips.
- **Metrics** category explains scale overview (100 eu = 1 m, grid cells), wall/room height (300 eu), eye/camera height (160 eu), texture tile vs grid (100 eu = 1 UV tile = 4 default cells), texel density / resolution (target ~2048 px/m; one 2048² map per meter tile), and recommended texture sizes (2048² default; 1024² draft; 4096² hero).
- Hover Help entry `help.encyclopedia` describes the menu item.

## Verify

- Automated: `encyclopedia.test.js` (catalog size, search filter, seeAlso integrity, Metrics entries, Help content).
- Manual: Help → Encyclopedia… → search “brush” → open Brush → follow See also → Esc closes.
- Manual: Help → Encyclopedia… → Metrics → Scale overview → See also to texture tile / texel density / recommended sizes / wall module / eye height; or search “metrics” / “texture tile” / “texel” / “recommended” / “2048”.
