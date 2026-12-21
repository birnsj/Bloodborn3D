import { useSyncExternalStore } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import {
  getMeasuringRigState,
  setClassicOrbitVisible,
  setShowCameraViewVisible,
  setShowGridVisible,
  setShowRigVisible,
  setShowWeightsVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/** Viewport-style action chip (on = pressed). */
export function DisplayActionChip({
  label,
  on = false,
  titleOn,
  titleOff,
  helpId = null,
  ariaLabel = null,
  onToggle,
}) {
  const pressed = Boolean(on);
  return (
    <button
      type="button"
      className={`bb-viewport-pane-chip bb-viewport-pane-chip--action${pressed ? ' is-active' : ''}`}
      title={pressed ? (titleOn || label) : (titleOff || label)}
      aria-pressed={pressed}
      aria-label={ariaLabel || label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.(!pressed);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...(helpId ? helpProps(helpId) : {})}
    >
      {label}
    </button>
  );
}

/**
 * Session overlay chips for 3D previews.
 * `set` is `characters`, `animation`, or `meshy`.
 */
export function PreviewOverlayChips({ set = null, includeGrid = false }) {
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const skyPrefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs, getPreviewSkyPrefs);
  if (!set) return null;
  const characters = set === 'characters';
  const animation = set === 'animation';
  const meshy = set === 'meshy';
  return (
    <>
      <DisplayActionChip
        label="Rig"
        on={Boolean(rig.showRig)}
        titleOn="Hide the skeleton overlay"
        titleOff="Show the skeleton overlay"
        helpId="characters.showRig"
        ariaLabel="Show Rig"
        onToggle={setShowRigVisible}
      />
      {(characters || animation) && (
        <DisplayActionChip
          label="Weights"
          on={Boolean(rig.showWeights)}
          titleOn="Hide skin-weight colors"
          titleOff="Show skin-weight colors"
          helpId="characters.showWeights"
          ariaLabel="Show Weights"
          onToggle={setShowWeightsVisible}
        />
      )}
      {(animation || includeGrid) && (
        <DisplayActionChip
          label="Grid"
          on={rig.showGrid !== false}
          titleOn="Hide the floor grid"
          titleOff="Show the floor grid"
          helpId="characters.showGrid"
          ariaLabel="Show Grid"
          onToggle={setShowGridVisible}
        />
      )}
      <DisplayActionChip
        label="Orbit"
        on={Boolean(rig.classicOrbit)}
        titleOn="Use Level-like camera (RMB look)"
        titleOff="Use classic left-drag orbit"
        helpId="characters.classicOrbit"
        ariaLabel="Orbit"
        onToggle={setClassicOrbitVisible}
      />
      {(characters || animation || meshy) && (
        <DisplayActionChip
          label="Sky"
          on={Boolean(skyPrefs.skyOn)}
          titleOn="Hide the Sky Box"
          titleOff="Show the last Sky Box"
          helpId="characters.skyRig"
          ariaLabel="Sky"
          onToggle={(skyOn) => setPreviewSkyPrefs({ skyOn })}
        />
      )}
      {characters && (
        <DisplayActionChip
          label="Camera"
          on={Boolean(rig.showCameraView)}
          titleOn="Close the hierarchy camera view"
          titleOff="Open the hierarchy camera view"
          helpId="characters.cameraView"
          ariaLabel="Camera view"
          onToggle={setShowCameraViewVisible}
        />
      )}
    </>
  );
}
