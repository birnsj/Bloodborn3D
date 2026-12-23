/** Hover-help for sticky notes, checklists, and related editor helpers. */

export const EDITOR_HELPERS_HELP = {
  'assetRefs.reveal': {
    title: 'Show in Content Browser',
    body: 'Closes this window and jumps the Content Browser to the folder that holds this asset.',
  },
  'assetRefs.refresh': {
    title: 'Refresh References',
    body: 'Reads the project files again. Use it after saving or changing assets while this window is open.',
  },
  'stickyNotes.toggle': {
    title: 'Sticky notes',
    body: 'Adds a sticky note when this level has none, including after every note is deleted. After a note exists, shows or hides the notes, like Checklist. Notes stay saved while hidden. Stored in `.editor-local/sticky-notes.json` (not level JSON). Hidden in Play / player.',
  },
  'stickyNotes.add': {
    title: 'Add sticky note',
    body: 'Adds another reminder from + on a note header. The toolbar Note button creates the first note when this level has none. Drag the note header to move; drag the bottom-right corner to resize — notes sit above dock sashes and panels.',
  },
  'checklists.toggle': {
    title: 'Checklist',
    body: 'Opens or closes the notepad checklist. Project tasks live in `.editor-local/project-checklist.json` (this workspace). Level tasks save to `Levels/<level>.checklist`, next to the open level file. Prefs in `checklists.json`. Hidden in Play / player.',
  },
  'checklists.panel': {
    title: 'Checklist panel',
    body: 'White notepad for editor to-dos. Drag the header to move (respects UI scale). Drag the bottom-right corner to resize — larger shows more tasks and longer text. Tabs: Project (workspace) | Level (current level file only). Add, check off, edit, or delete items.',
  },
  'checklists.scale': {
    title: 'Resize checklist',
    body: 'Drag the bottom-right corner to change width and height. Text size stays the same so a bigger notepad reveals more. Size is saved in checklists.json prefs.',
  },
  'checklists.project': {
    title: 'Project checklist',
    body: 'Tasks for this BloodBound workspace. Stored in project-checklist.json. Stays the same when you switch levels.',
  },
  'checklists.level': {
    title: 'Level checklist',
    body: 'Tasks saved in the currently open level file (shown under the tabs). Saved next to the level file as you type; the level itself does not need saving. Switching levels swaps this list; it never shows another level’s tasks or the Project list.',
  },
  'checklists.add': {
    title: 'Add checklist item',
    body: 'Adds a new task to the active Project or Level list.',
  },
};
