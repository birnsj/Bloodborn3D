/** Client for project-specific Line Producer rules. */

export async function fetchLineProducerRules() {
  const res = await fetch('/api/line-producer-rules');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Failed to load Line Producer rules: ${res.status}`);
  return data;
}

export async function saveLineProducerRules(projectId, rules) {
  const res = await fetch('/api/line-producer-rules', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, rules }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Failed to save Line Producer rules: ${res.status}`);
  return data;
}
