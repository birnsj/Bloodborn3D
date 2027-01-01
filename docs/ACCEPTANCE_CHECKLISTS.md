# Acceptance — Editor project + level checklists

Editor-only to-do lists. Project tasks are workspace data. Level tasks are saved in a sidecar file next to the level JSON. Neither is level data, and neither is used by the player.

## Behaviour

- Level toolbar **Checklist** toggles a floating panel (next to **Note**).
- Tabs: **Project** (this workspace) and **Level** (the open level file only).
- Add / check / edit / delete items. Drag the panel header to move. Drag the bottom-right corner to resize width/height (larger reveals more content; text size stays fixed; persisted).
- Project tasks persist under `.editor-local/` via localhost `/api/checklists` (localStorage fallback):
  - `project-checklist.json` — Project tab (shared across levels in this workspace)
  - `checklists.json` — panel prefs only (visible, width, height)
- Level tasks persist next to the level: `public/assets/Levels/<name>.checklist` (`{ "schemaVersion": 1, "items": [{ id, text, done }] }`), via localhost `/api/level-checklist?level=<name>.json`. The sidecar is deleted when the list is empty. Level JSON is not changed, so editing tasks does **not** mark the level unsaved.
- The sidecar uses a `.checklist` extension, not `.json`, so the level list never shows it as a level.
- `.editor-local/level-checklists.json` was retired. Its tasks moved to `subractive.checklist`.
- Level tab edits wait until the sidecar has loaded. If the API can't be read, the tab shows an error and editing is off, so an empty list can't overwrite the file on disk.
- Files are **tracked in git** with the project — **commit/push** syncs project tasks and level sidecars to another machine.
- Switching levels changes only the Level tab list; Project tab stays the same.
- Not undoable (Ctrl+Z does not revert checklist edits).
- Rename moves the sidecar with the level (server). Delete removes it. Save As copies the tasks to the new name (Levels folder only; saving under the same name is a no-op). New Level starts with no tasks, clearing any left by a level it replaces. Pending task writes are flushed before rename/delete, and the old name's session copy is dropped, so a late write cannot recreate a sidecar.
- Hidden in Play. Not present in the standalone player.
- Today there is one project (this workspace); File lists levels inside it. Multi-project can namespace later.
- Save path: edits update memory + localStorage immediately; disk PUT is debounced and flushed on panel unmount / tab hide. Checklist toolbar toggle uses the session cache (does not re-GET) so it cannot wipe in-flight typed tasks.

## Verify

- Automated: `checklists.test.js` (workspace prefs + project) and `levelChecklist.test.js` (sidecar read/write/delete, client cache, level JSON unchanged); hoverHelp coverage for `checklists.*` ids.
- Manual: Checklist → Project add tasks → switch level (project list unchanged) → Level tab shows only that file’s tasks (empty if none) → add a Level task and confirm `<name>.checklist` appears next to `<name>.json` and the level is **not** marked unsaved → Play hides panel → Stop restores → refresh keeps data. Commit if you need the lists on another PC.
