/**
 * Line Producer apply UI status for the open window.
 * Kept outside React state so the mount scan does not setState in an effect.
 */

const EMPTY = Object.freeze({
  canUndo: false,
  applyPlan: null,
  confirming: false,
  summary: '',
  applyError: '',
});

export function createApplyStatusStore() {
  let state = { ...EMPTY };
  const listeners = new Set();

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const patch = (next) => {
    state = { ...state, ...next };
    emit();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return state;
    },
    setCanUndo(canUndo) {
      patch({ canUndo: Boolean(canUndo) });
    },
    setApplyPlan(applyPlan) {
      patch({ applyPlan });
    },
    setConfirming(confirming) {
      patch({ confirming: Boolean(confirming) });
    },
    setSummary(summary) {
      patch({ summary: String(summary || '') });
    },
    setApplyError(applyError) {
      patch({ applyError: String(applyError || '') });
    },
    resetForProject() {
      state = { ...EMPTY, canUndo: state.canUndo };
      emit();
    },
  };
}
