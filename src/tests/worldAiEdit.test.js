import { describe, expect, it } from 'vitest';
import { buildWorldAiMessages } from '../editor/aiAuthoring/worldAiPrompt.js';

describe('world AI edit', () => {
  it('sends the current world settings on Generate', () => {
    const summary = {
      ambient: { color: '#8899aa', intensity: 0.4 },
      scene: { fog: { enabled: true, density: 0.02 } },
    };
    const [, user] = buildWorldAiMessages({
      prompt: 'make the fog thicker',
      worldSummary: summary,
      refine: false,
    });
    expect(user.content).toContain('0.02');
    expect(user.content).toContain('#8899aa');
    expect(user.content).toContain('make the fog thicker');
    expect(user.content).toContain('sparse patch');
  });
});
