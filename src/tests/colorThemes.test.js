/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  COLOR_THEMES,
  COLOR_THEME_SET,
  DEFAULT_COLOR_THEME,
  DEFAULT_CUSTOM_THEME,
  applyColorTheme,
  deriveCustomThemeTokens,
  normalizeColorTheme,
  normalizeCustomTheme,
} from '../ui/colorThemes.js';
import { clampLayout, DEFAULT_LAYOUT } from '../editor/layout/layoutPrefs.js';

afterEach(() => {
  document.documentElement.removeAttribute('data-bb-theme');
  document.documentElement.removeAttribute('data-bb-scheme');
  document.documentElement.style.colorScheme = '';
  applyColorTheme(DEFAULT_COLOR_THEME);
});

describe('color themes', () => {
  it('lists Dark, Graphite, Midnight, High Contrast, and Custom', () => {
    expect(COLOR_THEMES.map((theme) => theme.id)).toEqual([
      'dark',
      'graphite',
      'midnight',
      'contrast',
      'custom',
    ]);
    expect(DEFAULT_COLOR_THEME).toBe('dark');
  });

  it('keeps known theme ids and falls back to Dark', () => {
    expect(normalizeColorTheme('graphite')).toBe('graphite');
    expect(normalizeColorTheme('custom')).toBe('custom');
    expect(normalizeColorTheme('light')).toBe('dark');
    expect(normalizeColorTheme('forge')).toBe('dark');
    expect(normalizeColorTheme('bloodbound')).toBe('dark');
    expect(normalizeColorTheme('nope')).toBe(DEFAULT_COLOR_THEME);
    expect(normalizeColorTheme(null)).toBe(DEFAULT_COLOR_THEME);
  });

  it('opens a saved Light session as Dark', () => {
    expect(clampLayout({
      ...DEFAULT_LAYOUT,
      colorTheme: 'light',
      colorThemeSet: COLOR_THEME_SET,
    }).colorTheme).toBe('dark');
  });

  it('migrates the old Midnight-only session look to Dark', () => {
    expect(clampLayout({ colorTheme: 'midnight' }).colorTheme).toBe('dark');
    expect(clampLayout({ colorTheme: 'contrast' }).colorTheme).toBe('contrast');
    expect(clampLayout({ colorTheme: '???' }).colorTheme).toBe('dark');
    expect(clampLayout({
      ...DEFAULT_LAYOUT,
      colorTheme: 'midnight',
      colorThemeSet: COLOR_THEME_SET,
    }).colorTheme).toBe('midnight');
  });

  it('normalizes Custom colors and derives a light scheme from a light app background', () => {
    expect(normalizeCustomTheme({ bgApp: 'nope', text: '#112233' })).toEqual({
      ...DEFAULT_CUSTOM_THEME,
      text: '#112233',
    });
    const derived = deriveCustomThemeTokens({
      ...DEFAULT_CUSTOM_THEME,
      bgApp: '#f4f5f7',
      bgPanel: '#ffffff',
      text: '#1c2128',
    });
    expect(derived.scheme).toBe('light');
    expect(derived.vars['--bb-bg-app']).toBe('#f4f5f7');
    expect(derived.vars['--bb-text']).toBe('#1c2128');
  });

  it('applies Custom tokens on the document element', () => {
    applyColorTheme('custom', { ...DEFAULT_CUSTOM_THEME, accent: '#cc8844' });
    expect(document.documentElement.getAttribute('data-bb-theme')).toBe('custom');
    expect(document.documentElement.style.getPropertyValue('--bb-brand')).toBe('#cc8844');
    applyColorTheme('graphite');
    expect(document.documentElement.getAttribute('data-bb-theme')).toBe('graphite');
    expect(document.documentElement.style.getPropertyValue('--bb-brand')).toBe('');
  });
});
