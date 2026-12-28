/** Whether the Line Producer window is open. */

let open = false;
const listeners = new Set();

export const isLineProducerOpen = () => open;

export function subscribeLineProducer(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setLineProducerOpen(next) {
  if (open === Boolean(next)) return;
  open = Boolean(next);
  for (const listener of listeners) listener();
}
