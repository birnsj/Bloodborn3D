import { useSyncExternalStore } from 'react';
import { DEFAULT_PREVIEW_SKY, resolveSkyBoxSelectValue } from './previewDisplayOptions.js';
import { getPreviewSkyList, resolvePreviewSkyThumb, subscribePreviewSkyLibrary } from '../../runtime/previewSky.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

/** Image preview when the sky has an environment map; otherwise the flat sky colour. */
function skyPickerAsset(sky) {
  const thumb = resolvePreviewSkyThumb(sky.id);
  const color = thumb?.color || '#6b6f76';
  return {
    id: sky.id,
    name: sky.label,
    kind: 'skybox',
    type: 'skybox',
    preview: thumb?.url
      ? { kind: 'image', url: thumb.url }
      : { kind: 'swatch', color, secondary: color },
  };
}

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
        <span>Sky</span>
        <AssetSelect
          className="bb-select bb-select--sky"
          value={value}
          assets={skies.map(skyPickerAsset)}
          leading={[
            { value: DEFAULT_PREVIEW_SKY, label: 'None' },
            ...(!known ? [{ value, label: value }] : []),
          ]}
          ariaLabel="Sky Box"
          onChange={(id) => onSkyChange?.(id)}
        />
      </label>
      <label className="bb-toolbar-field bb-toolbar-field--slider">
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
