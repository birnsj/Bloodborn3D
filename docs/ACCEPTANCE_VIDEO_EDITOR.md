# Acceptance: Movie Works (Video Editor timeline)

Designer-approved 2026-12-06: a standard Premiere-style timeline editor. Sequences are saved in the project as engine-neutral JSON. Export renders a new mp4 into `Videos/`
with the dev machine's own ffmpeg (free, local).

**2026-12-21:** Movie Works opens as a floating dockable window over Level Editor, Project Art, AI Assets, or Whiteboard. It no longer replaces the fullscreen shell.

## What it is

- Top-bar tab `Movie Works` (`WORKSPACES` in `layoutPrefs.js`) opens the editor (`src/editor/videoEditor/`) as a floating dock panel.
- Layout: Source bin (Videos / Sounds) · Program monitor · Inspector on top, a resizable splitter, the
  multi-track timeline below.
- Pure model and edit functions: `src/core/videoSequence.js`, `src/core/videoSequenceEdit.js` (no Three.js,
  React, or ffmpeg). Times are integer frames at the sequence fps. A higher track index draws on top.
  Clips on one track never overlap.
- Every edit goes through `HistoryStack` (`SequenceDocument`); a drag is one undo step.

## Tools

Selection (V), Track Select Forward (A), Ripple Edit (B), Rolling Edit (N), Razor (C), Slip (Y), Slide (U),
Hand (H), Zoom (Z). Also: Insert / Overwrite (`,` `.`), Lift / Extract (`;` `'`), Mark In / Out (I / O),
markers (M), Add Edit (Ctrl+K), snapping (S), track target, mute / solo / lock, add and delete tracks,
J K L shuttle. The full list is in Help → Keyboard Shortcuts → Movie Works
(`VIDEO_EDITOR_SHORTCUTS` in `videoEditorKeys.js`).

## Clip properties and transitions (Inspector)

The **Movie Works** icon and title sit at the top of the Inspector. **Collapse All** / **Expand All** hides or shows the Sequence, Clip, and Transition sections.

Name, Speed (0.25×–4×), Volume, Opacity (video), Fade in / out (frames). Transition on the cut in front of a
clip: **Cross Dissolve** (centred on the cut, needs spare source frames on both sides) or **Dip to Black**
(no handles needed). Options are disabled when the source has too little room.

## Save, open, export

- **Save** writes `Timelines/<id>.json` and a `timeline` registry entry (`vite-plugins/timelineAssets.js`).
  **Open…** lists saved timelines. Right-click a video or timeline asset → **Open in Movie Works**;
  double-click a timeline card opens it too.
- **Export mp4** (`vite-plugins/timelineRender.js`, `src/dev/video/ffmpegTimelineArgs.js`) probes every source,
  builds one ffmpeg command, shows progress with Cancel, then imports the result as a new `Videos/` asset
  tagged `timeline-render`. One render runs at a time (`RENDER_BUSY`).
- ffmpeg is required for Export only (`winget install Gyan.FFmpeg`, then restart the dev server). Without it
  Export reports `FFMPEG_MISSING`; editing, saving and preview still work.

## Preview versus export

The Program monitor is an approximation (a pool of media elements; no cross-clip audio mixing guarantees).
**The exported mp4 is the source of truth.** Check the final result by exporting.

## Player rule

AGENTS.md requires runtime features to be playable in the standalone player. The timeline is an **authoring
tool**: its output is an ordinary H.264 mp4 in `Videos/`, which is what a level or the player uses. The
player does not load sequences and `src/player` does not import any of this. This is a deliberate exception.

## Engine-neutral data

A sequence stores tracks, clips (asset id, start / in / out frames, speed, volume, opacity, fades,
transition), markers and fps / size. No Three.js, no ffmpeg flags.

## Verified automatically

`videoSequence*`, `videoTimelineRender` (argv for trims, speed, fades, both transitions, audio mix, NTSC fps),
`videoEditorSession`, `videoTimelineView`, `videoTimelineAssets` (save/load, registry), `videoEditorFiles`
(new / open / save / export flows, mocked), `videoEditorLaunch` (Open in Movie Works). The render job is
tested with a mocked ffmpeg runner.

## Verified in the browser (2026-12-06)

Workspace opens; place a clip from the bin; razor / Add Edit / selection / ripple / roll / slide / move to
track / undo; Cross Dissolve from the Inspector (drawn centred on the cut); Speed (clip shortens, 2× badge),
Opacity, Volume, Fade in; Save writes `Timelines/*.json` and appears under Open…; New then Open restores the
clips; the Content Browser Timelines folder and the card's **Open in Movie Works** item open the sequence.

## Not verified (manual)

- A real Export (ffmpeg is not installed on the development PC; the argv and job are covered by unit tests only).
- Real-time playback timing and audio sync in the monitor.
- Drag-and-drop from the Source bin (double-click and Insert / Overwrite buttons were used) and the Sounds tab.
- Slip's visual result in the UI (unit-tested only).

## Out of scope

Effects beyond opacity and fades, keyframes, titles, colour correction, nested sequences, multicam, audio
effects, a bundled ffmpeg, and the player loading sequences.
