# Editor identity bars

Each editor shows a compact icon and title, so the open editor stays readable when a dock or float tab shows the asset name.

## What to check

- Materials, Textures, Image Works, Visual FX, Sky Works, Light Works, Avatars, Motion Shop, and Movie Works put that icon and title at the top of the right-hand details panel, as the first title of that panel.
- Level Editor, Project Art, AI Assets, Whiteboard, Visual Scripting, Dialogue, and UI Editor keep the title at the top of the panel, because those windows have no matching right-hand details panel.
- Materials / Textures / Visual FX / Sky Works / Light Works keep that title even when the float tab shows the open asset name.
- Sky Works and Movie Works right panels include **Collapse All** / **Expand All** for their sections, matching the other details panels.
- Modular Piece Editor shows the same kind of icon beside **Modular Piece Editor** in its window bar.
- Outliner, Details, Content Browser, Viewport, Layers, and Asset Viewer keep their existing panel titles.
- An empty Textures or Image Works window, and Materials **Convert to Instance**, keep the title at the top of the window because those views have no right-hand details panel.

Covered by `editorIdentityBar` and `editorRightPanelChrome`.
