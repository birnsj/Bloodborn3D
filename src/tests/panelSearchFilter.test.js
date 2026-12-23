// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, mount, setValue } from './helpers/reactTestUtils.js';
import { applyPanelSearchFilter } from '../ui/panelSearchFilter.js';
import { InspectorSearchBody } from '../ui/InspectorSearchBody.jsx';
import { Collapsible } from '../ui/Collapsible.jsx';

afterEach(async () => {
  await cleanupMounted();
});

describe('panel search filter', () => {
  it('hides collapsible sections whose text does not match', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div class="bb-collapse">Character Mesh</div>
      <div class="bb-collapse">Ragdoll bounce</div>
    `;
    applyPanelSearchFilter(root, 'ragdoll');
    const sections = [...root.querySelectorAll('.bb-collapse')];
    expect(sections[0].hidden).toBe(true);
    expect(sections[1].hidden).toBe(false);
    applyPanelSearchFilter(root, '');
    expect(sections.every((section) => !section.hidden)).toBe(true);
  });

  it('opens matching inspector sections and hides the rest', async () => {
    const { container } = await mount(
      h(InspectorSearchBody, { helpId: 'details.search', placeholder: 'Search Details' },
        h(Collapsible, { title: 'Transform', defaultOpen: false }, 'Location'),
        h(Collapsible, { title: 'Ragdoll', defaultOpen: false }, 'Bounce')),
    );
    const input = container.querySelector('.bb-input--search');
    await setValue(input, 'bounce');
    const sections = [...container.querySelectorAll('.bb-collapse')];
    expect(sections.find((s) => s.textContent.includes('Transform'))?.hidden).toBe(true);
    expect(sections.find((s) => s.textContent.includes('Ragdoll'))?.hidden).toBe(false);
    expect(container.textContent).toContain('Bounce');
  });

  it('keeps the sub-sections of a section found by its title', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div class="bb-collapse">
        <button class="bb-collapse__head">Primitive Mesh</button>
        <div class="bb-collapse">
          <button class="bb-collapse__head">Segments</button>
        </div>
      </div>
    `;
    applyPanelSearchFilter(root, 'primitive');
    expect([...root.querySelectorAll('.bb-collapse')].map((s) => s.hidden)).toEqual([false, false]);
  });
});
