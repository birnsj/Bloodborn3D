# Acceptance — Create Project (new directory + switch)

**Date:** 2026-12-07  
**Scope:** File → Create Project / Open Project so a fresh game tree proves the Project Content / Engine Content split.

## Done

- Active project roots (`vite-plugins/projectWorkspace.js`): default BloodBound = `public/assets` + repo `project-art/`; created projects under a chosen parent folder as `<parent>/<slug>/{assets,project-art}` (default parent = repo `projects/`).
- Create Project dialog: name + **Create in folder** with **Browse…** (Windows Explorer / OS folder picker via localhost API; Explorer opens when the dialog appears). Typed paths are also accepted. Known projects are remembered in `.editor-local/known-projects.json`.
- Persist choice in `.editor-local/active-project.json` (gitignored). Asset / level / sky / project-art APIs follow the active root; creating inside `public/assets` / `public/` / `src` / `node_modules` / `dist` is refused.
- `POST /api/projects?action=create` copies Engine Content from the tool kit only, seeds empty Project Content kind folders, writes an engine-only `registry.json`, empty project-art library, and `project.json`, then switches active.
- Dev `/assets/*` middleware serves the active assets directory.
- File → **Create Project…** / **Open Project…**; the File menu bar shows **project / level** on the right (and mirrors that in the browser tab title); editor refreshes registry, levels, and Project Art after a switch, then restores the **last loaded level** from Open Recent when it still exists in that project; otherwise boots an empty session with the **default Play controller** selected and **starter lighting/sky** (does not run File → New Level / write a starter room). Editor startup uses the same last-loaded preference (falls back to `test-room.json` when present).
- Unit tests: `createProjectWorkspace.test.js`. Player / shipped builds still use `public/assets` (v1 out of scope).

## Level picker rules (Explorer)

- Open Level / Save Level As / New Level use Windows Explorer and must pick a `.json` inside the active project's `Project Content/Levels` or `Engine Content/Levels`.
- The editor still loads and saves by short name and the server picks the folder (existing file first, else `Engine Content/Levels` for `acceptance-*`, `verify-*`, `tutorials/` names, else `Project Content/Levels`). The picker therefore refuses a choice that would resolve to a different file (`LEVEL_LOCATION_MISMATCH`), e.g. a new `acceptance-x.json` in Project Content, or a same-named copy shadowed by another root. Covered by `nativeFileDialogs.test.js`.

## Explorer dialog behaviour

- Windows dialogs use an invisible top-most owner (`vite-plugins/nativeDialogRunner.js`) so they open in front of the browser, not behind it.
- An unanswered dialog is killed after 10 minutes and treated as Cancel, so no PowerShell process is left running.

## Manual checks

1. File → Create Project… → Windows Explorer opens for the parent folder; enter a name and Create. Confirm a new `<name>` folder appears there. Content Browser: **Engine Content** populated; **Project Content** empty kind folders only.
2. View → Hide Engine Content still works. Import a texture → lands under that project’s Project Content.
3. File → Open Project… → Windows Explorer; pick a project folder (or the BloodBound3D tool folder / `public` / `public/assets` for BloodBound) → mansion / Project Content assets return for BloodBound.
4. Restart the editor: last active project restores from `.editor-local/active-project.json`, and the last level from Open Recent loads when it still exists (otherwise starter empty session / `test-room.json` fallback on BloodBound).
5. Load a level, Create or Open another project that also has that level name (or return to BloodBound): the same last-loaded level restores instead of always starting empty.
