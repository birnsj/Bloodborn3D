# Acceptance — Editor project + level checklists

Editor-only to-do lists (not level JSON, not player).

## Behaviour

- Level toolbar **Checklist** toggles a floating panel (next to Note / Show).
- Tabs: **Project** (this workspace) and **Level** (the open level file only).
- Add / check / edit / delete items. Drag the panel header to move. Drag the bottom-right corner to resize width/height (larger reveals more content; text size stays fixed; persisted).
- Persisted under `.editor-local/` via localhost `/api/checklists` (localStorage fallback):
  - `project-checklist.json` — Project tab (shared across levels in this workspace)
  - `level-checklists.json` — Level tab, keyed by level filename (e.g. `test-room.json`)
  - `checklists.json` — panel prefs only (visible, width, height)
- Files are **tracked in git** with the project — editor save writes the files; **commit/push** syncs to another machine.
- Switching levels changes only the Level tab list; Project tab stays the same. Level keys are normalized to basename + `.json`.
- Hidden in Play. Not present in the standalone player.
- Today there is one project (this workspace); File lists levels inside it. Multi-project can namespace later.
- Save path: edits update memory + localStorage immediately; disk PUT is debounced and flushed on panel unmount / tab hide. Checklist toolbar toggle uses the session cache (does not re-GET) so it cannot wipe in-flight typed tasks.

## Verify

- Automated: `checklists.test.js`; hoverHelp coverage for `checklists.*` ids.
- Manual: Checklist → Project add tasks → switch level (project list unchanged) → Level tab shows only that file’s tasks (empty if none) → Play hides panel → Stop restores → refresh keeps data. Confirm the three `.editor-local/*checklist*` files update; commit if you need the lists on another PC.
