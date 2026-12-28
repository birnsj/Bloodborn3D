import { describe, expect, it } from 'vitest';
import {
  applyLineProducerAiSuggestions,
  buildLineProducerAiMessages,
  lineProducerAiNeedsName,
  lineProducerAiTargets,
  parseLineProducerAiReply,
} from '../assets/lineProducerAi.js';
import { defaultLineProducerRules } from '../assets/lineProducerRules.js';
import { requestLineProducerAiSuggestions } from '../editor/lineProducer/lineProducerAiActions.js';

function row(partial) {
  return {
    id: partial.id,
    kind: partial.kind || 'texture',
    kindLabel: 'Texture',
    name: partial.name,
    folder: partial.folder || 'Project Content/Textures',
    path: partial.path || `Project Content/Textures/${partial.id}.png`,
    filename: `${partial.id}.png`,
    originalName: partial.originalName || '',
    tags: partial.tags || [],
    provider: partial.provider || '',
    prompt: partial.prompt || '',
    needsReview: false,
    asset: { meta: partial.meta || {} },
  };
}

const RULES = defaultLineProducerRules();

describe('Line Producer AI suggestions', () => {
  it('can target selected, Needs Review, or all eligible assets without requiring a failed rule name', () => {
    const named = row({ id: 'tex_crate', name: 'Crate', originalName: 'crate.png' });
    const generic = row({ id: 'tex_abc123456789', name: 'tex_abc123456789' });
    const manual = row({ id: 'tex_def123456789', name: 'tex_def123456789' });
    expect(lineProducerAiNeedsName(named, RULES)).toBe(false);
    expect(lineProducerAiNeedsName(generic, RULES)).toBe(true);
    const review = lineProducerAiTargets(
      [named, generic, manual],
      RULES,
      { tex_def123456789: { manual: true } },
      { scope: 'review' },
    );
    expect(review.map((item) => item.id)).toEqual(['tex_abc123456789']);
    const all = lineProducerAiTargets([named, generic], RULES, {}, { scope: 'all' });
    expect(all.map((item) => item.id)).toEqual(['tex_crate', 'tex_abc123456789']);
    const selected = lineProducerAiTargets(
      [named, generic],
      RULES,
      {},
      { scope: 'selected', ids: ['tex_crate'] },
    );
    expect(selected.map((item) => item.id)).toEqual(['tex_crate']);
    const replaced = lineProducerAiTargets(
      [manual],
      RULES,
      { tex_def123456789: { manual: true } },
      { scope: 'review', replaceManual: true },
    );
    expect(replaced.map((item) => item.id)).toEqual(['tex_def123456789']);
  });

  it('sends allowlisted metadata only and never asks for an image', () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      tags: ['wood'],
      prompt: 'oak crate',
      originalName: 'crate.png',
      meta: {
        description: 'A wooden crate',
        subject: 'wooden crate',
        notes: 'iron bands',
        secretPath: 'C:/hidden.png',
        previewPath: 'C:/preview.png',
        apiKey: 'secret-token',
      },
    });
    const { messages } = buildLineProducerAiMessages([generic], RULES, {
      registryAssets: [{ id: 'tex_src', name: 'Oak Planks' }],
      materialDefs: { tex_abc123456789: { baseColorMapId: 'tex_src' } },
    });
    const body = messages.map((message) => message.content).join('\n');
    expect(body).toContain('"id":"a1"');
    expect(body).not.toContain('"id":"tex_abc123456789"');
    expect(body).toContain('A wooden crate');
    expect(body).toContain('wooden crate');
    expect(body).toContain('iron bands');
    expect(body).toContain('oak crate');
    expect(body).toContain('Oak Planks');
    expect(body).not.toContain('secretPath');
    expect(body).not.toContain('C:/hidden.png');
    expect(body).not.toContain('secret-token');
    expect(body).not.toMatch(/thumbnail|data:image/i);
    expect(messages[0].content).toMatch(/evidence only/);
  });

  it('rejects bad JSON, unknown ids, Engine Content, and names that are not descriptive', () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      prompt: 'oak crate',
    });
    expect(parseLineProducerAiReply('not json', [generic], RULES).ok).toBe(false);
    const unknownId = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'tex_abc123456789.png', name: 'Oak Crate', folder: generic.folder }],
    }), [generic], RULES);
    expect(unknownId.suggestions[generic.id]).toBeUndefined();
    expect(unknownId.errors.join(' ')).toMatch(/not requested/);
    const engine = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Oak Crate', folder: 'Engine Content/Textures' }],
    }), [generic], RULES);
    expect(engine.suggestions[generic.id]).toBeUndefined();
    expect(engine.errors.join(' ')).toMatch(/Engine Content/);
    const vague = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'texture', folder: 'Project Content/Textures' }],
    }), [generic], RULES);
    expect(vague.ok).toBe(false);
    const prefixed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'T_tex_abc123456789', folder: 'Project Content/Textures' }],
    }), [generic], RULES);
    expect(prefixed.suggestions[generic.id]).toBeUndefined();
    const echoed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: generic.name, folder: generic.folder }],
    }), [generic], RULES);
    expect(echoed.ok).toBe(false);
    const duplicate = parseLineProducerAiReply(JSON.stringify({
      suggestions: [
        { id: 'a1', name: 'Oak Crate', folder: generic.folder },
        { id: 'a1', name: 'Stone Wall', folder: generic.folder },
      ],
    }), [generic], RULES);
    expect(duplicate.suggestions[generic.id]).toBeUndefined();
    expect(duplicate.errors.join(' ')).toMatch(/more than one name/);
    const missingFolder = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Oak Crate', folder: 'C:/Windows' }],
    }), [generic], RULES);
    expect(missingFolder.suggestions[generic.id]).toBeUndefined();
    const unresolved = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', unresolved: true, reason: 'Not enough evidence' }],
    }), [generic], RULES);
    expect(unresolved.suggestions[generic.id]).toBeUndefined();
    expect(unresolved.unresolved).toEqual([generic.id]);
  });

  it('does not invent a name when the only evidence is a generic filename', () => {
    const generic = row({ id: 'aud_phase4wav001', name: 'audio_001', kind: 'audio' });
    const parsed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Footstep', folder: 'Project Content/Sounds' }],
    }), [generic], RULES);
    expect(parsed.suggestions[generic.id]).toBeUndefined();
    expect(parsed.errors.join(' ')).toMatch(/not enough evidence/);
  });

  it('applies a valid suggestion through the type prefix and leaves other rows alone', () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      prompt: 'A weathered oak door with iron hinges',
    });
    const named = row({ id: 'tex_crate', name: 'Crate', originalName: 'crate.png' });
    const parsed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{
        id: 'a1',
        name: 'Weathered Oak Door',
        folder: 'Project Content/Textures/Props',
        reason: 'The prompt describes an oak door.',
      }],
    }), [generic], RULES);
    expect(parsed.ok).toBe(true);
    const generated = applyLineProducerAiSuggestions([generic, named], RULES, {
      suggestions: parsed.suggestions,
      proposals: {
        tex_crate: { proposedName: 'Crate', proposedFolder: named.folder },
      },
    });
    expect(generated[generic.id].proposedName).toBe('T_Weathered Oak Door');
    expect(generated[generic.id].proposedFolder).toBe('Project Content/Textures');
    expect(generated[generic.id].needsReview).toBe(false);
    expect(generated[generic.id].rule).toBe('AI suggestion');
    expect(generated[generic.id].reason).toMatch(/oak door/i);
    expect(generated[named.id]).toBeUndefined();
  });

  it('uses a valid model folder when the type rules keep the current folder unlocked', () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      prompt: 'oak crate',
    });
    const rules = defaultLineProducerRules();
    rules.types.texture.preserveFolder = false;
    const parsed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Oak Crate', folder: 'Project Content/Textures/Props' }],
    }), [generic], rules);
    const generated = applyLineProducerAiSuggestions([generic], rules, {
      suggestions: parsed.suggestions,
    });
    expect(generated[generic.id].proposedFolder).toBe('Project Content/Textures/Props');
  });

  it('keeps a configured destination folder instead of the model folder', () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      prompt: 'oak crate',
    });
    const rules = defaultLineProducerRules();
    rules.types.texture.preserveFolder = false;
    rules.types.texture.destinationFolder = 'Project Content/Textures/Props';
    const parsed = parseLineProducerAiReply(JSON.stringify({
      suggestions: [{ id: 'a1', name: 'Oak Crate', folder: 'Project Content/Textures/Other' }],
    }), [generic], rules);
    const generated = applyLineProducerAiSuggestions([generic], rules, {
      suggestions: parsed.suggestions,
    });
    expect(generated[generic.id].proposedFolder).toBe('Project Content/Textures/Props');
  });

  it('asks the chat API with confirmSpend and no images', async () => {
    const generic = row({
      id: 'tex_abc123456789',
      name: 'tex_abc123456789',
      prompt: 'oak crate',
    });
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      calls.push({ href, body: options.body ? JSON.parse(options.body) : null });
      const payload = (body) => ({
        ok: true,
        text: async () => JSON.stringify(body),
      });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'local-test' } });
      }
      if (href.includes('action=estimate')) {
        return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local', local: true });
      }
      if (href.includes('action=chat')) {
        return payload({
          ok: true,
          reply: JSON.stringify({
            suggestions: [{ id: 'a1', name: 'Oak Crate', folder: generic.folder }],
          }),
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerAiSuggestions({
        rows: [generic],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
      });
      expect(result.count).toBe(1);
      expect(result.generated[generic.id].proposedName).toBe('T_Oak Crate');
      expect(result.costLabel).toBe('$0 / Local');
      const estimate = calls.find((call) => call.href.includes('action=estimate'));
      const chat = calls.find((call) => call.href.includes('action=chat'));
      expect(estimate.body.imageCount).toBe(0);
      expect(chat.body.confirmSpend).toBe(true);
      expect(chat.body.images).toEqual([]);
      expect(estimate.body.messages[1].content).toContain('"id":"a1"');
    } finally {
      globalThis.fetch = original;
    }
  });

  it('keeps earlier batch suggestions when a later request fails, and ignores a cancelled reply', async () => {
    const first = row({ id: 'tex_aaa111111111', name: 'tex_aaa111111111', prompt: 'oak crate' });
    const second = row({ id: 'tex_bbb222222222', name: 'tex_bbb222222222', prompt: 'stone wall' });
    const batches = [];
    const original = globalThis.fetch;
    let chats = 0;
    globalThis.fetch = async (url) => {
      const href = String(url);
      const payload = (body) => ({ ok: true, text: async () => JSON.stringify(body) });
      if (href.includes('action=status')) {
        return payload({ ok: true, prefs: { provider: 'ollama', model: 'local-test' } });
      }
      if (href.includes('action=estimate')) {
        return payload({ ok: true, estimateId: `est-${chats + 1}`, estimatedUsdLabel: '$0 / Local', local: true });
      }
      if (href.includes('action=chat')) {
        chats += 1;
        if (chats === 1) {
          return payload({
            ok: true,
            reply: JSON.stringify({
              suggestions: [{ id: 'a1', name: 'Oak Crate', folder: first.folder }],
            }),
          });
        }
        return { ok: false, text: async () => JSON.stringify({ ok: false, error: 'provider down' }) };
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    try {
      const result = await requestLineProducerAiSuggestions({
        rows: [first, second],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        onBatch: (generated) => batches.push(generated),
      });
      expect(result.count).toBe(1);
      expect(result.generated[first.id].proposedName).toBe('T_Oak Crate');
      expect(result.generated[second.id]).toBeUndefined();
      expect(result.errors.join(' ')).toMatch(/provider down/);
      expect(batches).toHaveLength(1);
    } finally {
      globalThis.fetch = original;
    }

    const controller = new AbortController();
    globalThis.fetch = async (url, options = {}) => {
      const href = String(url);
      if (href.includes('action=status')) {
        return { ok: true, text: async () => JSON.stringify({ ok: true, prefs: { provider: 'ollama', model: 'local-test' } }) };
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
      const cancelled = await requestLineProducerAiSuggestions({
        rows: [first],
        rules: RULES,
        proposals: {},
        registryAssets: [],
        scope: 'all',
        signal: controller.signal,
      });
      expect(cancelled.cancelled).toBe(true);
      expect(cancelled.count).toBe(0);
    } finally {
      globalThis.fetch = original;
    }
  });
});
