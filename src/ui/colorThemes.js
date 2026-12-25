/** Editor color themes (View → Theme). Applied via data-bb-theme on <html>. */

export const COLOR_THEMES = [
  { id: 'dark', label: 'Dark' },
  { id: 'graphite', label: 'Graphite' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'contrast', label: 'High Contrast' },
  { id: 'custom', label: 'Custom' },
];

export const DEFAULT_COLOR_THEME = 'dark';
/** Bump when theme ids change meaning, so old Midnight sessions stay on the current look. */
export const COLOR_THEME_SET = 2;

export const CUSTOM_THEME_FIELDS = [
  { id: 'bgApp', label: 'App background' },
  { id: 'bgPanel', label: 'Panels' },
  { id: 'text', label: 'Text' },
  { id: 'accent', label: 'Accent' },
  { id: 'select', label: 'Selection' },
  { id: 'border', label: 'Borders' },
];

/** Custom starts from the Dark chrome colors. */
export const DEFAULT_CUSTOM_THEME = Object.freeze({
  bgApp: '#0b0e14',
  bgPanel: '#121822',
  text: '#d4dce8',
  accent: '#4d7ea8',
  select: '#4a8fd4',
  border: '#2a3444',
});

const CUSTOM_CSS_VARS = [
  '--bb-bg-app',
  '--bb-bg-menubar',
  '--bb-bg-toolbar',
  '--bb-bg-panel',
  '--bb-bg-panel-header',
  '--bb-bg-rail-title',
  '--bb-bg-panel-elevated',
  '--bb-bg-input',
  '--bb-bg-hover',
  '--bb-bg-viewport',
  '--bb-bg-statusbar',
  '--bb-bg-tabstrip',
  '--bb-tab-active',
  '--bb-tab-inactive',
  '--bb-tab-border',
  '--bb-tab-border-muted',
  '--bb-tab-border-hover',
  '--bb-tab-border-active',
  '--bb-border',
  '--bb-border-subtle',
  '--bb-border-strong',
  '--bb-text',
  '--bb-text-muted',
  '--bb-text-dim',
  '--bb-text-bright',
  '--bb-brand',
  '--bb-brand-bright',
  '--bb-brand-soft',
  '--bb-select',
  '--bb-select-soft',
  '--bb-select-text',
  '--bb-menu-hover',
  '--bb-overlay-hover',
  '--bb-overlay-soft',
  '--bb-overlay-line',
];

export function normalizeColorTheme(id) {
  if (COLOR_THEMES.some((theme) => theme.id === id)) return id;
  return DEFAULT_COLOR_THEME;
}

export function normalizeHexColor(value, fallback) {
  const raw = String(value || '').trim();
  const match = /^#?([0-9a-f]{6})$/i.exec(raw);
  if (!match) return fallback;
  return `#${match[1].toLowerCase()}`;
}

export function normalizeCustomTheme(partial = {}) {
  const raw = partial && typeof partial === 'object' ? partial : {};
  const next = {};
  for (const field of CUSTOM_THEME_FIELDS) {
    next[field.id] = normalizeHexColor(raw[field.id], DEFAULT_CUSTOM_THEME[field.id]);
  }
  return next;
}

function parseHex(hex) {
  const normalized = normalizeHexColor(hex, '#000000');
  const n = Number.parseInt(normalized.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex({ r, g, b }) {
  return `#${[r, g, b].map((channel) => (
    Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0')
  )).join('')}`;
}

function mix(a, b, t) {
  const left = typeof a === 'string' ? parseHex(a) : a;
  const right = typeof b === 'string' ? parseHex(b) : b;
  return toHex({
    r: left.r + (right.r - left.r) * t,
    g: left.g + (right.g - left.g) * t,
    b: left.b + (right.b - left.b) * t,
  });
}

function luminance(hex) {
  const { r, g, b } = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function rgba(hex, alpha) {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Fill the remaining chrome tokens from the six Custom colors. */
export function deriveCustomThemeTokens(partial = {}) {
  const custom = normalizeCustomTheme(partial);
  const light = luminance(custom.bgApp) > 0.55;
  const ink = light ? '#000000' : '#ffffff';
  const shade = light ? '#ffffff' : '#000000';
  const scheme = light ? 'light' : 'dark';
  return {
    scheme,
    vars: {
      '--bb-bg-app': custom.bgApp,
      '--bb-bg-menubar': mix(custom.bgApp, custom.bgPanel, 0.45),
      '--bb-bg-toolbar': mix(custom.bgPanel, ink, 0.06),
      '--bb-bg-panel': custom.bgPanel,
      '--bb-bg-panel-header': mix(custom.bgPanel, ink, 0.08),
      '--bb-bg-rail-title': mix(custom.bgPanel, shade, 0.22),
      '--bb-bg-panel-elevated': mix(custom.bgPanel, ink, 0.12),
      '--bb-bg-input': mix(custom.bgApp, shade, 0.18),
      '--bb-bg-hover': mix(custom.bgPanel, ink, 0.16),
      '--bb-bg-viewport': mix(custom.bgApp, shade, 0.22),
      '--bb-bg-statusbar': mix(custom.bgApp, custom.bgPanel, 0.35),
      '--bb-bg-tabstrip': mix(custom.bgApp, shade, 0.12),
      '--bb-tab-active': mix(custom.bgPanel, ink, 0.14),
      '--bb-tab-inactive': mix(custom.bgPanel, shade, 0.08),
      '--bb-tab-border': mix(custom.border, ink, 0.28),
      '--bb-tab-border-muted': custom.border,
      '--bb-tab-border-hover': mix(custom.border, ink, 0.4),
      '--bb-tab-border-active': mix(custom.border, ink, 0.55),
      '--bb-border': custom.border,
      '--bb-border-subtle': mix(custom.border, custom.bgPanel, 0.45),
      '--bb-border-strong': mix(custom.border, ink, 0.28),
      '--bb-text': custom.text,
      '--bb-text-muted': mix(custom.text, custom.bgPanel, 0.38),
      '--bb-text-dim': mix(custom.text, custom.bgPanel, 0.58),
      '--bb-text-bright': mix(custom.text, ink, 0.35),
      '--bb-brand': custom.accent,
      '--bb-brand-bright': mix(custom.accent, ink, 0.22),
      '--bb-brand-soft': rgba(custom.accent, 0.28),
      '--bb-select': custom.select,
      '--bb-select-soft': rgba(custom.select, 0.22),
      '--bb-select-text': mix(custom.select, ink, 0.55),
      '--bb-menu-hover': mix(custom.bgPanel, ink, 0.18),
      '--bb-overlay-hover': rgba(ink, 0.08),
      '--bb-overlay-soft': rgba(ink, 0.04),
      '--bb-overlay-line': rgba(ink, 0.1),
    },
  };
}

function clearCustomVars(root) {
  for (const name of CUSTOM_CSS_VARS) root.style.removeProperty(name);
}

/** Apply theme to documentElement so portaled dialogs inherit tokens. */
export function applyColorTheme(id, customTheme) {
  if (typeof document === 'undefined') return;
  const theme = normalizeColorTheme(id);
  const root = document.documentElement;
  root.setAttribute('data-bb-theme', theme);
  clearCustomVars(root);
  if (theme === 'custom') {
    const derived = deriveCustomThemeTokens(customTheme);
    for (const [name, value] of Object.entries(derived.vars)) {
      root.style.setProperty(name, value);
    }
    root.setAttribute('data-bb-scheme', derived.scheme);
    root.style.colorScheme = derived.scheme;
    return;
  }
  root.setAttribute('data-bb-scheme', 'dark');
  root.style.colorScheme = 'dark';
}
