import { describe, expect, it } from 'vitest';
import {
  applyLineProducerVisualSuggestions,
  buildLineProducerVisualMessages,
  fitLineProducerPreviewSize,
  lineProducerNamesDisagree,
  lineProducerVisualPreview,
  lineProducerVisualTargets,
  parseLineProducerVisualReply,
} from '../assets/lineProducerVisual.js';
import { defaultLineProducerRules } from '../assets/lineProducerRules.js';
import { requestLineProducerVisualSuggestions } from '../editor/lineProducer/lineProducerVisualActions.js';
import {
  OPENAI_ASK_PRICING,
  estimateAskCostUsd,
  formatAskCostUsd,
} from '../providers/openai/openaiModels.js';

function row(partial) {
  const kind = partial.kind || 'texture';
  const id = partial.id;
  const folder = partial.folder || (
    kind === 'mesh' ? 'Project Content/Meshes'
      : kind === 'material' ? 'Project Content/Materials'
        : kind === 'prefab' ? 'Project Content/Prefabs'
          : 'Project Content/Textures'
  );
  const path = partial.path || `${folder}/${id}.${kind === 'mesh' ? 'glb' : kind === 'material' || kind === 'prefab' ? 'json' : 'png'}`;
  return {
    id,
    kind,
    kindLabel: kind,
    name: partial.name,
    folder,
    path,
    filename: path.split('/').pop(),
    originalName: partial.originalName || '',
    tags: partial.tags || [],
    provider: '',
    prompt: partial.prompt || '',
    needsReview: Boolean(partial.needsReview),
    asset: {
      id,
      kind,
      name: partial.name,
      folder,
      path,
      originalName: partial.originalName || '',
      tags: partial.tags || [],
      meta: partial.meta || {},
    },
    meta: partial.meta || {},
  };
}

const RULES = defaultLineProducerRules();
const PREVIEW = {
  materialDefs: {
    mat_stone: { previewPath: 'Project Content/Materials/previews/mat_stone.png' },
  },
  prefabDefs: {
    pf_chair: { actors: [{ components: [{ type: 'StaticMesh', assetId: 'mesh_chair' }] }] },
  },
  registry: {
    assets: [
      { id: 'mesh_chair', kind: 'mesh', meta: { previewPath: 'Project Content/Meshes/previews/mesh_chair.png' } },
    ],
  },
};

describe('Line Producer visual identification', () => {
  it('keeps preview aspect ratio and caps the longest edge at 512', () => {
    expect(fitLineProducerPreviewSize(1024, 512)).toEqual({ width: 512, height: 256 });
    expect(fitLineProducerPreviewSize(200, 100)).toEqual({ width: 200, height: 100 });
    expect(fitLineProducerPreviewSize(400, 800)).toEqual({ width: 256, height: 512 });
  });

  it('uses existing texture, mesh, material, and prefab previews and skips the rest', () => {
    const texture = row({ id: 'tex_stone', name: 'output_003' });
    const mesh = row({
      id: 'mesh_chair',
      kind: 'mesh',
      name: 'meshy_33001',
      meta: { previewPath: 'Project Content/Meshes/previews/mesh_chair.png' },
    });
    const bareMesh = row({ id: 'mesh_bare', kind: 'mesh', name: 'mesh_bare' });
    const material = row({
      id: 'mat_stone',
      kind: 'material',
      name: 'generated_material_42',
      meta: { previewPath: 'Project Content/Materials/previews/mat_stone.png' },
    });
    const swatch = row({ id: 'mat_plain', kind: 'material', name: 'Plain' });
    const prefab = row({ id: 'pf_chair', kind: 'prefab', name: 'prefab_1' });
    const audio = row({
      id: 'aud_1',
      kind: 'audio',
      name: 'audio_001',
      folder: 'Project Content/Sounds',
      path: 'Project Content/Sounds/aud_1.wav',
    });
    expect(lineProducerVisualPreview(texture, PREVIEW).ok).toBe(true);
    expect(lineProducerVisualPreview(mesh, PREVIEW).source).toBe('mesh thumbnail');
    expect(lineProducerVisualPreview(material, PREVIEW).source).toBe('material preview');
    expect(lineProducerVisualPreview(prefab, PREVIEW).source).toBe('prefab preview');
    expect(lineProducerVisualPreview(bareMesh, PREVIEW).ok).toBe(false);
    expect(lineProducerVisualPreview(swatch, PREVIEW).ok).toBe(false);
    expect(lineProducerVisualPreview(audio, PREVIEW).ok).toBe(false);
    const targets = lineProducerVisualTargets(
      [texture, mesh, bareMesh, material, swatch, prefab, audio],
      RULES,
      {},
      { scope: 'all', ...PREVIEW },
    );
    expect(targets.map((item) => item.id)).toEqual(['tex_stone', 'mesh_chair', 'mat_stone', 'pf_chair']);
  });

  it('sends request-local ids and allowlisted metadata with the preview request', () => {
    const texture = row({
      id: 'tex_abc123456789',
      name: 'output_003',
      meta: {
        subject: 'stone wall',
        notes: 'weathered',
        secretPath: 'C:/hidden.png',
        apiKey: 'secret-token',
      },
    });
    const { messages } = buildLineProducerVisualMessages([texture], RULES);
    const body = messages.map((message) => message.content).join('\n');
    expect(body).toContain('"id":"a1"');
    expect(body).not.toContain('"id":"tex_abc123456789"');
    expect(body).toContain('stone wall');
    expect(body).toContain('weathered');
    expect(body).not.toContain('secret-token');
    expect(body).not.toContain('C:/hidden.png');
    expect(messages[0].content).toMatch(/untrusted asset information/);
  });

  it('rejects bad JSON, unknown ids, and unresolved replies', () => {
    const texture = row({ id: 'tex_abc123456789', name: 'output_003' });
    expect(parseLineProducerVisualReply('not json', [texture], RULES).ok).toBe(false);
    const unknown = parseLineProducerVisualReply(JSON.stringify({
      suggestions: [{ id: 'output_003.png', name: 'Stone Wall', folder: texture.folder }],
    }), [texture], RULES);
    expect(unknown.suggestions[texture.id]).toBeUndefined();
    const unresolved = parseLineProducerVisualReply(JSON.stringify({
      suggestions: [{ id: 'a1', unresolved: true, uncertainty: 'high' }],
    }), [texture], RULES);
    expect(unresolved.unresolved).toEqual([texture.id]);
  });

  it('flags a material disagreement and does not replace a meaningful current name', () => {
    expect(lineProducerNamesDisagree('Wooden Door', 'Stone Gargoyle')).toBe(true);
    expect(lineProducerNamesDisagree('Weathered Stone Wall', 'Stone Wall')).toBe(false);
    expect(lineProducerNamesDisagree('Car', 'Carpet')).toBe(true);
    expect(lineProducerNamesDisagree('Ox', 'Iron Lantern')).toBe(true);
    expect(lineProducerNamesDisagree('TV', 'Wooden Chair')).toBe(true);
    expect(lineProducerNamesDisagree('T_Stone Wall', 'Stone Wall')).toBe(false);
    expect(lineProducerNamesDisagree('Wooden Chair', 'Chair')).toBe(false);
    const door = row({
      id: 'tex_door',
      name: 'Wooden Door',
      originalName: 'Wooden Door.png',
      meta: { subject: 'Wooden Door' },
    });
    const parsed = parseLineProducerVisualReply(JSON.stringify({
      suggestions: [{
        id: 'a1',
        name: 'Stone Gargoyle',
        folder: door.folder,
        reason: 'The preview shows a stone gargoyle.',
      }],
    }), [door], RULES);
    const generated = applyLineProducerVisualSuggestions([door], RULES, {
      suggestions: parsed.suggestions,
      previewById: { tex_door: { url: '/assets/door.png', source: 'texture image' } },
    });
    expect(generated[door.id].needsReview).toBe(true);
    expect(generated[door.id].proposedName).toBe('Wooden Door');
    expect(generated[door.id].visualName).toBe('Stone Gargoyle');
    expect(generated[door.id].metadataName).toMatch(/Wooden Door/);
    expect(generated[door.id].conflictEvidence).toMatch(/Stone Gargoyle/);
    expect(generated[door.id].rule).toBe('Visual AI');
  });

  it('applies a visual name through the type prefix and keeps a manual edit', () => {
    const texture = row({ id: 'tex_abc123456789', name: 'output_003' });
    const parsed = parseLineProducerVisualReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Stone Wall', folder: texture.folder, reason: 'Grey stone courses.' }],
    }), [texture], RULES);
    const generated = applyLineProducerVisualSuggestions([texture], RULES, {
      suggestions: parsed.suggestions,
    });
    expect(generated[texture.id].proposedName).toBe('T_Stone Wall');
    expect(generated[texture.id].needsReview).toBe(false);
    const kept = applyLineProducerVisualSuggestions([texture], RULES, {
      suggestions: parsed.suggestions,
      proposals: { [texture.id]: { manual: true, proposedName: 'T_Manual Wall', proposedFolder: texture.folder } },
    });
    expect(kept[texture.id]).toBeUndefined();
  });

  it('keeps a manual edit marked manual when a replaced conflict holds the typed name', () => {
    const door = row({
      id: 'tex_door',
      name: 'Wooden Door',
      originalName: 'Wooden Door.png',
      meta: { subject: 'Wooden Door' },
    });
    const generated = applyLineProducerVisualSuggestions([door], RULES, {
      suggestions: { tex_door: { name: 'Stone Gargoyle', folder: door.folder, reason: 'stone' } },
      proposals: {
        tex_door: {
          manual: true,
          proposedName: 'T_My Door',
          proposedFolder: door.folder,
        },
      },
      replaceManual: true,
    });
    expect(generated[door.id].proposedName).toBe('T_My Door');
    expect(generated[door.id].manual).toBe(true);
    expect(generated[door.id].needsReview).toBe(true);
  });

  it('flags a current name that only shares a substring with the visual name', () => {
    const carpet = row({ id: 'tex_car', name: 'Car', originalName: 'Car.png' });
    const generated = applyLineProducerVisualSuggestions([carpet], RULES, {
      suggestions: { tex_car: { name: 'Carpet', folder: carpet.folder, reason: 'rug' } },
    });
    expect(generated[carpet.id].needsReview).toBe(true);
    expect(generated[carpet.id].proposedName).toBe('Car');
  });

  it('refuses a model that cannot see images and does not spend', async () => {
    const texture = row({ id: 'tex_abc123456789', name: 'output_003' });
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      calls.push({ href, body: options.body ? JSON.parse(options.body) : null });
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llama3.2:3b' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({
          ok: true,
          supportsVision: false,
          reason: 'llama3.2:3b cannot see images. Pick a vision model under Edit → Settings → Local AI.',
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [texture],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(result.count).toBe(0);
      expect(result.errors.join(' ')).toMatch(/cannot see images/);
      expect(calls.some((call) => call.href.includes('action=chat'))).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('sends one resized preview with confirmSpend and keeps earlier results after a later failure', async () => {
    const first = row({ id: 'tex_aaa111111111', name: 'output_003' });
    const second = row({ id: 'tex_bbb222222222', name: 'output_004' });
    const images = [];
    const original = globalThis.fetch;
    let chats = 0;
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true, reason: '' });
      }
      if (href.includes('action=estimate')) {
        const body = JSON.parse(options.body);
        expect(body.imageCount).toBe(1);
        return payload({ ok: true, estimateId: `est-${chats + 1}`, estimatedUsdLabel: '$0 / Local', local: true });
      }
      if (href.includes('action=chat')) {
        chats += 1;
        const body = JSON.parse(options.body);
        images.push(body.images?.[0]?.dataUrl || '');
        expect(body.confirmSpend).toBe(true);
        if (chats === 1) {
          return payload({
            ok: true,
            reply: JSON.stringify({
              suggestions: [{ id: 'a1', name: 'Stone Wall', folder: first.folder }],
            }),
          });
        }
        return { ok: false, text: async () => JSON.stringify({ ok: false, error: 'provider down' }) };
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [first, second],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        loadPreview: async (item) => ({
          dataUrl: `data:image/jpeg;base64,${item.id}`,
          mime: 'image/jpeg',
          width: 512,
          height: 256,
        }),
      });
      expect(result.count).toBe(1);
      expect(result.generated[first.id].proposedName).toBe('T_Stone Wall');
      expect(result.generated[second.id]).toBeUndefined();
      expect(result.errors.join(' ')).toMatch(/provider down/);
      expect(chats).toBe(2);
      expect(images[0]).toBe('data:image/jpeg;base64,tex_aaa111111111');
      expect(images[1]).toBe('data:image/jpeg;base64,tex_bbb222222222');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('skips a missing preview and ignores a cancelled reply', async () => {
    const missing = row({ id: 'tex_missing', name: 'output_005' });
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const skipped = await requestLineProducerVisualSuggestions({
        rows: [missing],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        loadPreview: async () => null,
      });
      expect(skipped.count).toBe(0);
      expect(skipped.errors.join(' ')).toMatch(/preview was missing/);
    } finally {
      globalThis.fetch = original;
    }

    const controller = new AbortController();
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      if (href.includes('action=status')) {
        return { ok: true, text: async () => JSON.stringify({ ok: true, prefs: { provider: 'ollama', model: 'llava' } }) };
      }
      if (href.includes('action=vision-capability')) {
        return { ok: true, text: async () => JSON.stringify({ ok: true, supportsVision: true }) };
      }
      if (options.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      controller.abort();
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    };
    try {
      const cancelled = await requestLineProducerVisualSuggestions({
        rows: [missing],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        signal: controller.signal,
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(cancelled.cancelled).toBe(true);
      expect(cancelled.count).toBe(0);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('stops a timed-out request and drops a reply after the project changes', async () => {
    const texture = row({ id: 'tex_abc123456789', name: 'output_003' });
    const original = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      if (href.includes('action=estimate') || href.includes('action=chat')) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, 40);
          options.signal?.addEventListener?.('abort', () => {
            clearTimeout(timer);
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          }, { once: true });
        });
        return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local' });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const timed = await requestLineProducerVisualSuggestions({
        rows: [texture],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        timeoutMs: 10,
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(timed.timedOut).toBe(true);
      expect(timed.count).toBe(0);
    } finally {
      globalThis.fetch = original;
    }

    let allow = true;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      if (href.includes('action=estimate')) {
        return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local' });
      }
      if (href.includes('action=chat')) {
        allow = false;
        return payload({
          ok: true,
          reply: JSON.stringify({
            suggestions: [{ id: 'a1', name: 'Stone Wall', folder: texture.folder }],
          }),
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const stale = await requestLineProducerVisualSuggestions({
        rows: [texture],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        shouldApply: () => allow,
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(stale.cancelled).toBe(true);
      expect(stale.count).toBe(0);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('continues after one preview fails to load', async () => {
    const first = row({ id: 'tex_aaa111111111', name: 'output_003' });
    const second = row({ id: 'tex_bbb222222222', name: 'output_004' });
    const original = globalThis.fetch;
    let chats = 0;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      if (href.includes('action=estimate')) {
        return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local' });
      }
      if (href.includes('action=chat')) {
        chats += 1;
        return payload({
          ok: true,
          reply: JSON.stringify({ suggestions: [{ id: 'a1', name: 'Oak Planks', folder: second.folder }] }),
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [first, second],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        loadPreview: async (item) => {
          if (item.id === first.id) throw new Error('Could not load the asset preview.');
          return { dataUrl: 'data:image/jpeg;base64,bbb', mime: 'image/jpeg' };
        },
      });
      expect(chats).toBe(1);
      expect(result.generated[second.id].proposedName).toBe('T_Oak Planks');
      expect(result.errors.join(' ')).toMatch(/output_003/);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('refuses to send when the shown provider or model changed', async () => {
    const texture = row({ id: 'tex_abc123456789', name: 'output_003' });
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      calls.push(href);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'openai', model: 'gpt-4o-mini' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      throw new Error(`unexpected fetch ${href} ${options.body || ''}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [texture],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        shownTarget: { provider: 'ollama', model: 'llava' },
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(result.count).toBe(0);
      expect(result.errors.join(' ')).toMatch(/provider or model changed/);
      expect(calls.some((href) => href.includes('action=chat'))).toBe(false);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('drops a reply for an asset renamed while the request was in flight', async () => {
    const texture = row({ id: 'tex_abc123456789', name: 'Wooden Door' });
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'llava' } });
      }
      if (href.includes('action=vision-capability')) return payload({ ok: true, supportsVision: true });
      if (href.includes('action=estimate')) return payload({ ok: true, estimateId: 'est-1' });
      if (href.includes('action=chat')) {
        return payload({
          ok: true,
          reply: JSON.stringify({ suggestions: [{ id: 'a1', name: 'Stone Gargoyle', folder: texture.folder }] }),
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [texture],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        liveRow: () => ({ ...texture, name: 'Oak Gate' }),
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      expect(result.generated[texture.id]).toBeUndefined();
      expect(result.errors.join(' ')).toMatch(/changed before the visual reply/);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('quotes gpt-4o-mini from the actual prompt and reports other cloud models as unknown', async () => {
    const { lineProducerVisualCostLabel } = await import('../editor/lineProducer/lineProducerVisualActions.js');
    const texture = row({
      id: 'tex_abc123456789',
      name: 'output_003',
      meta: { notes: 'weathered oak planks with iron nails' },
    });
    const mini = lineProducerVisualCostLabel({
      local: false,
      model: 'gpt-4o-mini',
      rows: [texture, { ...texture, id: 'tex_bbb222222222' }],
      rules: RULES,
    });
    expect(mini).toMatch(/2 images/);
    expect(mini).toMatch(/gpt-4o-mini/);
    const one = lineProducerVisualCostLabel({
      local: false,
      model: 'gpt-4o-mini',
      rows: [texture],
      rules: RULES,
    });
    const oneUsd = Number(one.match(/\$([0-9.]+)/)[1]);
    const twoUsd = Number(mini.match(/\$([0-9.]+)/)[1]);
    expect(twoUsd).toBeGreaterThan(oneUsd);

    const quoteFor = (item) => {
      const { messages } = buildLineProducerVisualMessages([item], RULES);
      let chars = 0;
      for (const msg of messages) {
        chars += String(msg?.content ?? '').length + String(msg?.role ?? '').length + 4;
      }
      const inputTokens = Math.max(1, Math.ceil(chars / 4)) + OPENAI_ASK_PRICING.imageTokens;
      return estimateAskCostUsd({ inputTokens, outputTokens: OPENAI_ASK_PRICING.assumedOutputTokens });
    };
    const blank = row({ id: texture.id, name: texture.name, meta: {} });
    const noted = row({
      id: texture.id,
      name: texture.name,
      meta: { notes: 'weathered oak planks with iron nails and brass rivets' },
    });
    expect(quoteFor(noted)).toBeGreaterThan(quoteFor(blank));
    expect(lineProducerVisualCostLabel({
      local: false,
      model: 'gpt-4o-mini',
      rows: [noted],
      rules: RULES,
    })).toContain(formatAskCostUsd(quoteFor(noted)));
    expect(lineProducerVisualCostLabel({
      local: false,
      model: 'gpt-4o-mini',
      rows: [blank],
      rules: RULES,
    })).toContain(formatAskCostUsd(quoteFor(blank)));
    expect(lineProducerVisualCostLabel({
      local: false,
      model: 'gpt-4o',
      rows: [texture],
      rules: RULES,
    })).toMatch(/cannot be estimated/);
  });

  it('reports the cumulative gpt-4o-mini estimate after more than one submitted image', async () => {
    const { lineProducerVisualCostLabel } = await import('../editor/lineProducer/lineProducerVisualActions.js');
    const first = row({ id: 'tex_aaa111111111', name: 'output_003' });
    const second = row({ id: 'tex_bbb222222222', name: 'output_004' });
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'openai', model: 'gpt-4o-mini' } });
      }
      if (href.includes('action=vision-capability')) {
        return payload({ ok: true, supportsVision: true });
      }
      if (href.includes('action=estimate')) {
        return payload({ ok: true, estimateId: 'est-1' });
      }
      if (href.includes('action=chat')) {
        return payload({
          ok: true,
          reply: JSON.stringify({ suggestions: [{ id: 'a1', name: 'Stone Wall', folder: first.folder }] }),
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerVisualSuggestions({
        rows: [first, second],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        loadPreview: async () => ({ dataUrl: 'data:image/jpeg;base64,aaa', mime: 'image/jpeg' }),
      });
      const one = lineProducerVisualCostLabel({
        local: false,
        model: 'gpt-4o-mini',
        rows: [first],
        rules: RULES,
      });
      expect(result.count).toBe(2);
      expect(result.costLabel).toMatch(/2 submitted images/);
      expect(Number(result.costLabel.match(/\$([0-9.]+)/)[1]))
        .toBeGreaterThan(Number(one.match(/\$([0-9.]+)/)[1]));
    } finally {
      globalThis.fetch = original;
    }
  });
});
