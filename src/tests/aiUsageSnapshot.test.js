/**
 * Help → AI Usage rows: live numbers when status has them, official pages otherwise.
 */
import { describe, expect, it } from 'vitest';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import {
  AI_USAGE_LINKS,
  buildAiUsageRows,
} from '../editor/aiAssets/aiUsageSnapshot.js';

describe('AI usage snapshot', () => {
  it('shows remaining credits from provider status', () => {
    const rows = buildAiUsageRows({
      openArt: { status: { ok: true, account: { credits: 1840 } } },
      meshy: { status: { ok: true, balance: { balance: 520 } } },
      tripo: { status: { ok: true, account: { balance: 90 } } },
      tripoMcp: { connected: true },
      elevenLabs: {
        status: {
          ok: true,
          account: { subscription: { character_count: 1200, character_limit: 10000 } },
        },
      },
      openai: { hasKey: true },
      llm: { providers: { ollama: { online: true } } },
    });
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
    expect(byId.openart.connected).toBe(true);
    expect(byId.openart.usage).toBe('1,840 credits');
    expect(byId.meshy.usage).toBe('520 credits');
    expect(byId.tripo.usage).toBe('90 API credits');
    expect(byId.elevenlabs.usage).toBe('8,800 characters left (1,200 / 10,000)');
    expect(byId.ollama.usage).toMatch(/\$0/);
    expect(byId.ollama.connected).toBe(true);
  });

  it('keeps the official usage page when this editor has no live ledger', () => {
    const rows = buildAiUsageRows({
      openArt: { status: { ok: false } },
      meshy: { status: { ok: false } },
      tripo: { status: { ok: false } },
      tripoMcp: { connected: false },
      elevenLabs: { status: { ok: true, account: { email: 'a@b.c' } } },
      openai: { hasKey: true },
      llm: { providers: { ollama: { online: false } } },
    });
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
    expect(byId['tripo-mcp'].usage).toMatch(/Membership page/);
    expect(byId['tripo-mcp'].href).toBe(AI_USAGE_LINKS['tripo-mcp'].href);
    expect(byId.elevenlabs.usage).toMatch(/ElevenLabs usage page/);
    expect(byId.openai.usage).toMatch(/OpenAI usage page/);
    expect(byId.openai.href).toBe('https://platform.openai.com/usage');
    expect(byId.openart.href).toBe(AI_USAGE_LINKS.openart.href);
    expect(byId.meshy.href).toBe(AI_USAGE_LINKS.meshy.href);
    expect(byId.tripo.href).toBe(AI_USAGE_LINKS.tripo.href);
    expect(byId.elevenlabs.href).toBe('https://elevenlabs.io/app/usage');
  });

  it('has Help menu hover content', () => {
    const entry = getHelpEntry('help.aiUsage');
    expect(entry?.title).toBe('AI Usage');
    expect(entry?.body).toMatch(/Help → AI Usage/);
    expect(getHelpEntry('help.aiUsage.refresh')?.body).toMatch(/Does not start Log in/);
  });
});
