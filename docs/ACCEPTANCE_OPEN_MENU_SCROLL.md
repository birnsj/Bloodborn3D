# Acceptance — open menu scroll

An open editor menu that is taller than the remaining window stays inside the window and scrolls. The wheel over that menu moves the menu. Opening a long asset list scrolls the current choice into view.

## What to check

1. Open the Prefab picker with a long list. The list stays inside the window and scrolls. The current prefab is visible when the list opens.
2. Wheel over that open list scrolls the list. The panel, viewport, and camera behind it do not move.
3. File → Open Recent, or another menu-bar submenu, stays visible beside the parent list and can scroll if it is long.
4. A right-click submenu stays visible beside the parent menu.
5. A type filter, parent-material list, and viewport Cam / View / Show list scroll when they are taller than the remaining space.
6. Creation Toolbox rollouts still wrap. They do not gain a scrollbar.

Covered by `openMenuScroll`, `horizontalBarScroll`, `assetSelect`, and `viewportPaneChrome`.
