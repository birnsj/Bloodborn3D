/**
 * Compact Light slider drawn over a 3D results preview.
 * Parent must be `position: relative`.
 */
export function PreviewLightOverlay({
  light = 1,
  onLightChange,
  showRef = false,
  onShowRefChange = null,
  referenceUrl = null,
}) {
  return (
    <div
      className="bb-material-preview-toolbar bb-material-preview-toolbar--start bb-preview-light-overlay"
      role="toolbar"
      aria-label="Preview light"
    >
      <label className="bb-toolbar-field">
        <span>Light</span>
        <input
          className="bb-toolbar-slider"
          type="range"
          min={0.2}
          max={2}
          step={0.05}
          value={light}
          onChange={(e) => onLightChange?.(Number(e.target.value))}
          aria-label="Light"
        />
      </label>
      {referenceUrl && onShowRefChange ? (
        <label className="bb-toolbar-field">
          <input
            type="checkbox"
            checked={Boolean(showRef)}
            onChange={(e) => onShowRefChange(e.target.checked)}
          />
          <span>Ref</span>
        </label>
      ) : null}
    </div>
  );
}
