import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from './EditorContext.jsx';
import {
  DEFAULT_EDIT_QUALITY,
  DEFAULT_PLAY_QUALITY,
  RENDER_QUALITY_IDS,
  RENDER_QUALITY_PRESETS,
} from '../core/renderQuality.js';
import { loadPreviewQuality, savePreviewQuality } from './renderQualityPrefs.js';
import { useDraggableDialog } from '../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../ui/WindowCloseButton.jsx';
import { helpProps } from '../ui/hoverHelp/helpProps.js';

const fmtScale = (value) => (value > 0 ? `${Math.round(value * 100)}%` : 'Off');
const fmtCount = (value) => (value > 0 ? String(value) : 'Off');

/** One row per budget. The numbers are fixed engine presets, so the table is read-only. */
const BUDGET_ROWS = [
  ['Pixel ratio cap', (b) => `${b.pixelRatioCap}x`],
  ['Shadow map max', (b) => `${b.shadowMapMax}px`],
  ['Planar reflectors', (b) => fmtCount(b.planarMax)],
  ['Planar texture max', (b) => (b.planarMax > 0 ? `${b.planarRtMax}px` : '-')],
  ['Planar redraw', (b) => (b.planarMax > 0 ? (b.planarMinInterval > 1 ? `every ${b.planarMinInterval} frames` : 'every frame') : '-')],
  ['Screen-space reflections', (b) => fmtScale(b.ssrScale)],
  ['Realtime probe captures / tick', (b) => (b.realtimeProbeCaptures > 0 ? String(b.realtimeProbeCaptures) : 'Once only')],
  ['Anti-aliasing (MSAA) max', (b) => (b.multisamplingMax > 0 ? `${b.multisamplingMax}x` : 'Off')],
  ['Volumetric shaft steps max', (b) => String(b.volumetricStepsMax)],
];

/**
 * Level -> Rendering Settings. Shows what each quality preset caps and sets the editor's
 * Preview quality. Presets never change level data; they only cap what the renderer spends.
 */
export function RenderingSettingsDialog({ open, onClose }) {
  // Mounted only while open so the Preview quality select starts from the saved value each time.
  return open ? <RenderingSettingsBody onClose={onClose} /> : null;
}

function RenderingSettingsBody({ onClose }) {
  const { runtimeRef } = useEditor();
  const [preview, setPreview] = useState(() => loadPreviewQuality() || '');
  const { dialogRef, headerDragProps } = useDraggableDialog(true);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const onPreviewChange = (value) => {
    setPreview(value);
    const saved = savePreviewQuality(value || null);
    runtimeRef?.current?.setRenderQuality(saved);
  };

  return createPortal(
    <div className="bb-dialog-backdrop" role="presentation">
      <div
        className="bb-dialog bb-dialog--settings bb-dialog--rendering"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-rendering-settings-title"
        ref={dialogRef}
      >
        <div className="bb-dialog__header" {...headerDragProps}>
          <h2 id="bb-rendering-settings-title" className="bb-dialog__title">Rendering Settings</h2>
          <WindowCloseButton onClick={() => onClose?.()} />
        </div>
        <div className="bb-dialog__body">
          <p className="bb-settings__intro">
            A quality preset caps what the renderer may spend. It never changes your level: shadow
            sizes, reflections and post-processing stay as authored, and the lower of the authored
            value and the preset cap is used. The numbers are fixed engine presets.
          </p>
          <label
            className="bb-settings__row"
            {...helpProps('renderingSettings.previewQuality')}
          >
            <span className="bb-settings__label">
              Preview quality
              <span className="bb-settings__hint">
                {`Editor viewport and Play. Auto is ${RENDER_QUALITY_PRESETS[DEFAULT_EDIT_QUALITY].label} while editing and ${RENDER_QUALITY_PRESETS[DEFAULT_PLAY_QUALITY].label} in Play.`}
              </span>
            </span>
            <span className="bb-settings__control">
              <select
                className="bb-settings__select"
                value={preview}
                onChange={(e) => onPreviewChange(e.target.value)}
                aria-label="Preview quality"
              >
                <option value="">Auto</option>
                {RENDER_QUALITY_IDS.map((id) => (
                  <option key={id} value={id}>{RENDER_QUALITY_PRESETS[id].label}</option>
                ))}
              </select>
            </span>
          </label>
          <table className="bb-settings__table" aria-label="Quality preset budgets">
            <thead>
              <tr>
                <th scope="col">Budget</th>
                {RENDER_QUALITY_IDS.map((id) => (
                  <th key={id} scope="col">{RENDER_QUALITY_PRESETS[id].label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BUDGET_ROWS.map(([label, format]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {RENDER_QUALITY_IDS.map((id) => (
                    <td key={id}>{format(RENDER_QUALITY_PRESETS[id])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="bb-settings__intro">
            The game&apos;s own default is set under Edit → Game Settings → Default Quality. The
            player also accepts <code>?quality=low|medium|high|ultra</code> in its URL.
          </p>
        </div>
        <div className="bb-dialog__footer">
          <button type="button" className="bb-btn" onClick={() => onClose?.()}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
