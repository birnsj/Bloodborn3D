import { PREVIEW_SKIES } from './previewDisplayOptions.js';

/**
 * Sky Box picker and rotation, shared by the Meshy and Material previews.
 * TEMPORARY rebuild: plain controls, same props as before.
 */
export function SkyBoxControls({ sky, onSkyChange, skyRotation = 0, onSkyRotationChange }) {
  return (
    <div className="bb-skybox-controls" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span>Sky Box</span>
        <select value={sky} onChange={(e) => onSkyChange?.(e.target.value)}>
          {PREVIEW_SKIES.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span>Rotate</span>
        <input
          type="range"
          min={0}
          max={360}
          step={5}
          value={skyRotation}
          onChange={(e) => onSkyRotationChange?.(Number(e.target.value))}
        />
        <span>{Math.round(skyRotation)}°</span>
      </label>
    </div>
  );
}
