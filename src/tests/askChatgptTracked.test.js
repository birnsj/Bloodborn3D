import { describe, expect, it, beforeEach } from 'vitest';
import {
  ASK_TRACKED_MAX,
  ASK_TRACKED_STORAGE_KEY,
  clearAskTracked,
  isAnswerTracked,
  loadAskTrackedFromStorage,
  trackAskAnswer,
  untrackAskAnswer,
} from '../editor/askChatgpt/askChatgptTracked.js';

describe('askChatgpt tracked answers', () => {
  const mem = new Map();
  beforeEach(() => {
    mem.clear();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    };
  });

  it('tracks an answer with question and level', () => {
    const { entry, already, doc } = trackAskAnswer({
      question: 'Why is fog flat?',
      answer: 'Check FogComponent density and height.',
      levelName: 'crypt.json',
    });
    expect(already).toBe(false);
    expect(entry.question).toBe('Why is fog flat?');
    expect(entry.answer).toContain('FogComponent');
    expect(entry.levelName).toBe('crypt.json');
    expect(doc.items).toHaveLength(1);
    expect(isAnswerTracked(doc, 'Why is fog flat?', 'Check FogComponent density and height.')).toBe(true);
    expect(mem.get(ASK_TRACKED_STORAGE_KEY)).toBeTruthy();
  });

  it('dedupes the same Q/A and allows untrack', () => {
    trackAskAnswer({ question: 'Q', answer: 'A' });
    const again = trackAskAnswer({ question: 'Q', answer: 'A' });
    expect(again.already).toBe(true);
    expect(loadAskTrackedFromStorage().items).toHaveLength(1);

    untrackAskAnswer(again.entry.id);
    expect(loadAskTrackedFromStorage().items).toHaveLength(0);
  });

  it('caps tracked list and clear empties', () => {
    for (let i = 0; i < ASK_TRACKED_MAX + 5; i += 1) {
      trackAskAnswer({ question: `q${i}`, answer: `a${i}` });
    }
    expect(loadAskTrackedFromStorage().items).toHaveLength(ASK_TRACKED_MAX);
    clearAskTracked();
    expect(loadAskTrackedFromStorage().items).toHaveLength(0);
  });
});
