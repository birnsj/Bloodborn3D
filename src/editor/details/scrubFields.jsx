import { useRef } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { ScrubAxisLabel, ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useWorldNumericGesture } from './useWorldNumericGesture.js';
import { lightAuthorableSnapshot } from '../../components/LightComponent.js';
import { SettingSliderNumber } from './worldSettingSlider.jsx';

/** Slider for quick picks, plus the scrub box for an exact value. One undo entry per drag. */
export function WorldSliderNumber({
  kind = 'scene',
  patch,
  label = 'Edit world setting',
  fieldKey = label,
  value,
  disabled,
  step,
  min,
  max,
  sliderMax,
  numberMax,
}) {
  const {
    updateWorldScene,
    updateWorldAmbient,
    updateWorldRenderer,
  } = useEditor();
  const gesture = useWorldNumericGesture(kind);
  const write = (next, options) => {
    const partial = typeof patch === 'function' ? patch(next) : { [patch]: next };
    if (kind === 'renderer') updateWorldRenderer?.(partial, options);
    else if (kind === 'ambient') updateWorldAmbient?.(partial, options);
    else updateWorldScene?.(partial, options);
  };
  return (
    <SettingSliderNumber
      fieldKey={fieldKey}
      label={label}
      value={value}
      disabled={disabled}
      step={step}
      min={min}
      max={max}
      sliderMax={sliderMax}
      numberMax={numberMax}
      onBegin={gesture.begin}
      onLive={(next) => gesture.live(typeof patch === 'function' ? patch(next) : { [patch]: next })}
      onCommit={() => gesture.commit(label)}
      onCancel={gesture.cancel}
      onUndo={(previous) => write(previous, { label: `Undo ${label}` })}
    />
  );
}

export function WorldScrubNumber({
  kind = 'scene',
  patch,
  label = 'Edit world setting',
  value,
  disabled,
  step,
  min,
  max,
  className = 'bb-input',
}) {
  const gesture = useWorldNumericGesture(kind);
  return (
    <ScrubNumberInput
      className={className}
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      value={value}
      onGestureStart={gesture.begin}
      onChange={(v) => gesture.live(typeof patch === 'function' ? patch(v) : { [patch]: v })}
      onCommit={() => gesture.commit(label)}
      onCancel={gesture.cancel}
    />
  );
}

/** Slider row for a selected light. One undo entry per drag. */
export function LightSliderNumber({
  light,
  field,
  map,
  label = 'Edit light',
  fieldKey,
  value,
  disabled,
  step,
  min,
  max,
  sliderMax,
  numberMax,
}) {
  const { updateSelectedLight, commitLightGesture } = useEditor();
  const beforeRef = useRef(null);
  const write = (next, options) => {
    const partial = typeof map === 'function' ? map(next) : { [field]: next };
    updateSelectedLight(partial, options);
  };
  return (
    <SettingSliderNumber
      fieldKey={fieldKey || `light.${field || label}`}
      label={label}
      value={Number.isFinite(value) ? value : 0}
      disabled={disabled}
      step={step}
      min={min}
      max={max}
      sliderMax={sliderMax}
      numberMin={min}
      numberMax={numberMax}
      onBegin={() => {
        if (!light || beforeRef.current) return;
        beforeRef.current = lightAuthorableSnapshot(light);
      }}
      onLive={(next) => write(next, { undoable: false })}
      onCommit={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before) commitLightGesture?.(before, label);
      }}
      onCancel={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (!before) return;
        updateSelectedLight(before, { undoable: false });
      }}
      onUndo={(previous) => write(previous, { label: `Undo ${label}` })}
    />
  );
}

export function LightScrubNumber({
  light,
  field,
  map,
  label = 'Edit light',
  value,
  disabled,
  step,
  min,
  max,
}) {
  const { updateSelectedLight, commitLightGesture } = useEditor();
  const beforeRef = useRef(null);

  return (
    <ScrubNumberInput
      className="bb-input"
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      value={Number.isFinite(value) ? value : 0}
      onGestureStart={() => {
        if (!light || beforeRef.current) return;
        beforeRef.current = lightAuthorableSnapshot(light);
      }}
      onChange={(v) => {
        const partial = typeof map === 'function' ? map(v) : { [field]: v };
        updateSelectedLight(partial, { undoable: false });
      }}
      onCommit={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before) commitLightGesture?.(before, label);
      }}
      onCancel={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (!before) return;
        updateSelectedLight(before, { undoable: false });
      }}
    />
  );
}

export function AxisInputs({ values, onChange, disabled, step, helpId }) {
  return (
    <div className="bb-axis-row" {...(helpId ? helpProps(helpId) : {})}>
      {['x', 'y', 'z'].map((axis) => (
        <FragmentAxis
          key={axis}
          axis={axis}
          value={values[axis]}
          disabled={disabled}
          step={step}
          onChange={(v) => onChange({ [axis]: v })}
        />
      ))}
    </div>
  );
}

export function FragmentAxis({ axis, value, onChange, disabled, step }) {
  return (
    <>
      <ScrubAxisLabel
        axis={axis}
        value={value}
        disabled={disabled}
        step={step}
        onChange={onChange}
      />
      <ScrubNumberInput
        value={value}
        disabled={disabled}
        step={step}
        onChange={onChange}
      />
    </>
  );
}
