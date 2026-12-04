import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Guards the dev hot-reload fix: the tutorial context lives in its own module so the
// provider file exports only the component. See tutorialContext.js.
const here = dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(join(here, '..', rel), 'utf8');

describe('tutorial context module', () => {
  it('TutorialProvider.jsx exports only the provider component', () => {
    const provider = read('tutorials/TutorialProvider.jsx');
    expect(provider).toMatch(/export function TutorialProvider\b/);
    expect(provider).not.toMatch(/export function useTutorials\b/);
    expect(provider).not.toMatch(/createContext\(/);
  });

  it('the hook and context live in tutorialContext.js and throw outside the provider', () => {
    const ctx = read('tutorials/tutorialContext.js');
    expect(ctx).toMatch(/export const TutorialContext = createContext\(null\)/);
    expect(ctx).toMatch(/export function useTutorials\b/);
    expect(ctx).toContain('useTutorials must be used within TutorialProvider');
  });

  it('every consumer imports useTutorials from tutorialContext.js, not the provider file', () => {
    const consumers = [
      'editor/layout/AppMenuBar.jsx',
      'tutorials/TutorialsPanel.jsx',
      'tutorials/AcademyTourBanner.jsx',
      'tutorials/AcademyTourCursor.jsx',
      'tutorials/TutorialCoachMark.jsx',
    ];
    for (const rel of consumers) {
      const src = read(rel);
      expect(src, rel).toMatch(/import \{ useTutorials \} from '[./]+tutorials\/tutorialContext\.js'|from '\.\/tutorialContext\.js'/);
      expect(src, rel).not.toMatch(/useTutorials \} from '[^']*TutorialProvider\.jsx'/);
    }
  });
});
