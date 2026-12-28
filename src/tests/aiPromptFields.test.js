// @vitest-environment jsdom
/**
 * AI prompt textareas share one starting height. `.bb-input` otherwise pins a
 * textarea to one control row, so Sky Works and similar fields opened as a
 * single line. These tests apply the shipped stylesheets and measure the box.
 * Vitest stubs CSS imports, so the sheets are loaded from disk and injected.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OpenArtPromptSection } from '../editor/openart/controls/OpenArtPromptSection.jsx';
import { ImageEditPromptSection } from '../editor/imageEdit/ImageEditPromptSection.jsx';

vi.mock('../io/openaiClient.js', () => ({
  estimateOpenAiImage: vi.fn(),
  generateOpenAiImage: vi.fn(),
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ importTexture: vi.fn(), updateTextureMeta: vi.fn() }),
}));
vi.mock('../ui/Collapsible.jsx', () => ({
  Collapsible: ({ children }) => h('div', null, children),
}));
vi.mock('../io/llmClient.js', () => ({
  chatLlm: vi.fn(),
  connectOllama: vi.fn(),
  estimateLlmChat: vi.fn(),
  fetchLlmStatus: vi.fn(async () => ({ ok: false })),
  listLlmModels: vi.fn(async () => []),
  saveLlmPrefs: vi.fn(),
}));

const { GenerateSkySection } = await import('../editor/skybox/GenerateSkySection.jsx');
const { AiAuthoringPanel } = await import('../editor/aiAuthoring/AiAuthoringPanel.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROMPT_H = '120px';
const SHEETS = [
  'styles/editor.css',
  'styles/imageEdit.css',
  'styles/canvasWorkspace.css',
  'editor/tripo/tripo.css',
  'editor/aiAssets/environmentWizard.css',
];

function loadCss(abs, seen = new Set()) {
  if (seen.has(abs)) return '';
  seen.add(abs);
  const text = fs.readFileSync(abs, 'utf8');
  return text.replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;/g, (_, spec) => (
    loadCss(path.resolve(path.dirname(abs), spec), seen)
  ));
}

function box(el) {
  const cs = getComputedStyle(el);
  return { height: cs.height, minHeight: cs.minHeight };
}

function mountTextarea(className) {
  const el = document.createElement('textarea');
  el.className = className;
  document.body.appendChild(el);
  return el;
}

let styleEl;
let root;
let container;

beforeEach(() => {
  document.documentElement.style.setProperty('--bb-control-h', '22px');
  styleEl = document.createElement('style');
  styleEl.textContent = SHEETS.map((rel) => loadCss(path.join(SRC, rel))).join('\n');
  document.head.appendChild(styleEl);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  styleEl.remove();
  document.body.querySelectorAll('textarea').forEach((el) => el.remove());
});

describe('aiPromptFields', () => {
  it('starts every shared AI prompt class at 120px', () => {
    const classes = [
      'bb-input bb-ai-prompt',
      'bb-input bb-ai-prompt bb-openart__prompt',
      'bb-input bb-ai-prompt bb-ai-authoring__prompt',
      'bb-input bb-ai-prompt bb-particle-ai__prompt',
      'bb-input bb-ai-prompt bb-meshy-controls__texture-prompt-input',
      'bb-input bb-ai-prompt bb-meshy-controls__prompt-input',
      'bb-input bb-ai-prompt bb-animation__motion-prompt',
      'bb-input bb-ai-prompt bb-env-wizard__textarea',
      'bb-ie__prompt-area bb-ai-prompt',
      'bb-ask-composer__input bb-input bb-ai-prompt',
      'bb-canvas-prompt-node__text bb-ai-prompt',
    ];
    for (const className of classes) {
      const el = mountTextarea(className);
      expect(box(el), className).toEqual({ height: PROMPT_H, minHeight: PROMPT_H });
      el.remove();
    }
  });

  it('keeps a plain input textarea on the one-row control height', () => {
    const el = mountTextarea('bb-input');
    expect(getComputedStyle(el).height).toBe('22px');
    el.remove();
  });

  it('renders Generate sky, OpenArt, Image Works, and AI Authoring prompts with the shared size', async () => {
    await act(async () => {
      root.render(h('div', null,
        h(GenerateSkySection, { onGenerated: () => {} }),
        h(OpenArtPromptSection, {
          ui: { prompt: '', busy: false },
          promptSource: 'edited',
          setPromptSource: () => {},
          onSavePrompt: () => {},
          videoMode: false,
          tileHorizontal: false,
          tileVertical: false,
          onTileChange: () => {},
          showFinalPreview: false,
          composedPrompt: '',
        }),
        h(ImageEditPromptSection, {
          source: {},
          ready: false,
          busy: false,
          onBusy: () => {},
          onMessage: () => {},
          getPictureFile: async () => null,
          onWorkingPrompt: () => {},
        }),
        h(AiAuthoringPanel, {
          domainId: 'world',
          storageKey: 'world.aiAuthoring.test',
          defaultOpen: true,
          buildMessages: () => [],
          parseAndValidate: () => ({ ok: true, value: {} }),
          onApply: () => {},
        }),
      ));
    });

    const prompts = [...container.querySelectorAll('textarea')];
    expect(prompts.length).toBeGreaterThanOrEqual(4);
    for (const el of prompts) {
      expect(el.classList.contains('bb-ai-prompt')).toBe(true);
      expect(box(el), el.className).toEqual({ height: PROMPT_H, minHeight: PROMPT_H });
    }
  });
});
