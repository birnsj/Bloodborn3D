import { useEffect } from 'react';

const listeners = new Set();

/**
 * The Asset Browser sits outside the editor provider, so its status messages are handed
 * across here to the status bar that shows editor messages.
 */
export function publishAssetStatus(message) {
  for (const listener of listeners) listener(message);
}

export function subscribeAssetStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Show each Asset Browser status message on the editor status bar. */
export function useAssetStatusBridge(setStatus) {
  useEffect(() => {
    if (typeof setStatus !== 'function') return undefined;
    return subscribeAssetStatus(setStatus);
  }, [setStatus]);
}
