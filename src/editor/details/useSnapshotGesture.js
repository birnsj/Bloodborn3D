import { useRef } from 'react';

/**
 * One undo entry per drag or typed edit: take a snapshot when it starts, preview live, then
 * either record the snapshot (`commit`) or put it back (`cancel`).
 *
 * @param {object} opts
 * @param {() => object|null|undefined} opts.snapshot current value, or nothing when there is no target
 * @param {(before: object, ...args: unknown[]) => void} opts.commit
 * @param {(before: object) => void} opts.restore
 */
export function useSnapshotGesture({ snapshot, commit, restore }) {
  const beforeRef = useRef(null);
  const take = () => {
    const before = beforeRef.current;
    beforeRef.current = null;
    return before;
  };
  return {
    begin: () => {
      if (!beforeRef.current) beforeRef.current = snapshot() || null;
    },
    commit: (...args) => {
      const before = take();
      if (before) commit(before, ...args);
    },
    cancel: () => {
      const before = take();
      if (before) restore(before);
    },
  };
}
