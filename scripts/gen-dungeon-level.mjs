/**
 * Writes Project Content/Levels/dungeon.json from dungeonMapFactory and
 * registers it in public/assets/registry.json (idempotent).
 *
 *   node scripts/gen-dungeon-level.mjs
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDungeonLevelData } from '../src/editor/dungeonMapFactory.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVEL_REL = 'Project Content/Levels/dungeon.json';
const LEVEL_PATH = join(root, 'public', 'assets', LEVEL_REL);
const REGISTRY_PATH = join(root, 'public', 'assets', 'registry.json');

const level = createDungeonLevelData({ name: 'Dungeon' });
mkdirSync(dirname(LEVEL_PATH), { recursive: true });
writeFileSync(LEVEL_PATH, `${JSON.stringify(level, null, 2)}\n`, 'utf8');
console.log(`Wrote ${LEVEL_REL} (${level.actors?.length ?? 0} actors)`);

const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const now = Date.now();
const entry = {
  id: 'level_dungeon',
  kind: 'level',
  name: 'dungeon',
  folder: 'Project Content/Levels',
  path: LEVEL_REL.replace(/\\/g, '/'),
  originalName: 'dungeon.json',
  tags: ['level'],
  meta: { levelFile: 'dungeon.json' },
  createdAt: now,
  updatedAt: now,
};

const assets = Array.isArray(registry.assets) ? registry.assets : [];
const idx = assets.findIndex((a) => a.id === 'level_dungeon' || a.path === entry.path);
if (idx >= 0) {
  entry.createdAt = assets[idx].createdAt ?? now;
  assets[idx] = { ...assets[idx], ...entry, updatedAt: now };
  console.log('Updated registry entry level_dungeon');
} else {
  // Keep Project Content levels clustered: insert after subractive / before test-room if present.
  const after = assets.findIndex((a) => a.id === 'level_subractive');
  if (after >= 0) assets.splice(after + 1, 0, entry);
  else assets.push(entry);
  registry.assets = assets;
  console.log('Added registry entry level_dungeon');
}

writeFileSync(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
console.log('Registry saved');
