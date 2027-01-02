# Editor data protection — acceptance

Audit Batch 4 (findings #7–11), 2027-01-01. Automated cover: `editorDataProtection.test.js`,
`editorLifecycle.test.js`.

## Behaviour

1. **Editor windows keep their keys.** An editor window takes the keys as soon as it is opened or restored
   from the tray, with no click inside it, also while its code or data is still loading. Delete, Ctrl+D, Space,
   Escape and the other Level shortcuts then do nothing to the level, also after a click on its title tab or
   frame. Closing or minimizing it (with its buttons or its toolbar button) leaves the keys with any other
   editor window still on screen. Clicking in the level, or having no editor window left on screen, gives the
   keys back. Covers the ten dockable editors, Line Producer and the Modular Piece Editor. Ctrl+Shift+S still saves all, and plain Ctrl+S still reaches the level from the editors that never
   saved on it.
2. **Unsaved editor work is counted.** Closing the tab warns about any unsaved editor, Canvas, Movie Works or
   Details material edit. Package Game saves what it can and stops, naming what is still unsaved.
3. **Material edits made in Details stay with that material** until Save or Cancel, across selection changes.
   If the material was saved elsewhere meanwhile, the panel says so.
4. **Switching projects** is refused while a video render, an import, a generation or a save is still running.
   Otherwise it asks about the level and each unsaved editor first. A tab still showing the previous project
   cannot write into the new one; the save is refused with "Not saved: …".
5. **Tutorials** never restore over a level opened during the tutorial. A level with unsaved changes that a
   tutorial set aside is asked about before it is dropped.

## Manual checks

| Step | Expected | Checked 2027-01-01 |
|---|---|---|
| Select a wall, open Materials or Line Producer, without clicking in it press Delete, Ctrl+D, Space, Escape | Wall stays selected; nothing duplicated or maximized | Browser |
| Same for each of the other ten editor windows | Same | Browser (scripted key events) |
| Open Line Producer or the Modular Piece Editor from Tools and press the keys before it appears | Wall stays | Browser (scripted key events) |
| With a window open, click in the level and use the same keys | They work on the level | Browser |
| Click in a window, minimize it with no other editor window on screen, press Ctrl+D | Wall is duplicated | Browser |
| With several windows open, close or minimize the top one and press the keys | Wall stays | Browser (scripted key events) |
| Click the level, close the top window with its toolbar button, press the keys | Wall stays while another window is on screen | Browser (scripted key events) |
| Reload with windows open, click one, minimize it, press the keys | Wall stays while another window is on screen | Browser (scripted key events) |
| Restore it from the tray, press Delete | Wall stays | Browser |
| Select a wall, open Materials, click inside the window, press Delete, Ctrl+D, Escape | Wall stays, still selected | Browser |
| Click the window's title tab, press Delete | Wall stays | Browser |
| Click back in the viewport, press Escape | Deselects | Browser |
| Change a material value in Details, select another asset, return | Value kept, marked unsaved; Cancel restores it | Browser |
| File → Open Project with an unsaved material edit, then Cancel | Level prompt, then material prompt; nothing switches | Browser |
| Send a write naming another project | Refused (409 `PROJECT_CHANGED`) | Browser |
| Complete a real project switch with two projects, two tabs, then Ctrl+S in the stale tab | Refused (409 `PROJECT_CHANGED`), edit stays in the tab, no file in either project changes | Browser |
| Switch back to the first project | Opens normally | Browser |
| Open Project during a real video render or AI import | Refused with the job named | Not yet (tests only; no paid run) |
| Finish a tutorial after opening another level | The opened level stays | Not yet (tests only) |

## Limits

- A window brought back by the saved layout when the editor loads takes no keys until you click in it or
  open it again.
- A wall deleted during one scripted test run could not be traced: the run did not record which windows were
  on screen. Closing a window while others stayed open, and a loading gap in two windows, both let keys
  through then and are fixed; neither is proven to be that deletion.
- Checklist, Ask ChatGPT, the Project Art float and Camera View are not editors and do not take the keys.
- A tab left on the previous project can show the new project's asset list when it refreshes. It cannot write
  to that project.
- Running work blocks the switch; it is not cancelled.
- The switch also waits on an OpenArt generation that only stages files.
- Writes sent without the tab's project header (scripts, command-line tools) are accepted as before.
- `vite-plugins/videoToolsApi.js` always looks in `public/assets`, so it does not follow the open project.
  Older than this batch.
