/** Hover-help for sticky notes, checklists, and related editor helpers. */

export const EDITOR_HELPERS_HELP = {
  'stickyNotes.add': {
    title: 'Sticky note',
    body: 'Adds an editor-only 2D reminder over the Level workspace (Viewport and side panels). Level toolbar next to Reset Views. Stored in `.editor-local/sticky-notes.json` (git-tracked with the project, not level JSON). Hidden in Play / player. Drag the note header to move; drag the bottom-right corner to resize — notes sit above dock sashes and panels.',
  },
  'stickyNotes.visible': {
    title: 'Show sticky notes',
    body: 'When unchecked, sticky notes stay saved but are hidden. Adding a note turns this back on.',
  },
  'checklists.toggle': {
    title: 'Checklist',
    body: 'Opens or closes the notepad checklist. Project tasks cover this workspace; Level tasks follow the open level file. Stored in `.editor-local/checklists.json` (git-tracked, not level JSON). Hidden in Play / player.',
  },
  'checklists.panel': {
    title: 'Checklist panel',
    body: 'White notepad for editor to-dos. Drag the header to move (respects UI scale). Drag the bottom-right corner to resize — larger shows more tasks and longer text. Tabs: Project | Level. Add, check off, edit, or delete items.',
  },
  'checklists.scale': {
    title: 'Resize checklist',
    body: 'Drag the bottom-right corner to change width and height. Text size stays the same so a bigger notepad reveals more. Saved with the checklist file.',
  },
  'checklists.project': {
    title: 'Project checklist',
    body: 'Tasks for the whole BloodBound project (this workspace). Stays the same when you switch levels.',
  },
  'checklists.level': {
    title: 'Level checklist',
    body: 'Tasks for the currently open level file only. Switching levels shows that level’s list.',
  },
  'checklists.add': {
    title: 'Add checklist item',
    body: 'Adds a new task to the active Project or Level list.',
  },
};
