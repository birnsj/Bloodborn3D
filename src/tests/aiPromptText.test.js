import { describe, expect, it } from 'vitest';
import { chosenAssetPromptLine, extractJsonObject } from '../core/aiPromptText.js';

describe('reading a model reply', () => {
  it.each([
    ['bare', '{"a":1}'],
    ['fenced', 'Here:\n```json\n{"a":1}\n```\nDone.'],
    ['prose around it', 'Sure! {"a":1} Hope that helps.'],
    ['a non-JSON fence first', '```text\nnotes\n```\n```json\n{"a":1}\n```'],
    ['trailing fence after a bare object', '{"a":1}\n```\nextra\n```'],
  ])('finds the object: %s', (_name, reply) => {
    expect(extractJsonObject(reply)).toEqual({ a: 1 });
  });

  it('keeps a fence that sits inside a string value', () => {
    expect(extractJsonObject('{"a":"```x```"}')).toEqual({ a: '```x```' });
  });

  it('returns null without a readable object', () => {
    for (const reply of ['', 'no json', '[1,2]', '{broken', null]) {
      expect(extractJsonObject(reply)).toBeNull();
    }
  });

  it('names the chosen asset only when there is one', () => {
    expect(chosenAssetPromptLine(null, 'texture', 'Use it.')).toBe('');
    expect(chosenAssetPromptLine({ id: 't1' }, 'texture', 'Use it.'))
      .toBe('Chosen texture: id=t1 name=t1. Use it.');
  });
});
