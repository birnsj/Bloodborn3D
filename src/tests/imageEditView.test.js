import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cropReadout, regionFromDrag, resizeCrop } from '../editor/imageEdit/cropGeometry.js';
import {
  DEFAULT_GRID,
  GRID_SIZES,
  gridCellScreenPx,
  nearestLine,
  snapMoveRect,
  snapPoint,
  snapResizedRect,
} from '../editor/imageEdit/gridSnap.js';
import {
  DEFAULT_VIEW,
  VIEW_ZOOM_MAX,
  VIEW_ZOOM_MIN,
  actualSizeZoom,
  clampPan,
  clampZoom,
  previewEdgeFor,
  sliderToZoom,
  wheelZoom,
  zoomAbout,
  zoomPercent,
  zoomToSlider,
} from '../editor/imageEdit/viewTransform.js';
import { cropPixels } from '../editor/imageEdit/imageEditRecipe.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

describe('Edit Image grid sizes', () => {
  it('offers power-of-two pixel sizes with a default in the list', () => {
    expect(GRID_SIZES).toEqual([8, 16, 32, 64, 128, 256]);
    expect(GRID_SIZES).toContain(DEFAULT_GRID);
  });

  it('snaps to the nearest grid line, and the far picture edge counts as a line', () => {
    expect(nearestLine(100, 32, 1000)).toBe(96);
    expect(nearestLine(112, 32, 1000)).toBe(128);
    // 992 is the last grid line below 1000; 998 is nearer the picture edge than that line.
    expect(nearestLine(990, 32, 1000)).toBe(992);
    expect(nearestLine(998, 32, 1000)).toBe(1000);
    expect(nearestLine(-5, 32, 1000)).toBe(0);
  });

  it('snaps a point to a crossing in picture pixels', () => {
    const p = snapPoint({ x: 0.1, y: 0.26 }, 64, 1000, 500);
    expect(near(p.x * 1000, 128)).toBe(true);
    expect(near(p.y * 500, 128)).toBe(true);
    const off = { x: 0.123, y: 0.456 };
    expect(snapPoint(off, 0, 1000, 500)).toBe(off);
  });
});

describe('Edit Image snap: crop box', () => {
  const W = 1024;
  const H = 1024;

  it('moves a box so its nearer edge lands on a grid line, keeping its size', () => {
    const r = snapMoveRect({ x: 0.1, y: 0.2, w: 0.3, h: 0.3 }, 64, W, H);
    expect(r.w).toBe(0.3);
    expect(r.h).toBe(0.3);
    // x: left edge 102.4 is 25.6 off a line, right edge 409.6 is 25.6 off; either way it is on a line.
    const left = r.x * W;
    const right = (r.x + r.w) * W;
    expect(near(left % 64, 0, 1e-6) || near(right % 64, 0, 1e-6)).toBe(true);
    const top = r.y * H;
    const bottom = (r.y + r.h) * H;
    expect(near(top % 64, 0, 1e-6) || near(bottom % 64, 0, 1e-6)).toBe(true);
  });

  it('never moves a box off the picture', () => {
    const r = snapMoveRect({ x: 0.69, y: 0.69, w: 0.3, h: 0.3 }, 256, W, H);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('resizes with the opposite corner fixed and the dragged corner on the grid', () => {
    const start = { x: 0.1, y: 0.1, w: 0.4, h: 0.4 };
    const raw = resizeCrop(start, 'se', 0.113, 0.071);
    const snapped = snapResizedRect(raw, 'se', 64, W, H);
    expect(near(snapped.x, 0.1)).toBe(true);
    expect(near(snapped.y, 0.1)).toBe(true);
    expect(near(((snapped.x + snapped.w) * W) % 64, 0, 1e-6)).toBe(true);
    expect(near(((snapped.y + snapped.h) * H) % 64, 0, 1e-6)).toBe(true);
  });

  it('keeps a locked shape: the width snaps and the height follows', () => {
    const raw = { x: 0.1, y: 0.1, w: 0.3, h: 0.3 };
    const snapped = snapResizedRect(raw, 'se', 64, W, H, { aspect: 1 });
    expect(near((snapped.w * W) % 64, 0, 1e-6)).toBe(true);
    expect(near(snapped.w / snapped.h, raw.w / raw.h, 1e-9)).toBe(true);
  });

  it('does nothing when the grid is off', () => {
    const r = { x: 0.123, y: 0.4, w: 0.2, h: 0.2 };
    expect(snapMoveRect(r, 0, W, H)).toBe(r);
    expect(snapResizedRect(r, 'se', 0, W, H)).toBe(r);
  });

  it('works out how big a grid cell is on screen', () => {
    expect(gridCellScreenPx(32, 1024, 512)).toBe(16);
    expect(gridCellScreenPx(0, 1024, 512)).toBe(0);
  });
});

describe('Edit Image coordinate readout', () => {
  it('shows the top-left corner and size of the box in picture pixels', () => {
    expect(cropReadout({ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }, 1024, 512))
      .toBe('X 256  Y 256  ·  W 512  H 128');
  });

  it('matches the saved crop rounding (the readout never disagrees with the output)', () => {
    const rect = { x: 0.1234, y: 0.3, w: 0.5, h: 0.4 };
    const p = cropPixels(1000, 700, rect);
    expect(cropReadout(rect, 1000, 700)).toBe(`X ${p.x}  Y ${p.y}  ·  W ${p.w}  H ${p.h}`);
  });

  it('shows the full picture when there is no crop', () => {
    expect(cropReadout(null, 640, 480)).toBe('X 0  Y 0  ·  W 640  H 480');
  });
});

describe('Edit Image Select Region', () => {
  it('draws a box from the drag start in any direction', () => {
    const se = regionFromDrag({ x: 0.2, y: 0.2 }, { x: 0.5, y: 0.6 });
    expect(near(se.x, 0.2) && near(se.y, 0.2) && near(se.w, 0.3) && near(se.h, 0.4)).toBe(true);
    const nw = regionFromDrag({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.2 });
    expect(near(nw.x, 0.2) && near(nw.y, 0.2) && near(nw.w, 0.3) && near(nw.h, 0.4)).toBe(true);
    const ne = regionFromDrag({ x: 0.2, y: 0.6 }, { x: 0.5, y: 0.2 });
    expect(near(ne.x, 0.2) && near(ne.y, 0.2) && near(ne.w, 0.3) && near(ne.h, 0.4)).toBe(true);
  });

  it('stops at the picture edge', () => {
    const r = regionFromDrag({ x: 0.8, y: 0.8 }, { x: 1, y: 1 });
    expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('keeps a locked shape (16:9 on a square picture)', () => {
    const aspect = 16 / 9;
    const r = regionFromDrag({ x: 0.1, y: 0.1 }, { x: 0.6, y: 0.5 }, { aspect, imgAspect: 1 });
    expect(near(r.w / r.h, aspect, 1e-6)).toBe(true);
  });

  it('snaps the box to the grid while drawing', () => {
    const W = 1024;
    const H = 1024;
    const r = regionFromDrag({ x: 0.2, y: 0.2 }, { x: 0.513, y: 0.607 }, { snap: { grid: 64, W, H } });
    expect(near(((r.x + r.w) * W) % 64, 0, 1e-6)).toBe(true);
    expect(near(((r.y + r.h) * H) % 64, 0, 1e-6)).toBe(true);
  });
});

describe('Edit Image view: zoom and pan', () => {
  it('limits the zoom', () => {
    expect(clampZoom(100)).toBe(VIEW_ZOOM_MAX);
    expect(clampZoom(0.001)).toBe(VIEW_ZOOM_MIN);
    expect(clampZoom('nope')).toBe(1);
  });

  it('zooms about a point so the picture under it stays put', () => {
    const anchor = { x: 120, y: -40 };
    const before = { zoom: 2, x: 30, y: -10 };
    const after = zoomAbout(before, 4, anchor);
    // A picture point's screen position is anchor-independent: p = t + q * zoom, q fixed.
    const q = { x: (anchor.x - before.x) / before.zoom, y: (anchor.y - before.y) / before.zoom };
    expect(near(after.x + q.x * after.zoom, anchor.x, 1e-6)).toBe(true);
    expect(near(after.y + q.y * after.zoom, anchor.y, 1e-6)).toBe(true);
  });

  it('wheel up zooms in and wheel down zooms out', () => {
    expect(wheelZoom(DEFAULT_VIEW, -100, { x: 0, y: 0 }).zoom).toBeGreaterThan(1);
    expect(wheelZoom(DEFAULT_VIEW, 100, { x: 0, y: 0 }).zoom).toBeLessThan(1);
  });

  it('keeps part of the picture on the stage when panning', () => {
    const frame = { width: 400, height: 300 };
    const stage = { w: 800, h: 600 };
    const far = clampPan({ zoom: 1, x: 5000, y: -5000 }, frame, stage, 48);
    expect(far.x).toBe((400 + 800) / 2 - 48);
    expect(far.y).toBe(-((300 + 600) / 2 - 48));
    expect(clampPan({ zoom: 1, x: 10, y: 10 }, frame, stage)).toMatchObject({ x: 10, y: 10 });
  });

  it('reports zoom as a percentage of real picture pixels', () => {
    // A 2000 px picture fitted into 500 screen px is 25%; zoomed 4x it is 100%.
    expect(zoomPercent(2000, 500, 1)).toBe(25);
    expect(zoomPercent(2000, 500, 4)).toBe(100);
    expect(actualSizeZoom(2000, 500)).toBe(4);
  });

  it('asks for a sharper preview in steps as the zoom grows', () => {
    expect(previewEdgeFor(900)).toBe(1400);
    expect(previewEdgeFor(2000)).toBe(2800);
    expect(previewEdgeFor(9000)).toBe(4096);
  });

  it('maps the zoom slider both ways', () => {
    expect(near(sliderToZoom(zoomToSlider(3)), 3, 1e-2)).toBe(true);
    expect(sliderToZoom(zoomToSlider(1))).toBe(1);
  });
});

describe('Edit Image view: wiring', () => {
  const dialog = read('../editor/imageEdit/ImageEditPanel.jsx');

  it('the dialog has Select Region, the grid and snap controls and the view controls', () => {
    expect(dialog).toMatch(/Select Region/);
    expect(dialog).toMatch(/<RegionSelectLayer/);
    expect(dialog).toMatch(/<GridSnapSection/);
    expect(dialog).toMatch(/<ViewSection/);
    expect(dialog).toMatch(/snap=\{snap\}/);
  });

  it('every new control has hover help, and none is on a panel or section', () => {
    const ids = [
      'imageEdit.selectRegion', 'imageEdit.zoom', 'imageEdit.fitView', 'imageEdit.actualSize',
      'imageEdit.showGrid', 'imageEdit.gridSize', 'imageEdit.snap',
    ];
    for (const id of ids) expect(HELP_CONTENT[id]).toBeTruthy();
    const controls = read('../editor/imageEdit/ImageEditViewControls.jsx');
    expect(controls).not.toMatch(/<section[^>]*helpProps/);
    expect(dialog).not.toMatch(/<section[^>]*helpProps/);
  });

  it('Escape only leaves Select Region, and is listened for only while that tool is on', () => {
    expect(dialog).toMatch(/if \(!regionMode\) return undefined;/);
    expect(dialog).toMatch(/setRegionMode\(false\);\s*\};\s*window\.addEventListener\('keydown'/);
    expect(dialog).not.toMatch(/closeImageEdit\(\);\s*\};\s*window\.addEventListener/);
  });

  it('the crop overlay applies the snap', () => {
    const overlay = read('../editor/imageEdit/CropOverlay.jsx');
    expect(overlay).toMatch(/snapMoveRect/);
    expect(overlay).toMatch(/snapResizedRect/);
  });
});
