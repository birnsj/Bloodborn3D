# Acceptance — Canvas (work board / mindmap)

**Status:** Live v1 (2026-12-14). Designer-planned and approved for implementation in chat.
**2026-12-14 update:** Canvas stays a **full top-bar workspace**. Image Editor / Materials / Textures / Particles open in that workspace’s **tool dock** (float by default; drag to dock beside the board) — they do not force a bounce back to Level.
**2026-12-21:** Whiteboard is one of the four fullscreen shells. Avatars, Motion Shop, Movie Works, Image Editor, Materials, Textures, and Visual FX open as floating windows over the board and can dock beside it.

## Goal

A **Canvas** work board for planning: Project Art thumbnails on the left (no tags), an infinite board in the center for arranging images, sticky notes, labels, frames, and mindmap connectors. Multiple named canvases save/load as project `canvas` assets under `Project Content/Canvases/`. Full-screen workspace with a tool dock so floating editors can sit beside the board.

## In scope (v1)

- Top-bar **Whiteboard** workspace tab opens the full Canvas editor.
- Left rail: **Project Art** / Projects / **External Libraries** / **Collections** (**no tags**), a **Size** slider, then a compact thumb grid to drag onto the board. All Assets, Recent, and Favorites sit under Project Art as one compact row.
- Toolbar **AI** button places an **AI node** at the view centre. For / API / Mode / text / Generate / Wizard / Sheet / Link image live **on the card**. **For** keeps the full purpose list when linking or switching API (Object List, Environment, 3D Model Reference, …). Linking images prefers Image to image / Image to 3D Mode. **Object List** is a text job: **Generate** runs OpenAI / Local AI (`estimateAndChat`; Generate = spend confirm), writes the list onto the card (vision when images are linked on OpenAI or a local Ollama vision model). Check items in the list, then **Sheet** runs OpenArt on the Whiteboard (estimate → spend confirm → generate) with an on-card **progress meter**, saves to Project Art / AI Assets, and places a linked image card beside the AI node — no workspace switch. **Tripo / Meshy** on the AI node: **3D** scope **Whole sheet** (linked image → one mesh) or **Each checked** (Object List selection → Tripo text-to-3D per prop; Meshy requires Whole sheet). **Generate** runs estimate → spend confirm → jobs with progress, then **orbit preview cards** plus baked **PNG thumbnails** (Project Art `AI Assets/Mesh Thumbs`, `meshThumb` so they are not generation refs) connected to the AI node. **Save meshes** folder-picks and imports only that node's session previews. API stays switchable on Object List (hint: Generate = OpenAI / Local AI; Tripo/Meshy for 3D). Other image purposes: **Generate** seeds AI Assets (OpenArt) — no spend. **Wizard** opens Room / Prop / Character with Brief + tray refs — no spend.
- Board: pan (Hand tool / middle mouse), zoom (wheel), Select / Sticky / Label / Frame / Connect tools; **Board** dropdown changes background color (saved with the canvas).
- Drag Project Art thumbs onto the board → image cards (reference `artItemId` / path; pixels not embedded).
- Double-click an image card → Image Editor in the Canvas tool dock (both can sit side by side without leaving Canvas).
- Mindmap: connect two nodes, Add child sticky, Collapse / Expand branch.
- Opens or creates a **Default** canvas on enter; **Save** / **Save As** write to `Canvases/`. Leaving Whiteboard with unsaved changes asks Save / Don't Save / Cancel and does not write the canvas unless Save is chosen (no per-edit autosave / status text). Closing a dirty Materials, Textures, Image Works, Visual FX, Sky Works, Light Works, Avatars, or Movie Works window asks the same way.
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

- Hover help: `workspace.canvas` + `canvas.*` on AI toolbar / node controls; Encyclopedia **Whiteboard** / **Whiteboard AI node**. Manual §1.6.
- `npm test` — `canvasDoc`, `canvasAssets`, `canvasDockPanel`, `canvasPromptGenerate`, `hoverHelp`, `encyclopedia`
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
