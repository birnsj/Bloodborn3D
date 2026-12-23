import { useSyncExternalStore } from 'react';
import { DEFAULT_PREVIEW_SKY, resolveSkyBoxSelectValue } from './previewDisplayOptions.js';
import { getPreviewSkyList, subscribePreviewSkyLibrary } from '../../runtime/previewSky.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

/**
 * Sky Box picker and rotation, shared by the Meshy, Material, Characters and
 * Animation previews. The list is the project's Skybox objects (Content
 * Browser); **None** is the original no-sky look (not “Studio HDR”). Markup
 * matches Level / Characters top-bar fields (bb-toolbar-field + bb-select +
 * bb-toolbar-slider).
 */
export function SkyBoxControls({ sky, onSkyChange, skyRotation = 0, onSkyRotationChange }) {
  const skies = useSyncExternalStore(subscribePreviewSkyLibrary, getPreviewSkyList);
  const value = resolveSkyBoxSelectValue(sky, skies);
  const known = value === DEFAULT_PREVIEW_SKY || skies.some((s) => s.id === value);
  return (
    <div className="bb-skybox-controls" role="group" aria-label="Sky Box">
      <label className="bb-toolbar-field">
        <span>Sky Box</span>
        <AssetSelect
          className="bb-select bb-select--sky"
          value={value}
          assets={skies.map((s) => ({ id: s.id, name: s.label, kind: 'skybox' }))}
          leading={[
            { value: DEFAULT_PREVIEW_SKY, label: 'None' },
            ...(!known ? [{ value, label: value }] : []),
          ]}
          ariaLabel="Sky Box"
          onChange={(id) => onSkyChange?.(id)}
        />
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
