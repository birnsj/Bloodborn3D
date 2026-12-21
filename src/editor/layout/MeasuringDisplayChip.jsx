import { useMemo, useSyncExternalStore } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MeshyPreviewScaleLegend } from '../meshy/meshyPreviewChrome.jsx';
import { buildPreviewScaleMarks } from '../meshy/previewScaleMarks.js';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  getMeasuringRigState,
  setMeasuringRigVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/** Viewport-style toggle for the shared Metrics height ruler. */
export function MeasuringDisplayChip({ className = '' } = {}) {
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const on = Boolean(rig.show);
  return (
    <button
      type="button"
      className={`bb-viewport-pane-chip bb-viewport-pane-chip--action${on ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
      title={on ? 'Hide the Metrics height ruler' : 'Show the Metrics height ruler'}
      aria-pressed={on}
      aria-label="Measuring"
      onClick={(e) => {
        e.stopPropagation();
        setMeasuringRigVisible(!on);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...helpProps('measuringRig.toggle')}
    >
      Measuring
    </button>
  );
}

/** Height-mark legend drawn on the display while Measuring is on. */
export function MeasuringDisplayLegend({ className = 'bb-measuring-display-legend' } = {}) {
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const { settings } = useEditorSettings();
  const marks = useMemo(
    () => buildPreviewScaleMarks(characterHeightOverridesFromSettings(settings)),
    [settings],
  );
  return (
    <MeshyPreviewScaleLegend
      visible={Boolean(rig.show)}
      marks={marks}
      className={className}
    />
  );
}

/**
 * Overlay chip + legend for 3D displays that do not use ViewportLayout pane chrome.
 * Parent must be `position: relative`. Extra chips go in `children`.
 */
export function MeasuringStageChrome({ children = null }) {
  return (
    <div className="bb-measuring-stage-chrome">
      <div className="bb-measuring-stage-chrome__chips">
        {children}
        <MeasuringDisplayChip />
      </div>
      <MeasuringDisplayLegend />
    </div>
  );
}
