/**
 * Import RPicster "Godot particle and VFX textures" (CC0 1.0) into Engine Content textures.
 *
 *   node scripts/import-rpicster-vfx-textures.mjs
 *
 * Downloads the transparent (alpha) PNGs from a pinned commit of
 * https://github.com/RPicster/Godot-particle-and-vfx-textures:
 *   - textures/256/alpha: effect_1..4, spotlight_1..8 (single sprites)
 *   - textures/particle_examples/alpha: floaty_32/64/128 (7×7 flipbooks), offset_glow,
 *     random_selection (3×1 sheet)
 * Single-frame sprites go to Engine Content/Textures/Particles (beside the Kenney set); sheets go
 * to Engine Content/Textures/Particles/Flipbooks. Files are tex_particle_rp_*.png; registry
 * entries are upserted. Idempotent on stable ids.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS, 'registry.json');
const SPRITE_FOLDER = 'Engine Content/Textures/Particles';
const FLIPBOOK_FOLDER = 'Engine Content/Textures/Particles/Flipbooks';
/** Earlier imports used one RPicster subfolder; drop it from the registry if present. */
const LEGACY_FOLDER = 'Engine Content/Textures/Particles/RPicster';

const REPO = 'RPicster/Godot-particle-and-vfx-textures';
const COMMIT = '9bb6fe7cc50534e171d2093630f3288773c8c865';
const RAW_BASE = `https://raw.githubusercontent.com/${REPO}/${COMMIT}`;
const LICENSE = `CC0 1.0 RPicster Godot particle and VFX textures (github.com/${REPO})`;

/**
 * `sheet` = texture meta `spriteSheet` (src/assets/spriteSheet.js). Floaty is an animation with no
 * speed given upstream and an empty last cell (48 frames); random_selection is three separate
 * stills (fps 0).
 */
const FLOATY_SHEET = { columns: 7, rows: 7, frameCount: 48 };
const SOURCES = [
  ...[1, 2, 3, 4].map((n) => ({ src: `textures/256/alpha/effect_${n}.png`, stem: `effect_${n}` })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
    src: `textures/256/alpha/spotlight_${n}.png`,
    stem: `spotlight_${n}`,
  })),
  { src: 'textures/particle_examples/alpha/floaty_32.png', stem: 'floaty_32', sheet: FLOATY_SHEET },
  { src: 'textures/particle_examples/alpha/floaty_64.png', stem: 'floaty_64', sheet: FLOATY_SHEET },
  { src: 'textures/particle_examples/alpha/floaty_128.png', stem: 'floaty_128', sheet: FLOATY_SHEET },
  { src: 'textures/particle_examples/alpha/offset_glow.png', stem: 'offset_glow' },
  {
    src: 'textures/particle_examples/alpha/random_selection.png',
    stem: 'random_selection',
    sheet: { columns: 3, rows: 1, fps: 0 },
  },
];

function titleName(stem, sheet) {
  const base = stem
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
  return sheet ? `${base} (${sheet.columns}×${sheet.rows} sheet)` : base;
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function upsertRegistry(entries) {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  if (!Array.isArray(reg.assets)) reg.assets = [];
  if (!Array.isArray(reg.folders)) reg.folders = [];
  reg.folders = reg.folders.filter((f) => f !== LEGACY_FOLDER);
  for (const folder of [SPRITE_FOLDER, FLIPBOOK_FOLDER]) {
    if (!reg.folders.includes(folder)) reg.folders.push(folder);
  }

  const byId = new Map(reg.assets.map((a) => [a.id, a]));
  const now = Date.now();
  let added = 0;
  let updated = 0;

  for (const entry of entries) {
    const prev = byId.get(entry.id);
    if (prev) {
      Object.assign(prev, entry, {
        createdAt: prev.createdAt || now,
        updatedAt: now,
      });
      updated += 1;
    } else {
      reg.assets.push({ ...entry, createdAt: now, updatedAt: now });
      added += 1;
    }
  }

  fs.writeFileSync(REGISTRY_PATH, `${JSON.stringify(reg, null, 2)}\n`, 'utf8');
  return { added, updated, total: entries.length };
}

async function main() {
  const registryEntries = [];

  for (const { src, stem, sheet } of SOURCES) {
    const id = `tex_particle_rp_${stem}`;
    const fileName = `${id}.png`;
    const folder = sheet ? FLIPBOOK_FOLDER : SPRITE_FOLDER;
    const relPath = `${folder}/${fileName}`;
    const outDir = path.join(ASSETS, ...folder.split('/'));
    fs.mkdirSync(outDir, { recursive: true });
    const dest = path.join(outDir, fileName);
    fs.writeFileSync(dest, await download(`${RAW_BASE}/${src}`));
    fs.rmSync(path.join(ASSETS, ...LEGACY_FOLDER.split('/'), fileName), { force: true });
    const bytes = fs.statSync(dest).size;
    registryEntries.push({
      id,
      kind: 'texture',
      name: titleName(stem, sheet),
      folder,
      path: relPath,
      originalName: path.posix.basename(src),
      tags: ['rpicster', 'particle', 'vfx', 'cc0', ...(sheet ? ['flipbook'] : [])],
      meta: {
        format: 'png',
        bytes,
        license: LICENSE,
        source: 'rpicster_godot-particle-and-vfx-textures',
        sourcePath: src,
        sourceCommit: COMMIT,
        ...(sheet ? { spriteSheet: { ...sheet } } : {}),
      },
    });
    console.log('wrote', relPath);
  }

  const legacyDir = path.join(ASSETS, ...LEGACY_FOLDER.split('/'));
  if (fs.existsSync(legacyDir) && fs.readdirSync(legacyDir).length === 0) fs.rmdirSync(legacyDir);

  const result = upsertRegistry(registryEntries);
  console.log(
    `Done: ${result.total} textures (${result.added} added, ${result.updated} updated) → `
    + `${SPRITE_FOLDER} + ${FLIPBOOK_FOLDER}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
