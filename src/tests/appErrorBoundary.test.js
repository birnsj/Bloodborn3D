// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { AppErrorBoundary } from '../ui/AppErrorBoundary.jsx';
import { buttonByText, cleanupMounted, mount } from './helpers/reactTestUtils.js';

function Boom() {
  throw new Error('panel exploded');
}

describe('AppErrorBoundary', () => {
  afterEach(async () => {
    await cleanupMounted();
    vi.restoreAllMocks();
  });

  it('renders children when nothing throws', async () => {
    const { container } = await mount(
      createElement(AppErrorBoundary, null, createElement('p', { id: 'ok' }, 'fine')),
    );
    expect(container.querySelector('#ok')?.textContent).toBe('fine');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows a recovery screen instead of a blank page when a child throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = await mount(
      createElement(AppErrorBoundary, null, createElement(Boom)),
    );
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Something went wrong');
    expect(alert?.textContent).toContain('panel exploded');
    expect(buttonByText(container, 'Reload')).toBeTruthy();
    expect(buttonByText(container, 'Reset panel layout')).toBeTruthy();
  });
});
