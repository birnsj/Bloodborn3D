# Acceptance — Editor project + level checklists

Editor-only to-do lists (not level JSON, not player).

## Behaviour

- Level toolbar **Checklist** toggles a floating panel (next to Note / Show).
- Tabs: **Project** (whole workspace) and **Level** (keyed by open level filename).
- Add / check / edit / delete items. Drag the panel header to move. Drag the bottom-right corner to resize width/height (larger reveals more content; text size stays fixed; persisted).
- Persisted in `.editor-local/checklists.json` via localhost `/api/checklists` (localStorage fallback). The file is **tracked in git** with the project — editor save writes the file; **commit/push** is what syncs checklists to another machine.
- Level tab is keyed by the **open level filename** (e.g. `test-room.json` vs `subractive.json`). Switching levels shows that level’s list; Project tab is shared.
- Hidden in Play. Not present in the standalone player.
- Today there is one project (this workspace); File lists levels inside it. Multi-project can namespace later.
- Save path: edits update memory + localStorage immediately; disk PUT is debounced and flushed on panel unmount / tab hide. Checklist toolbar toggle uses the session cache (does not re-GET) so it cannot wipe in-flight typed tasks.

## Verify

- Automated: `checklists.test.js`; hoverHelp coverage for `checklists.*` ids.
- Manual: Checklist → add project + level tasks → switch level (level list swaps, project stays) → Play hides panel → Stop restores → refresh keeps data. Confirm `.editor-local/checklists.json` updates; commit if you need the list on another PC.
