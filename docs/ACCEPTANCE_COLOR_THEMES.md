# Acceptance — Grid Works color themes

View → **Theme** switches editor chrome colors. The 3D viewport fill stays the existing Viewport background setting.

| Theme | Look |
| --- | --- |
| Dark | Current Grid Works style. Default. |
| Graphite | Neutral gray, professional DCC chrome. |
| Midnight | Deeper blue-gray than Dark. |
| High Contrast | Stronger edges and text. |
| Custom | User colors for app background, panels, text, accent, selection, and borders. View → Theme → **Edit Custom Theme…**. |

The choice persists with layout prefs. Sessions saved while Midnight was the only look open as Dark.

## Checks

1. View → Theme lists Dark, Graphite, Midnight, High Contrast, and Custom, and marks the active one.
2. Dark matches the previous editor chrome.
3. Custom recolors the chrome from the six pickers and survives reload.
4. Reload keeps the last theme.
5. A saved Light session opens as Dark.
