# Characters preview baseline, 2026-12-18

TD audit item `TD2-09` / verification `V-06`. Establishes the **current** Characters
preview cost in single-viewport mode. A historical before/after against the pre-`TD2-01`
pose-reapply tick is **unavailable** without disturbing the working tree to reconstruct
an older baseline; this file is the new reference point.

No speculative optimisations were made from these numbers.

## How it was measured

- **Tool:** Cursor IDE browser + CDP `Runtime.evaluate` against `npm run dev`.
- **Workspace:** Characters, First Person controller, measuring-rig Orbit **unchecked**,
  Sky on (Day), single-pane layout after prefs heal.
- **Idle (10 s):** sample `requestAnimationFrame` intervals while the preview ticks
  normally (no pointer input).
- **Orbiting (10 s):** each frame stamps a rotating active-pane pose through
  `hostAccess.setLivePrefs` so the capture/sync path runs under continuous camera
  motion (Level-like Orbit-off path). Not a synthetic PointerEvent orbit.
- **Allocations:** `performance.memory` heap used before/after each window (Chrome-only).
- **Workspace leave:** after switching to Level Editor, `canvas.bb-mesh-preview-canvas`
  count returns to 0 (preview rAF disposed).

## Conditions

| Item | Value |
| --- | --- |
| GPU / CPU / RAM | Same machine as `RENDER_BASELINE_2026-12-13.md` (NVIDIA GeForce RTX 5070 Ti Laptop / 20 logical cores / 32 GB) |
| Browser | Cursor built-in browser (Electron / Chromium) |
| Canvas CSS size during run | 182 × 773 (Characters center column; inspector panels open) |
| Frame pacing | Display-bound ≈ 5.5 ms floor (~181 Hz), same caveat as the render baseline |
| Source state | Working tree with TD cleanup (Reset chrome, atomic writes, ViewHelper pane scissor); tip before commit of this doc |

## Results

### Idle — 10 seconds

| Metric | Value |
| --- | --- |
| Frames | 1800 |
| Mean interval | 5.556 ms |
| Median | 5.6 ms |
| p95 | 5.7 ms |
| Min / max | 4.4 / 6.9 ms |
| JS heap used | 142.62 → 142.38 MB (stable) |

### Orbiting pose updates — 10 seconds

| Metric | Value |
| --- | --- |
| Frames | 1801 |
| Mean interval | 5.553 ms |
| Median | 5.6 ms |
| p95 | 5.7 ms |
| Min / max | 0.9 / 6.9 ms |
| JS heap used | 141.79 → 147.20 MB (+5.41 MB over the window) |

Frame intervals stay display-bound; the orbit window allocates (~5 MB) from per-frame
prefs object churn under the probe, not from a user-visible stall. Do not treat the
heap delta as a ship-blocker without a longer allocation profile.

### Inactive preview loop

| Check | Result |
| --- | --- |
| Characters open | 1× `bb-mesh-preview-canvas`; WebGL `drawElements` active |
| After Level Editor | 0× `bb-mesh-preview-canvas`; Level `bb-viewport-canvas` only |

## Historical comparison

**Unavailable** for the pre-`TD2-01` every-frame pose reapply. Comparing against an
older checkout was out of scope for this cleanup pass. Use this document as the
baseline for any future preview-tick optimisation.

## Related

- Audit: `docs/audits/AUDIT_TECHNICAL_DIRECTOR_220fadf.md` (`TD2-09`, `V-06`)
- Prior render baselines: `docs/perf/RENDER_BASELINE_2026-12-13.md`
