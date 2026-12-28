/**
 * In-memory Line Producer rules for the open window.
 * Disk writes happen only when the user saves from the Rules dialog.
 */
import { defaultLineProducerRules, normalizeLineProducerRules } from '../../assets/lineProducerRules.js';

export function createRulesStore() {
  let rules = defaultLineProducerRules();
  const listeners = new Set();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return rules;
    },
    setRules(next) {
      rules = normalizeLineProducerRules(next);
      emit();
    },
    reset() {
      rules = defaultLineProducerRules();
      emit();
    },
  };
}
