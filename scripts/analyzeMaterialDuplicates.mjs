/**
 * Read-only report of materials that share textures and could be instances of one another.
 * Usage: node scripts/analyzeMaterialDuplicates.mjs
 * Changes nothing. Converting is a per-asset choice in the Material Editor ("Convert to Instance").
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeMaterialDuplicates } from '../src/materials/materialDuplicates.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, 'public/assets');
const registry = JSON.parse(readFileSync(join(assetsDir, 'registry.json'), 'utf8'));

const definitions = [];
for (const entry of registry.assets || []) {
  if (entry.kind !== 'material' || !entry.path) continue;
  try {
    definitions.push(JSON.parse(readFileSync(join(assetsDir, entry.path), 'utf8')));
  } catch {
    console.warn(`skipped unreadable material ${entry.id}`);
  }
}

const report = analyzeMaterialDuplicates(definitions);
if (!report.length) {
  console.log('No standalone materials share the same textures.');
} else {
  for (const group of report) {
    console.log(`\nShared textures: ${group.key}`);
    console.log(`  suggested parent: ${group.parentId}`);
    for (const member of group.members) {
      const diff = member.differences.map((d) => d.key).join(', ') || '(parent)';
      console.log(`  - ${member.id} "${member.name}": differs in ${diff}`);
    }
  }
}
console.log(`\n${report.length} group(s). This report changes nothing.`);
