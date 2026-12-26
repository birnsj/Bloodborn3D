# Acceptance — Help Encyclopedia

Searchable concept glossary under Help → Encyclopedia….

## Behaviour

- Help → **Encyclopedia…** opens a modal dialog (Esc / backdrop / Close dismiss).
- Left pane: search filter + terms grouped by category.
- Right pane: selected term title, category, definition, optional **SVG diagram**, and **See also** links that jump to related terms.
- Content is a curated glossary (Brush, Cell, Prefab, Surface, eu, World Solid, Project Art, Face Generate Texture, OpenArt, Lensflare asset / Spread / Flare (viewport Show), Game View, Show (viewport), …), not a dump of Hover Help control tips.
- **Metrics** category explains scale overview (100 eu = 1 m, grid cells), **Building set** kit card (wall / floor / door / window / character / texture tile), wall/room height (300 eu), floor/ceiling slabs (20 eu thick; ceiling at module height), door/window openings (100×220 / 100×120), character/player scale (eye 160 eu; Meshy ~1.7 m; import ~1.75 m), eye/camera height (160 eu), texture tile vs grid (100 eu = 1 UV tile = 4 default cells), texel density / resolution (target ~2048 px/m; one 2048² map per meter tile), and recommended texture sizes (2048² default; 1024² draft; 4096² hero).
- Building set, Texture tile vs grid, and Texel density / resolution entries render compact SVG schematics (`encyclopediaDiagrams.jsx`). Building set shows the building-set side view first, then the texture tile vs grid diagram, then the texel density diagram. That texture diagram includes the four 25 eu cells and the line `4 × 25 eu = 1 m = 1 UV tile`. The texel density diagram compares 2048² on 1 m (~2048 px/m, target), 1024² on 1 m (~1024 px/m, half density), and one 2048² map stretched across a 3 m wall (~683 px/m), with the note to tile a 3 m wall instead of stretching.
- Hover Help entry `help.encyclopedia` describes the menu item.
- Workspaces can deep-link via `openEncyclopedia(termId)` (Avatars → **Metrics…** opens Building set).

## Verify

- Automated: `encyclopedia.test.js` (catalog size, search filter, seeAlso integrity, Metrics entries, diagram id → component, Help content); `characterPreviewOverlays.test.js` (encyclopediaUiStore deep-link).
- Manual: Help → Encyclopedia… → search “brush” → open Brush → follow See also → Esc closes.
- Manual: Help → Encyclopedia… → search “game view” / “flare” → confirm wall-blocking note on Lensflare asset and selection-stays note on Game View.
- Manual: Help → Encyclopedia… → Metrics → Building set (building-set diagram, then texture tile vs grid, then texel density) → See also to floor / openings / character; Texture tile vs grid (diagram); Texel density / resolution (diagram); or search “building set” / “door” / “character” / “texture tile” / “texel” / “2048”.
- Manual (2026-12-25, browser): Help → Encyclopedia… → Metrics → Building set showed the side-view diagram, and scrolling the detail pane showed the texture tile diagram under it, including `4 × 25 eu = 1 m = 1 UV tile`.
- Manual (2026-12-25, browser): Help → Encyclopedia… → Metrics → Texel density / resolution showed the three density cases and the tiling note, with labels fully visible. Building set, after scrolling, showed the same texel density diagram under the texture tile diagram.
- Manual: Avatars → Metrics… opens Encyclopedia on Building set.
- Manual: Help → Encyclopedia… → search “avatars” / “motion shop” / “movie works” → confirm each opens as a floating window over the current fullscreen shell.
