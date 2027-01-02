/**
 * Editor flows that will write to the open project after waiting on a provider. The dev server
 * cannot see them between requests, so a project switch asks here as well.
 */
const active = new Set();

/** Run `work`, counting it as busy until it settles, even if the panel that started it closes. */
export async function trackProjectWork(label, work) {
  const entry = { label };
  active.add(entry);
  try {
    return await work();
  } finally {
    active.delete(entry);
  }
}

export function listProjectWork() {
  return [...new Set([...active].map((entry) => entry.label))];
}
