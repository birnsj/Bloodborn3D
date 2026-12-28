/** Client for Line Producer display-name apply, undo, and last-operation status. */

async function parse(res, fallback) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || fallback || `Line Producer apply failed: ${res.status}`);
    err.code = data.code || '';
    throw err;
  }
  return data;
}

export async function fetchLineProducerApplyStatus() {
  return parse(await fetch('/api/line-producer-apply'), 'Failed to load Line Producer apply status');
}

export async function applyLineProducerDisplayNames(projectId, changes) {
  return parse(await fetch('/api/line-producer-apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, changes }),
  }), 'Failed to apply Line Producer display names');
}

/** Read-only: the same registry and disk checks Apply runs, without writing. */
export async function preflightLineProducerChanges(projectId, changes) {
  return parse(await fetch('/api/line-producer-apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, action: 'preflight', changes }),
  }), 'Failed to check Line Producer changes');
}

export async function undoLineProducerDisplayNames(projectId) {
  return parse(await fetch('/api/line-producer-apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, action: 'undo' }),
  }), 'Failed to undo the last Line Producer apply');
}
