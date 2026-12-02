/**
 * Seeds the project's Skyboxes folder through the dev asset API (run `npm run dev` first):
 *   node scripts/seedSkyboxes.mjs [baseUrl]
 * Idempotent: skyboxes that already exist are left alone.
 */
import { seedSkyboxDefinitions } from '../src/skybox/SkyboxDefinition.js';

const base = process.argv[2] || 'http://localhost:5173';

const registry = await (await fetch(`${base}/api/assets?action=registry`)).json();
const existing = new Set((registry.assets || []).map((a) => a.id));

for (const def of seedSkyboxDefinitions()) {
  if (existing.has(def.id)) {
    console.log(`skip   ${def.id}`);
    continue;
  }
  const res = await fetch(`${base}/api/assets?action=create-skybox`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(def),
  });
  console.log(res.ok ? `create ${def.id}` : `FAILED ${def.id}: ${res.status} ${await res.text()}`);
}
