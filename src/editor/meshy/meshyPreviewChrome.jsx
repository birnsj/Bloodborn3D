import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SkyBoxControls } from '../materials/SkyBoxControls.jsx';
import { PREVIEW_SCALE_MARKS } from './previewScaleMarks.js';
import { previewRigLabel } from './detectSkeletonRig.js';

const PREVIEW_VIEW_MODES = [
  { id: 'textured', label: 'Textured' },
  { id: 'untextured', label: 'Untextured' },
  { id: 'wireframe', label: 'Wireframe' },
];

function formatPreviewBytes(n) {
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtMeters(n) {
  return Number(n).toFixed(2);
}

function previewSizeLabel(stats) {
  if (!stats?.sizeMeters) return null;
  const s = stats.sizeMeters;
  return `${fmtMeters(s.x)} × ${fmtMeters(s.y)} × ${fmtMeters(s.z)} m`;
}

/**
 * View / light / overlay controls previously in the Meshy preview top toolbar.
 */
export function MeshyPreviewToolbar({
  viewMode = 'textured',
  onViewModeChange,
  showViewMode = true,
  light = 1,
  onLightChange,
  referenceUrl = null,
  showRef = false,
  onShowRefChange,
  enableRigOverlay = false,
  showRig = false,
  onShowRigChange,
  hasSkeleton = false,
  enableScaleMarks = false,
  showScaleMarks = false,
  onShowScaleMarksChange,
  enableSkyRig = false,
  showSkyRig = false,
  onShowSkyRigChange,
  enableSkyBox = false,
  sky = 'studio',
  onSkyChange,
  skyRotation = 0,
  onSkyRotationChange,
  onFocus,
  className = 'bb-meshy-preview__toolbar',
}) {
  return (
    <div className={className}>
      {showViewMode ? (
        <div className="bb-seg" role="group" aria-label="View mode">
          {PREVIEW_VIEW_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`bb-btn bb-btn--ghost${viewMode === m.id ? ' is-active' : ''}`}
              onClick={() => onViewModeChange?.(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      ) : null}
      <label className="bb-field bb-field--row bb-meshy-preview__light">
        <span className="bb-muted">Light</span>
        <input
          type="range"
          min={0.2}
          max={2}
          step={0.05}
          value={light}
          onChange={(e) => onLightChange?.(Number(e.target.value))}
          aria-label="Light"
        />
      </label>
      {referenceUrl && (
        <label className="bb-field bb-field--row">
          <input
            type="checkbox"
            checked={showRef}
            onChange={(e) => onShowRefChange?.(e.target.checked)}
          />
          <span className="bb-muted">Source reference</span>
        </label>
      )}
      {enableRigOverlay && (
        <label className="bb-field bb-field--row" {...helpProps('characters.showRig')}>
          <input
            type="checkbox"
            checked={showRig}
            disabled={!hasSkeleton}
            onChange={(e) => onShowRigChange?.(e.target.checked)}
          />
          <span className="bb-muted">{hasSkeleton ? 'Show Rig' : 'Show Rig (no skeleton)'}</span>
        </label>
      )}
      {enableScaleMarks && (
        <label className="bb-field bb-field--row" {...helpProps('characters.scaleMarks')}>
          <input
            type="checkbox"
            checked={showScaleMarks}
            onChange={(e) => onShowScaleMarksChange?.(e.target.checked)}
          />
          <span className="bb-muted">Scale marks</span>
        </label>
      )}
      {enableSkyRig && (
        <label className="bb-field bb-field--row" {...helpProps('characters.skyRig')}>
          <input
            type="checkbox"
            checked={showSkyRig}
            onChange={(e) => onShowSkyRigChange?.(e.target.checked)}
          />
          <span className="bb-muted">Sky</span>
        </label>
      )}
      {enableSkyBox && (
        <SkyBoxControls
          sky={sky}
          onSkyChange={(id) => onSkyChange?.(id)}
          skyRotation={skyRotation}
          onSkyRotationChange={(deg) => onSkyRotationChange?.(deg)}
        />
      )}
      {onFocus && (
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          onClick={() => onFocus()}
          title="Reset framing"
        >
          Focus
        </button>
      )}
    </div>
  );
}

export function MeshyPreviewScaleLegend({
  visible = true,
  className = 'bb-meshy-preview__scale-legend',
  marks = PREVIEW_SCALE_MARKS,
}) {
  if (!visible) return null;
  const list = Array.isArray(marks) && marks.length ? marks : PREVIEW_SCALE_MARKS;
  return (
    <ul className={className} aria-label="Scale mark legend">
      {list.map((m) => (
        <li key={m.id}>
          <span
            className="bb-meshy-preview__scale-swatch"
            style={{ background: `#${m.color.toString(16).padStart(6, '0')}` }}
          />
          {m.label}
        </li>
      ))}
    </ul>
  );
}

export function MeshyPreviewStats({
  stats = null,
  className = 'bb-meshy-preview__stats',
}) {
  if (!stats) return null;
  if (stats.error) {
    return <p className="bb-muted">{stats.error}</p>;
  }
  const dimLabel = previewSizeLabel(stats);
  const rigText = previewRigLabel(stats);
  return (
    <dl className={className}>
      {rigText && (
        <div>
          <dt>Rig</dt>
          <dd>{rigText}</dd>
        </div>
      )}
      <div><dt>Triangles</dt><dd>{stats.triangles?.toLocaleString?.() ?? stats.triangles}</dd></div>
      <div><dt>Vertices</dt><dd>{stats.vertices?.toLocaleString?.() ?? stats.vertices}</dd></div>
      <div><dt>Meshes</dt><dd>{stats.meshes}</dd></div>
      <div><dt>Materials</dt><dd>{stats.materials}</dd></div>
      <div><dt>Textures</dt><dd>{stats.textures}</dd></div>
      {dimLabel && <div><dt>Size</dt><dd>{dimLabel}</dd></div>}
      {stats.fileBytes != null && (
        <div><dt>File</dt><dd>{formatPreviewBytes(stats.fileBytes)}</dd></div>
      )}
      {stats.maps?.length > 0 && (
        <div className="bb-meshy-preview__maps">
          <dt>Maps</dt>
          <dd>{stats.maps.join(', ')}</dd>
        </div>
      )}
    </dl>
  );
}
