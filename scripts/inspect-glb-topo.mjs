import fs from 'node:fs';
import path from 'node:path';

function inspect(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'glTF') return { file, error: 'not glb' };
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  let tris = 0;
  let verts = 0;
  const modes = new Set();
  let jointPrims = 0;
  for (const m of json.meshes || []) {
    for (const p of m.primitives || []) {
      modes.add(p.mode ?? 4);
      const pos = json.accessors?.[p.attributes?.POSITION];
      if (pos) verts += pos.count;
      const acc = p.indices != null ? json.accessors?.[p.indices] : null;
      if (acc) {
        const c = acc.count;
        if ((p.mode ?? 4) === 4) tris += c / 3;
        else tris += c;
      }
      if (p.attributes?.JOINTS_0) jointPrims += 1;
    }
  }
  return {
    file: path.basename(file),
    bytes: buf.length,
    meshes: (json.meshes || []).length,
    verts,
    tris: Math.round(tris),
    modes: [...modes],
    skins: (json.skins || []).length,
    anims: (json.animations || []).length,
    jointPrims,
    materials: (json.materials || []).length,
    images: (json.images || []).length,
  };
}

const targets = process.argv.slice(2);
const files = targets.length
  ? targets
  : fs.readdirSync('public/assets/meshes')
    .filter((f) => f.endsWith('.glb'))
    .map((f) => path.join('public/assets/meshes', f))
    .filter((f) => fs.statSync(f).size > 100_000);

for (const f of files) {
  console.log(JSON.stringify(inspect(f)));
}
