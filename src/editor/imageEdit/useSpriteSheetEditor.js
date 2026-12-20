import { useCallback, useMemo, useState } from 'react';
import { findAsset } from '../../assets/AssetRegistry.js';
import { spriteSheetOfTexture } from '../../assets/spriteSheet.js';
import {
  coverageFromRgba,
  detectSpriteSheet,
  spriteSheetCellCoverage,
} from '../../assets/spriteSheetDetect.js';
import { draftFromSheet, patchDraft, sameSheet, sheetFromDraft } from './spriteSheetDraft.js';

/** Coverage bytes of the picture as saved (not the edited preview), or null if it cannot be read. */
function readCoverage(img) {
  try {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    return { coverage: coverageFromRgba(data, width, height), width, height };
  } catch {
    return null;
  }
}

/**
 * State for Edit Image's Sprite Sheet section. Works on the texture as saved: the grid belongs to
 * the file on disk, so the panel only offers it while the picture has no unsaved edits.
 */
export function useSpriteSheetEditor({ source, img, registry, updateTextureMeta, notify }) {
  const assetId = source?.origin === 'texture' && !source.isDefaultSample ? source.assetId : null;
  const asset = assetId ? findAsset(registry, assetId) : null;
  const saved = spriteSheetOfTexture(asset);
  const savedKey = JSON.stringify(saved);

  const [draft, setDraft] = useState(() => draftFromSheet(saved));
  const [draftBase, setDraftBase] = useState(savedKey);
  const [showGrid, setShowGrid] = useState(true);
  const [detection, setDetection] = useState(null);
  const [wantPixels, setWantPixels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // A save (or a change made elsewhere) resets the draft to what is on disk.
  if (draftBase !== savedKey) {
    setDraftBase(savedKey);
    setDraft(draftFromSheet(saved));
  }

  const sheet = sheetFromDraft(draft);
  const dirty = !sameSheet(sheet, saved);

  // Pixels are read only once there is a grid to show or Detect was pressed (big textures are slow).
  const needPixels = Boolean(img && assetId && (wantPixels || sheet));
  const pixels = useMemo(() => (needPixels ? readCoverage(img) : null), [needPixels, img]);
  const { columns, rows } = draft;
  const cells = useMemo(
    () => (pixels && columns * rows > 1
      ? spriteSheetCellCoverage(pixels.coverage, pixels.width, pixels.height, { columns, rows })
      : []),
    [pixels, columns, rows],
  );

  const update = useCallback((patch) => {
    setMessage(null);
    setDraft((d) => patchDraft(d, patch));
  }, []);

  const detect = useCallback(() => {
    const px = pixels || (img ? readCoverage(img) : null);
    setWantPixels(true);
    if (!px) {
      setMessage({ ok: false, text: 'Could not read the picture to detect a grid.' });
      return;
    }
    const result = detectSpriteSheet({ ...px, name: source?.fileName || source?.name || '' });
    setDetection(result);
    setMessage(null);
    if (result.best) {
      const best = result.best;
      setDraft((d) => patchDraft(d, { columns: best.columns, rows: best.rows, frameCount: best.frameCount }));
    }
  }, [pixels, img, source?.fileName, source?.name]);

  const pickCandidate = useCallback((c) => {
    setMessage(null);
    setDraft((d) => patchDraft(d, { columns: c.columns, rows: c.rows, frameCount: c.frameCount }));
  }, []);

  const save = useCallback(async () => {
    if (!assetId || !updateTextureMeta) return;
    setSaving(true);
    try {
      await updateTextureMeta(assetId, { spriteSheet: sheet });
      setDetection(null);
      setMessage({ ok: true, text: sheet ? 'Sprite sheet saved on the texture.' : 'Sprite sheet removed from the texture.' });
      notify?.(sheet ? 'Sprite sheet saved' : 'Sprite sheet removed', { dialog: false });
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not save the sprite sheet.' });
    } finally {
      setSaving(false);
    }
  }, [assetId, updateTextureMeta, sheet, notify]);

  const revert = useCallback(() => {
    setMessage(null);
    setDetection(null);
    setDraft(draftFromSheet(saved));
  }, [saved]);

  return {
    available: Boolean(assetId && asset),
    draft,
    sheet,
    saved,
    dirty,
    cells,
    showGrid,
    setShowGrid,
    detection,
    message,
    saving,
    update,
    detect,
    pickCandidate,
    save,
    revert,
  };
}
