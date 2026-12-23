/** Academy lesson 31 — sticky notes + project/level checklists. */
export const editorHelpersLesson = {
  id: 'editor-helpers',
  title: 'Sticky Notes & Checklists',
  summary: 'Editor-only sticky reminders and a notepad Checklist (Project tasks + Level tasks saved in the level), hidden in Play.',
  order: 31,
  starterPath: 'tutorials/getting-started.json',
  steps: [
    {
      id: 'intro',
      title: 'Authoring helpers',
      body: 'Sticky notes and the Checklist are for you while building. Sticky notes live under `.editor-local/`. Project checklist tasks live in `.editor-local/project-checklist.json`. Level checklist tasks are saved in a `.checklist` file next to the level (for example `subractive.checklist`), so they travel with it through git. None of them appear in Play or the standalone player.',
      terms: [
        { term: 'Sticky note', def: 'A colored 2D reminder you can park over the Viewport or side panels.' },
        { term: 'Checklist', def: 'A notepad with Project tasks (whole workspace) and Level tasks (the open level).' },
      ],
      verify: { type: 'manualConfirm', label: 'Continue' },
    },
    {
      id: 'sticky-note',
      title: 'Add a sticky note',
      body: 'On the Level toolbar, click Note (next to Reset Views). If this level has no notes, that click adds the first one. If every note is deleted, Note creates a new one. After a note exists, Note shows or hides the notes, like Checklist. Use + on a note header to add another reminder. Drag the note’s header to move it — it can sit over Outliner, Content Browser, or Details. Drag the bottom-right corner to resize. Use the color swatches or × to delete. Click Note again to hide all notes without deleting them.',
      highlight: ['stickyNotes.toggle', 'stickyNotes.add'],
      verify: { type: 'manualConfirm', label: 'I added a note' },
      failHint: 'Click Note on the Level toolbar (unavailable during Play).',
    },
    {
      id: 'checklist',
      title: 'Open the Checklist',
      body: 'Click Checklist on the Level toolbar. The white notepad has Project (this workspace — `project-checklist.json`) and Level (the open level only — saved next to the level file as you type, no level save needed) tabs. Add a project task and a level task, then switch levels: Level list swaps, Project stays. Drag the notepad header to move it; drag the bottom-right corner to resize; close with × or toggle Checklist again.',
      highlight: ['checklists.toggle', 'checklists.panel', 'checklists.add', 'checklists.scale'],
      verify: { type: 'manualConfirm', label: 'I used the Checklist' },
      explain: 'Play hides both helpers. Stop Play to see them again if they were open.',
    },
  ],
};
