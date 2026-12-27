import { useRef, useState } from 'react';
import { mergeCharacterPlay } from '../../characters/characterSchema.js';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { PlayCameraFields } from '../play/PlayCameraFields.jsx';

/**
 * Holds a dragged value locally and saves it once, on release. Saving on every tick would mark
 * the Character busy, which disables the slider under the pointer.
 */
function useSaveOnRelease(onSave) {
  const [live, setLive] = useState(null);
  const liveRef = useRef(null);
  const hold = (next) => {
    liveRef.current = next;
    setLive(next);
  };
  const release = async () => {
    const next = liveRef.current;
    if (next === null) return;
    liveRef.current = null;
    await onSave(next);
    // A drag started while saving keeps its own value.
    if (liveRef.current === null) setLive(null);
  };
  return { live, liveRef, hold, release, drop: () => hold(null) };
}

/** A slider row that previews its own value and saves it once per drag. */
export function ReleaseSliderField({ value, onSave, ...field }) {
  const { live, hold, release, drop } = useSaveOnRelease(onSave);
  return (
    <DraftSliderField
      {...field}
      value={live ?? value}
      onChange={hold}
      onCommit={() => { void release(); }}
      onCancel={drop}
    />
  );
}

/**
 * The same for a hand-laid-out range input: `children(value, rangeProps)` draws the control.
 */
export function ReleaseRange({ value, onSave, children }) {
  const { live, hold, release, drop } = useSaveOnRelease(onSave);
  const finish = () => { void release(); };
  return children(live ?? value, {
    onChange: (e) => hold(Number(e.target.value)),
    onPointerUp: finish,
    onKeyUp: finish,
    onBlur: finish,
    onPointerCancel: drop,
  });
}

export function CharacterHeightSlider({ heightMeters, disabled, onSave }) {
  return (
    <ReleaseSliderField
      label="Height (m)"
      fieldKey="characters.height"
      labelClassName="bb-field-caption"
      min={0.1}
      max={4}
      step={0.01}
      disabled={disabled}
      value={heightMeters ?? 1.7}
      onSave={(v) => onSave?.(Number.isFinite(v) && v > 0 ? v : null)}
    />
  );
}

/** Play / Camera for a Character or Controller: sliders save on release, pickers and toggles at once. */
export function CharacterPlayFields({ play, disabled, onSave }) {
  const { live, liveRef, hold, release, drop } = useSaveOnRelease((next) => onSave?.(next));
  return (
    <PlayCameraFields
      play={live || play}
      disabled={disabled}
      sliders
      onChange={(partial) => onSave?.(partial)}
      onPreview={(partial, { replace = false } = {}) => {
        if (replace) drop();
        else hold(mergeCharacterPlay(liveRef.current || play, partial));
      }}
      onCommitGesture={() => { void release(); }}
    />
  );
}
