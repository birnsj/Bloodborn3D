import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { IconCopy, IconLock, IconUndo } from '../../ui/icons.jsx';
import {
  forgetWorldSettingValue,
  isWorldSettingLocked,
  previousWorldSettingValue,
  rememberWorldSettingValue,
  setWorldSettingLocked,
  useFieldMemoryOwner,
  useWorldSettingFieldMemory,
  worldSettingFieldKey,
} from './worldSettingFieldMemory.js';

function clampSliderValue(value, min, max) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  let next = safe;
  if (min != null && Number.isFinite(Number(min))) next = Math.max(Number(min), next);
  if (max != null && Number.isFinite(Number(max))) next = Math.min(Number(max), next);
  return next;
}

/**
 * Slider, exact value, Undo, Copy, and Lock for one bounded World Settings number.
 * Undo restores this field's value from before its last finished edit.
 * Copy writes the current value to the clipboard.
 * Lock is session-only and is not saved with the level.
 */
export function SettingSliderNumber({
  fieldKey,
  label,
  value,
  disabled,
  step,
  min,
  max,
  sliderMax,
  numberMin,
  numberMax,
  limitMin,
  limitMax,
  onBegin,
  onLive,
  onCommit,
  onCancel,
  onUndo,
}) {
  const { levelName } = useEditor();
  useWorldSettingFieldMemory();
  const owner = useFieldMemoryOwner();
  // Set by the first real change; focusing, tabbing or clicking through opens no gesture.
  const gestureRef = useRef(null);
  const copiedTimer = useRef(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);
  const memoryKey = worldSettingFieldKey(levelName, fieldKey || label, owner);
  const locked = isWorldSettingLocked(memoryKey);
  const previous = previousWorldSettingValue(memoryKey);
  const canUndo = previous !== undefined && previous !== value;
  const editDisabled = disabled || locked;
  const rangeMax = sliderMax ?? max;
  const boxMin = numberMin === undefined ? min : numberMin;
  const boxMax = numberMax === undefined ? max : numberMax;

  // A paired min / max stops at its partner instead of pushing it.
  const limit = (n) => (
    limitMin == null && limitMax == null ? n : clampSliderValue(n, limitMin, limitMax)
  );
  const liveEdit = (raw) => {
    const next = limit(raw);
    if (!gestureRef.current) {
      if (next === value) return;
      gestureRef.current = { key: memoryKey, start: value, last: value };
      onBegin?.();
    }
    gestureRef.current.last = next;
    onLive?.(next);
  };
  const finishEdit = () => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    onCommit?.();
    if (gesture.last !== gesture.start) rememberWorldSettingValue(gesture.key, gesture.start);
  };
  const cancelEdit = () => {
    if (!gestureRef.current) return;
    // A field that cannot restore keeps the value, so its gesture still has to close.
    if (!onCancel) {
      finishEdit();
      return;
    }
    gestureRef.current = null;
    onCancel();
  };
  const undoField = () => {
    if (!canUndo || editDisabled) return;
    onUndo?.(limit(previous));
    forgetWorldSettingValue(memoryKey);
  };
  const copyField = async () => {
    const text = Number.isFinite(Number(value)) ? String(value) : '';
    if (!text) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      ok = document.execCommand('copy');
      area.remove();
    }
    setCopied(ok);
    if (!ok) return;
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <span className="bb-world-slider">
      <input
        type="range"
        className="bb-world-slider__range"
        min={min}
        max={rangeMax}
        step={step}
        disabled={editDisabled}
        value={clampSliderValue(value, min, rangeMax)}
        aria-label={label}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onChange={(e) => liveEdit(Number(e.target.value))}
        onPointerUp={finishEdit}
        onPointerCancel={cancelEdit}
        onKeyUp={finishEdit}
        onBlur={finishEdit}
      />
      <ScrubNumberInput
        className="bb-input bb-world-slider__input"
        step={step}
        min={boxMin}
        max={boxMax}
        disabled={editDisabled}
        value={value}
        onChange={liveEdit}
        onCommit={finishEdit}
        onCancel={cancelEdit}
      />
      <button
        type="button"
        className="bb-world-slider__btn"
        aria-label={`Undo ${label}`}
        title="Undo this setting"
        disabled={!canUndo || editDisabled}
        onClick={undoField}
      >
        <IconUndo />
      </button>
      <button
        type="button"
        className="bb-world-slider__btn"
        aria-label={`Copy ${label}`}
        title={copied ? 'Copied' : 'Copy this value'}
        onClick={() => { void copyField(); }}
      >
        <IconCopy />
      </button>
      <button
        type="button"
        className="bb-world-slider__btn"
        aria-label={locked ? `Unlock ${label}` : `Lock ${label}`}
        title={locked ? 'Unlock this setting' : 'Lock this setting'}
        aria-pressed={locked}
        disabled={disabled}
        onClick={() => setWorldSettingLocked(memoryKey, !locked)}
      >
        <IconLock />
      </button>
    </span>
  );
}
