// @vitest-environment jsdom
/**
 * Draft-local undo: one recorded edit undoes and redoes, and a slider gesture
 * is a single step.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h, useState } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { useDraftUndo } from '../editor/useDraftUndo.js';

afterEach(async () => {
  await cleanupMounted();
});

function Harness() {
  const history = useDraftUndo();
  const [value, setValue] = useState({ n: 0 });
  return h('div', null, [
    h('button', {
      key: 'edit',
      type: 'button',
      onClick: () => {
        history.push(value);
        setValue({ n: value.n + 1 });
      },
    }, 'Edit'),
    h('button', {
      key: 'begin',
      type: 'button',
      onClick: () => history.beginGesture(value),
    }, 'Begin'),
    h('button', {
      key: 'live',
      type: 'button',
      onClick: () => setValue({ n: value.n + 1 }),
    }, 'Live'),
    h('button', {
      key: 'commit',
      type: 'button',
      onClick: () => history.commitGesture(value),
    }, 'Commit'),
    h('button', {
      key: 'undo',
      type: 'button',
      disabled: !history.canUndo,
      onClick: () => {
        const prev = history.undo(value);
        if (prev) setValue(prev);
      },
    }, 'Undo'),
    h('button', {
      key: 'redo',
      type: 'button',
      disabled: !history.canRedo,
      onClick: () => {
        const next = history.redo(value);
        if (next) setValue(next);
      },
    }, 'Redo'),
    h('output', { key: 'value' }, String(value.n)),
  ]);
}

describe('draft undo', () => {
  it('undoes and redoes a recorded edit', async () => {
    const { container } = await mount(h(Harness));
    const button = (label) => [...container.querySelectorAll('button')].find((el) => el.textContent === label);
    await click(button('Edit'));
    expect(container.querySelector('output').textContent).toBe('1');
    await click(button('Undo'));
    expect(container.querySelector('output').textContent).toBe('0');
    await click(button('Redo'));
    expect(container.querySelector('output').textContent).toBe('1');
  });

  it('records a slider gesture as one step', async () => {
    const { container } = await mount(h(Harness));
    const button = (label) => [...container.querySelectorAll('button')].find((el) => el.textContent === label);
    await click(button('Begin'));
    await click(button('Live'));
    await click(button('Live'));
    await click(button('Commit'));
    expect(container.querySelector('output').textContent).toBe('2');
    await click(button('Undo'));
    expect(container.querySelector('output').textContent).toBe('0');
  });
});
