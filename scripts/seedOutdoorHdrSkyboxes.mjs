/**
 * Download 10 CC0 Poly Haven outdoor HDRIs (1k) into Project Content and
 * register matching Skybox assets. Idempotent by stable ids.
 *
 *   node scripts/seedOutdoorHdrSkyboxes.mjs
 *
 * Attribution: Poly Haven (https://polyhaven.com) — CC0.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../src/skybox/SkyboxDefinition.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS, 'registry.json');
const ENV_FOLDER = 'Project Content/Environments';
const SKY_FOLDER = 'Project Content/Skyboxes';
const UA = { 'User-Agent': 'BloodBound3D/0.1 (outdoor HDRI seed; local project)' };

/** Mood pack — 10 skies covering the designer request. */
const PACK = [
  {
    phId: 'qwantani_noon',
    mood: 'outdoor-day',
    skyId: 'sky_ph_outdoor_day',
    texId: 'tex_ph_qwantani_noon',
    name: 'Outdoor Day',
    backgroundColor: '#87b5d9',
    lighting: { keyColor: '#fff4e0', keyIntensity: 0.55, keyDirection: [0.5, 0.85, 0.35], fillIntensity: 0.18, rimIntensity: 0.12, ambientColor: '#d8e8f8', ambientIntensity: 0.12 },
  },
  {
    phId: 'kloofendal_48d_partly_cloudy',
    mood: 'outdoor-day',
    skyId: 'sky_ph_day_cloudy',
    texId: 'tex_ph_kloofendal_48d',
    name: 'Outdoor Day Cloudy',
    backgroundColor: '#9eb4c8',
    lighting: { keyColor: '#f0f4f8', keyIntensity: 0.45, keyDirection: [0.4, 0.9, 0.3], fillIntensity: 0.22, rimIntensity: 0.1, ambientColor: '#e0e6ec', ambientIntensity: 0.14 },
  },
  {
    phId: 'dikhololo_night',
    mood: 'night',
    skyId: 'sky_ph_night',
    texId: 'tex_ph_dikhololo_night',
    name: 'Night',
    backgroundColor: '#0b1224',
    lighting: { keyColor: '#9db4e8', keyIntensity: 0.25, keyDirection: [0.35, 0.9, -0.2], fillIntensity: 0.08, rimIntensity: 0.2, ambientColor: '#1a2438', ambientIntensity: 0.08 },
  },
  {
    phId: 'moonless_golf',
    mood: 'night',
    skyId: 'sky_ph_starry_night',
    texId: 'tex_ph_moonless_golf',
    name: 'Starry Night',
    backgroundColor: '#050812',
    lighting: { keyColor: '#a8b8e0', keyIntensity: 0.2, keyDirection: [0.3, 0.95, 0.1], fillIntensity: 0.06, rimIntensity: 0.22, ambientColor: '#12182a', ambientIntensity: 0.07 },
  },
  {
    phId: 'kloofendal_overcast_puresky',
    mood: 'overcast',
    skyId: 'sky_ph_overcast',
    texId: 'tex_ph_kloofendal_overcast',
    name: 'Overcast',
    backgroundColor: '#b8bec6',
    lighting: { keyColor: '#e8ecf0', keyIntensity: 0.35, keyDirection: [0.3, 0.95, 0.25], fillIntensity: 0.28, rimIntensity: 0.08, ambientColor: '#d0d6dd', ambientIntensity: 0.18 },
  },
  {
    phId: 'misty_pines',
    mood: 'fantasy',
    skyId: 'sky_ph_fantasy_mist',
    texId: 'tex_ph_misty_pines',
    name: 'Fantasy Mist',
    backgroundColor: '#c8d0d4',
    lighting: { keyColor: '#e8f0f4', keyIntensity: 0.35, keyDirection: [0.45, 0.75, 0.4], fillIntensity: 0.25, rimIntensity: 0.15, ambientColor: '#dce4e8', ambientIntensity: 0.16 },
  },
  {
    phId: 'forest_slope',
    mood: 'fantasy',
    skyId: 'sky_ph_fantasy_forest',
    texId: 'tex_ph_forest_slope',
    name: 'Fantasy Forest',
    backgroundColor: '#8fa888',
    lighting: { keyColor: '#ffe8c8', keyIntensity: 0.4, keyDirection: [0.55, 0.7, 0.35], fillIntensity: 0.2, rimIntensity: 0.18, ambientColor: '#c8d8c0', ambientIntensity: 0.14 },
  },
  {
    phId: 'qwantani_dawn',
    mood: 'dawn',
    skyId: 'sky_ph_dawn',
    texId: 'tex_ph_qwantani_dawn',
    name: 'Dawn',
    backgroundColor: '#f2b8a2',
    lighting: { keyColor: '#ffc9a0', keyIntensity: 0.45, keyDirection: [0.9, 0.35, 0.2], fillIntensity: 0.16, rimIntensity: 0.2, ambientColor: '#f0c8b8', ambientIntensity: 0.12 },
  },
  {
    phId: 'venice_sunset',
    mood: 'dusk',
    skyId: 'sky_ph_dusk',
    texId: 'tex_ph_venice_sunset',
    name: 'Dusk',
    backgroundColor: '#e07a4f',
    lighting: { keyColor: '#ffa060', keyIntensity: 0.5, keyDirection: [-0.75, 0.45, 0.3], fillIntensity: 0.14, rimIntensity: 0.22, ambientColor: '#d98f6a', ambientIntensity: 0.1 },
  },
  {
    phId: 'abandoned_parking',
    mood: 'apocalyptic',
    skyId: 'sky_ph_apocalyptic',
    texId: 'tex_ph_abandoned_parking',
    name: 'Apocalyptic',
    backgroundColor: '#6a6558',
    lighting: { keyColor: '#d8c8a0', keyIntensity: 0.4, keyDirection: [0.5, 0.75, 0.4], fillIntensity: 0.2, rimIntensity: 0.12, ambientColor: '#a09888', ambientIntensity: 0.14 },
  },
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

async function download(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`download ${url} → ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const registry = JSON.parse(await fs.readFile(REGISTRY_PATH, 'utf8'));
  const byId = new Map((registry.assets || []).map((a) => [a.id, a]));
  const now = Date.now();

  await fs.mkdir(path.join(ASSETS, ENV_FOLDER), { recursive: true });
  await fs.mkdir(path.join(ASSETS, SKY_FOLDER), { recursive: true });

  for (const folder of [ENV_FOLDER, SKY_FOLDER]) {
    if (!registry.folders.includes(folder)) registry.folders.push(folder);
  }

  for (const item of PACK) {
    const files = await fetchJson(`https://api.polyhaven.com/files/${item.phId}`);
    const hdr = files?.hdri?.['1k']?.hdr;
    if (!hdr?.url) throw new Error(`No 1k HDR for ${item.phId}`);
    const info = await fetchJson(`https://api.polyhaven.com/info/${item.phId}`);
    const sourceUrl = `https://polyhaven.com/a/${item.phId}`;
    const originalName = `${item.phId}_1k.hdr`;
    const texRel = `${ENV_FOLDER}/${item.texId}.hdr`;
    const texAbs = path.join(ASSETS, texRel);

    if (!byId.has(item.texId)) {
      console.log(`download ${item.phId} (${(hdr.size / 1e6).toFixed(2)} MB)…`);
      const bytes = await download(hdr.url);
      await fs.writeFile(texAbs, bytes);
      const texEntry = {
        id: item.texId,
        kind: 'texture',
        name: `${info.name || item.phId} (Poly Haven)`,
        folder: ENV_FOLDER,
        path: texRel.replace(/\\/g, '/'),
        originalName,
        tags: ['environment', 'hdri', 'polyhaven', 'cc0', 'outdoor-pack', item.mood],
        meta: {
          format: 'hdr',
          bytes: bytes.length,
          environmentMap: true,
          skyImage: true,
          source: sourceUrl,
          license: 'CC0',
          attribution: `Poly Haven — ${item.phId} (1k HDR)`,
          polyhavenId: item.phId,
          mood: item.mood,
        },
        createdAt: now,
        updatedAt: now,
      };
      registry.assets.push(texEntry);
      byId.set(item.texId, texEntry);
      console.log(`  texture ${item.texId}`);
    } else {
      console.log(`skip texture ${item.texId}`);
    }

    const def = createSkyboxDefinition({
      id: item.skyId,
      name: item.name,
      imageAssetId: item.texId,
      backgroundColor: item.backgroundColor,
      groundColor: '#3c3c3c',
      rotation: 0,
      exposure: 1,
      lighting: item.lighting,
      skySceneLevel: null,
      parallaxScale: 0,
      skySceneUseLighting: false,
      createdAt: now,
      updatedAt: now,
    });
    const skyRel = `${SKY_FOLDER}/${item.skyId}.json`;
    const skyAbs = path.join(ASSETS, skyRel);
    await fs.writeFile(skyAbs, `${JSON.stringify(def, null, 2)}\n`);

    const skyEntry = {
      id: item.skyId,
      kind: 'skybox',
      name: item.name,
      folder: SKY_FOLDER,
      path: skyRel.replace(/\\/g, '/'),
      originalName: `${item.skyId}.json`,
      tags: ['skybox', 'polyhaven', 'cc0', 'outdoor-pack', item.mood],
      meta: skyboxRegistryMeta(def, registry),
      createdAt: now,
      updatedAt: now,
    };

    const existingIdx = registry.assets.findIndex((a) => a.id === item.skyId);
    if (existingIdx >= 0) {
      registry.assets[existingIdx] = { ...skyEntry, createdAt: registry.assets[existingIdx].createdAt || now };
      console.log(`  update skybox ${item.skyId}`);
    } else {
      registry.assets.push(skyEntry);
      console.log(`  create skybox ${item.skyId}`);
    }
    byId.set(item.skyId, skyEntry);
  }

  await fs.writeFile(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`);
  console.log(`Wrote ${PACK.length} skies into ${SKY_FOLDER}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
