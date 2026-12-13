// Creates the Engine Content starter materials (untextured, tuned for the studio HDRI).
//
//   npm run dev                                   (dev file API)
//   node scripts/gen-starter-materials.mjs [--base=http://127.0.0.1:5173]
//
// Goes through the dev asset API (same code path as the Material Editor: validation, registry entry,
// preview bake), so it is idempotent: a re-run replaces the same ids. Existing starters
// (mat_batch1_*, mat_batch2_*) and the rendering acceptance set (mat_render_*) are not touched here.
//
// Starters that depend on a texture to look right (brick, concrete, leather) are plain tints with a
// sensible roughness; add a texture set to the copy you use.
const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('--base=')) || '--base=http://127.0.0.1:5173').slice(7);
const FOLDER = 'Engine Content/Materials';

const S = (id, name, fields) => ({ id: `mat_starter_${id}`, name: `Starter ${name}`, shadingModel: 'standard', metalness: 0, envMapIntensity: 1, ...fields });
const P = (id, name, fields) => S(id, name, { shadingModel: 'physical', ...fields });
// Transmissive materials need transparent sorting and no depth write, as mat_batch2_glass does.
const TRANSMISSIVE = { transparent: true, depthWrite: false, transmission: 1 };

export const STARTER_MATERIALS = [
  // Metals
  P('brushed_steel', 'Brushed Steel', { baseColor: '#c4c7cc', metalness: 1, roughness: 0.38, anisotropy: 0.8, anisotropyRotation: 0 }),
  S('gold', 'Gold', { baseColor: '#f0c25a', metalness: 1, roughness: 0.2 }),
  S('copper', 'Copper', { baseColor: '#d17a55', metalness: 1, roughness: 0.25 }),
  S('aluminium', 'Aluminium', { baseColor: '#d6d8da', metalness: 1, roughness: 0.35 }),
  S('dark_iron', 'Dark Iron', { baseColor: '#3a3d42', metalness: 1, roughness: 0.6 }),
  // Plastic and soft
  S('plastic_glossy', 'Plastic Glossy', { baseColor: '#c23b3b', roughness: 0.18 }),
  S('plastic_matte', 'Plastic Matte', { baseColor: '#3b6fc2', roughness: 0.6, envMapIntensity: 0.7 }),
  S('rubber', 'Rubber', { baseColor: '#1e1f21', roughness: 0.9, envMapIntensity: 0.6 }),
  P('fabric', 'Fabric', { baseColor: '#7a7f9a', roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: '#b8bfe0', envMapIntensity: 0.7 }),
  S('leather', 'Leather', { baseColor: '#5a3622', roughness: 0.55, envMapIntensity: 0.8 }),
  // Coated and optical
  P('car_paint', 'Car Paint', { baseColor: '#8a1c1c', metalness: 0.4, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }),
  P('iridescent', 'Iridescent', { baseColor: '#d8d8e4', metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessMin: 100, iridescenceThicknessMax: 600 }),
  P('frosted_glass', 'Frosted Glass', { ...TRANSMISSIVE, baseColor: '#e8f0f6', roughness: 0.35, thickness: 0.5, ior: 1.5 }),
  P('translucent', 'Translucent Jade', { ...TRANSMISSIVE, transmission: 0.6, baseColor: '#bfe8c8', roughness: 0.4, thickness: 1.2, ior: 1.55, attenuationColor: '#8fd1a0', attenuationDistance: 0.6 }),
  P('crystal', 'Crystal', { ...TRANSMISSIVE, baseColor: '#ffffff', roughness: 0, thickness: 1, ior: 2.4, dispersion: 5 }),
  // Architectural
  S('concrete', 'Concrete', { baseColor: '#8d8d8a', roughness: 0.92, envMapIntensity: 0.6 }),
  S('brick', 'Brick', { baseColor: '#9a4a3a', roughness: 0.85, envMapIntensity: 0.6 }),
  S('ceramic_tile', 'Ceramic Tile', { baseColor: '#e8e6e0', roughness: 0.15 }),
  S('painted_wall', 'Painted Wall', { baseColor: '#d9d4c8', roughness: 0.85, envMapIntensity: 0.6 }),
  // Special
  S('emissive_neon', 'Emissive Neon', { baseColor: '#101010', roughness: 0.4, emissive: '#35e0ff', emissiveIntensity: 1.6 }),
  P('water', 'Water', { ...TRANSMISSIVE, baseColor: '#9fd0e8', roughness: 0.02, thickness: 1, ior: 1.33, attenuationColor: '#4a9bb8', attenuationDistance: 1.5 }),
];

async function post(body) {
  const res = await fetch(`${base}/api/assets?action=create-material`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, folder: FOLDER }),
  });
  if (!res.ok) throw new Error(`create-material ${body.id}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  for (const def of STARTER_MATERIALS) {
    await post(def);
    console.log('starter', def.id);
  }
}
