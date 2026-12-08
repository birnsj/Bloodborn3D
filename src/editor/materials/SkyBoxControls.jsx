import { useSyncExternalStore } from 'react';
import { DEFAULT_PREVIEW_SKY } from './previewDisplayOptions.js';
import { getPreviewSkyList, subscribePreviewSkyLibrary } from '../../runtime/previewSky.js';

/**
 * Sky Box picker and rotation, shared by the Meshy, Material, Characters and
 * Animation previews. The list is the project's Skybox objects (Content
 * Browser); 'Studio' is the original no-sky look. Markup matches Level / Characters
 * top-bar fields (bb-toolbar-field + bb-select + bb-toolbar-slider).
 */
export function SkyBoxControls({ sky, onSkyChange, skyRotation = 0, onSkyRotationChange }) {
  const skies = useSyncExternalStore(subscribePreviewSkyLibrary, getPreviewSkyList);
  // Older saved choices use the flat-preset ids ('day'); the seeded objects are 'sky_day'.
  const known = (id) => id === DEFAULT_PREVIEW_SKY || skies.some((s) => s.id === id);
  const value = known(sky) ? sky : (known(`sky_${sky}`) ? `sky_${sky}` : sky);
  return (
    <div className="bb-skybox-controls" role="group" aria-label="Sky Box">
      <label className="bb-toolbar-field">
        <span>Sky Box</span>
        <select
          className="bb-select bb-select--sky"
          value={value}
          onChange={(e) => onSkyChange?.(e.target.value)}
        >
          <option value={DEFAULT_PREVIEW_SKY}>Studio</option>
          {!known(value) ? <option value={value}>{value}</option> : null}
          {skies.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label className="bb-toolbar-field bb-toolbar-field--slider">
        <span>Rotate</span>
        <input
          className="bb-toolbar-slider"
          type="range"
          min={0}
          max={360}
          step={5}
          value={skyRotation}
          aria-label="Sky Box rotation"
          onChange={(e) => onSkyRotationChange?.(Number(e.target.value))}
        />
        <span className="bb-skybox-controls__value">{Math.round(skyRotation)}°</span>
      </label>
    </div>
  );
}
