// @vitest-environment jsdom
/** Unsaved-changes dialog: Enter never runs a choice other than the focused one, or discards by default. */
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h } from 'react';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

const { EditorDialogProvider, useEditorDialogs } = await import('../ui/dialogs/EditorDialogContext.jsx');

function Asker({ options, onAnswer }) {
  const dialogs = useEditorDialogs();
  const ask = async () => { onAnswer(await dialogs.unsavedClose('Unsaved', options)); };
  return h('b', { onClick: ask }, 'ask');
}

async function ask(options) {
  const answer = { value: undefined };
  const onAnswer = (value) => { answer.value = value; };
  const view = await mount(h(EditorDialogProvider, null, h(Asker, { options, onAnswer })));
  await click(view.container.querySelector('b'));
  return answer;
}

/** jsdom does not turn Enter into a click, so report whether the dialog left it to the button. */
async function pressEnter(target) {
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  await act(async () => { target.dispatchEvent(event); });
  return event.defaultPrevented;
}

afterEach(async () => {
  await cleanupMounted();
  document.body.innerHTML = '';
});

describe('unsaved changes dialog keys', () => {
  it.each(['Cancel', "Don't Save"])('Enter on a focused %s is left to that button', async (label) => {
    const answer = await ask();
    const button = buttonByText(document.body, label);
    button.focus();
    expect(await pressEnter(button)).toBe(false);
    expect(answer.value).toBeUndefined();
    await click(button);
    expect(answer.value).toBe(label === 'Cancel' ? 'cancel' : 'discard');
  });

  it('starts on Save and Enter elsewhere saves', async () => {
    const answer = await ask();
    expect(document.activeElement.textContent).toBe('Save');
    await pressEnter(document.body);
    expect(answer.value).toBe('save');
  });

  it('without a Save choice it starts on Cancel and Enter does not discard', async () => {
    const answer = await ask({ canSave: false, confirmLabel: "Don't Save" });
    expect(document.activeElement.textContent).toBe('Cancel');
    await pressEnter(document.body);
    expect(answer.value).toBe('cancel');
  });
});
