# Acceptance — Canvas (work board / mindmap)

**Status:** Live v1 (2026-12-14). Designer-planned and approved for implementation in chat.
**2026-12-14 update:** Canvas stays a **full top-bar workspace**. Image Editor / Materials / Textures / Particles open in that workspace’s **tool dock** (float by default; drag to dock beside the board) — they do not force a bounce back to Level.

## Goal

A **Canvas** work board for planning: Project Art thumbnails on the left (no tags), an infinite board in the center for arranging images, sticky notes, labels, frames, and mindmap connectors. Multiple named canvases save/load as project `canvas` assets under `Canvases/`. Full-screen workspace with a tool dock so floating editors can sit beside the board.

## In scope (v1)

- Top-bar **Canvas** workspace tab opens the full Canvas editor.
- Left rail: Project Art Library / Projects / **External Libraries** / **Collections** (**no tags**), a **Size** slider, then a compact thumb grid to drag onto the board.
- Toolbar **prompt** field + **provider** dropdown + **Generate** seeds AI Assets (OpenArt / Tripo; ComfyUI soon) and switches there — no estimate or spend from Canvas.
- Board: pan (Hand tool / middle mouse), zoom (wheel), Select / Sticky / Label / Frame / Connect tools; **Board** dropdown changes background color (saved with the canvas).
- Drag Project Art thumbs onto the board → image cards (reference `artItemId` / path; pixels not embedded).
- Double-click an image card → Image Editor in the Canvas tool dock (both can sit side by side without leaving Canvas).
- Mindmap: connect two nodes, Add child sticky, Collapse / Expand branch.
- Opens or creates a **Default** canvas on enter; **Save** / **Save As** write to `Canvases/`; dirty boards also flush when leaving the workspace (no per-edit autosave / status text).
- **Settings** (active tool) save with the canvas JSON alongside view and Board background.
- **Send to Whiteboard** on image right-click (Project Art, Content Browser textures, OpenArt image results) places a card on the open/Default board and opens the Canvas workspace.
- New / Load / Save / Save As / Delete; HistoryStack undo/redo.
- Double-click a `canvas` asset in Asset Viewer → open in Canvas workspace.
- Authoring-only: standalone player does not load canvases.

## Out of scope (v1)

- Freehand ink, auto-layout, Visual Scripting graphs, multiplayer boards.
- Embedding the Level 3D viewport on the board.
- Project Art dependency graph for deleted art (broken-thumb placeholder only).

## Verify

### Automated

- `npm test` — `canvasDoc`, `canvasAssets`, `canvasDockPanel`
- `npm run lint` — do not raise warning count
- `npm run build`

### Manual

1. Open **Canvas** from the top bar (full workspace).
2. Confirm the left rail matches AI Assets Project Art (Library, Projects, External Libraries, Collections) with preview thumbs below and **no Tags** section.
3. Add sticky notes, a frame, and a label; Connect two stickies; Add child; Collapse.
4. Drag a Project Art image onto the board.
5. **Save** → appears under Content Browser **Canvases/**; **Load** restores items, connectors, and pan/zoom.
6. Double-click an image card → Image Editor opens over/beside Canvas (stay on Canvas; drag the float onto a dock strip to split).
7. Double-click the saved canvas in Asset Viewer → opens Canvas with that board.
