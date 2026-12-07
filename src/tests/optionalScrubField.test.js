// @vitest-environment jsdom
/**
 * OptionalScrubField: a scrub field for a setting that can be left unset (the ElevenLabs optional settings).
 * Unset means the form value is '' and nothing is sent; any change stores a number; the × puts it back.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { OptionalScrubField } from '../ui/OptionalScrubField.jsx';
import { isUnsetNumber, stepDecimals } from '../ui/optionalNumber.js';
import { cleanupMounted, click, mount, setValue } from './helpers/reactTestUtils.js';

afterEach(cleanupMounted);

const field = (props = {}) => h(OptionalScrubField, {
  'aria-label': 'Stability',
  min: 0,
  max: 1,
  step: 0.05,
  startAt: 0.5,
  value: '',
  onChange: () => {},
  ...props,
});

describe('isUnsetNumber', () => {
  it('treats blank, null and non-numbers as unset, and any number (even 0) as set', () => {
    expect(isUnsetNumber('')).toBe(true);
    expect(isUnsetNumber(null)).toBe(true);
    expect(isUnsetNumber(undefined)).toBe(true);
    expect(isUnsetNumber('abc')).toBe(true);
    expect(isUnsetNumber(0)).toBe(false);
    expect(isUnsetNumber('0')).toBe(false);
    expect(isUnsetNumber(0.3)).toBe(false);
  });
});

describe('stepDecimals', () => {
  it('counts the digits a step needs', () => {
    expect(stepDecimals(1)).toBe(0);
    expect(stepDecimals(0.5)).toBe(1);
    expect(stepDecimals(0.05)).toBe(2);
  });
});

describe('OptionalScrubField', () => {
  it('shows the start value dimmed with a "default" label and no clear button while unset', async () => {
    const onChange = vi.fn();
    const { container } = await mount(field({ onChange }));
    const input = container.querySelector('input');
    expect(input.value).toBe('0.5');
    expect(container.querySelector('.bb-optional-scrub--unset')).not.toBeNull();
    expect(container.querySelector('.bb-optional-scrub__state').textContent).toBe('default');
    expect(container.querySelector('.bb-optional-scrub__clear')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('uses the given label for the unset state (a seed is random, not "default")', async () => {
    const { container } = await mount(field({ unsetLabel: 'random' }));
    expect(container.querySelector('.bb-optional-scrub__state').textContent).toBe('random');
  });

  it('stores a number as soon as the value changes', async () => {
    const onChange = vi.fn();
    const { container } = await mount(field({ onChange }));
    await setValue(container.querySelector('input'), '0.35');
    expect(onChange).toHaveBeenLastCalledWith(0.35);
  });

  it('keeps the value inside min..max', async () => {
    const onChange = vi.fn();
    const { container } = await mount(field({ onChange }));
    await setValue(container.querySelector('input'), '5');
    expect(onChange).toHaveBeenLastCalledWith(1);
    await setValue(container.querySelector('input'), '-2');
    expect(onChange).toHaveBeenLastCalledWith(0);
  });

  it('rounds to the step so 0.05 steps leave no float noise', async () => {
    const onChange = vi.fn();
    const { container } = await mount(field({ onChange }));
    await setValue(container.querySelector('input'), '0.30000000000000004');
    expect(onChange).toHaveBeenLastCalledWith(0.3);
  });

  it('shows the stored value, with a × that clears it back to unset', async () => {
    const onChange = vi.fn();
    const { container } = await mount(field({ value: 0.8, onChange }));
    expect(container.querySelector('input').value).toBe('0.8');
    expect(container.querySelector('.bb-optional-scrub--unset')).toBeNull();
    expect(container.querySelector('.bb-optional-scrub__state')).toBeNull();
    await click(container.querySelector('.bb-optional-scrub__clear'));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('a stored 0 is a real value, not unset', async () => {
    const { container } = await mount(field({ value: 0 }));
    expect(container.querySelector('.bb-optional-scrub--unset')).toBeNull();
    expect(container.querySelector('.bb-optional-scrub__clear')).not.toBeNull();
  });

  it('a string value from an older form still reads as set', async () => {
    const { container } = await mount(field({ value: '0.25' }));
    expect(container.querySelector('input').value).toBe('0.25');
    expect(container.querySelector('.bb-optional-scrub__clear')).not.toBeNull();
  });

  it('disables the input and the × together', async () => {
    const { container } = await mount(field({ value: 0.8, disabled: true }));
    expect(container.querySelector('input').disabled).toBe(true);
    expect(container.querySelector('.bb-optional-scrub__clear').disabled).toBe(true);
  });
});
