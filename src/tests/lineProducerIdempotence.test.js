/**
 * Generating again after an apply must propose nothing new, or every rescan
 * would rename the same assets a little further.
 */
import { describe, expect, it } from 'vitest';
import { generateLineProducerProposals } from '../assets/lineProducerGenerate.js';

const NAMES = ['crate', 'Old Oak Door', 'rifle_47', 'brick-wall-03'];

function rows(names) {
  return names.map((name, index) => ({
    id: `tex_${index}`,
    kind: 'texture',
    name,
    folder: 'Project Content/Textures',
    originalName: '',
    tags: [],
  }));
}

/** Generate, apply the proposals to the rows, and repeat. */
function namesPerPass(rules, passes = 3) {
  let current = rows(NAMES);
  const seen = [];
  for (let pass = 0; pass < passes; pass += 1) {
    const proposals = generateLineProducerProposals(current, rules, { registryAssets: current });
    current = current.map((row) => ({ ...row, name: proposals[row.id].proposedName }));
    seen.push(current.map((row) => row.name));
  }
  return seen;
}

describe('Line Producer proposal stability', () => {
  const cases = [];
  for (const namingFormat of ['preserve', 'title', 'pascal', 'snake']) {
    for (const [prefix, suffix] of [['', ''], ['T_', ''], ['', '_D'], ['T_', '_D']]) {
      for (const enabled of [false, true]) cases.push({ namingFormat, prefix, suffix, enabled });
    }
  }

  it('keeps the number an asset already has when adding a prefix and suffix', () => {
    const [first] = namesPerPass({
      types: {
        texture: {
          enabled: true,
          prefix: 'T_',
          suffix: '_D',
          namingFormat: 'preserve',
          numbering: { enabled: true, pad: 2, start: 1 },
        },
      },
    }, 1);
    expect(first[NAMES.indexOf('rifle_47')]).toBe('T_rifle_D_47');
    expect(first[NAMES.indexOf('crate')]).toBe('T_crate_D_01');
  });

  const single = (name, texture, extra = {}) => generateLineProducerProposals(
    rows([name]),
    { types: { texture: { enabled: true, namingFormat: 'preserve', ...texture } }, ...extra },
    { registryAssets: rows([name]) },
  ).tex_0;

  it('keeps a number wider than the padding instead of adding another', () => {
    const numbering = { enabled: true, pad: 2, start: 1 };
    expect(single('T_Door_2049', { prefix: 'T_', numbering }).proposedName).toBe('T_Door_2049');
    expect(single('Door_2049', { prefix: 'T_', numbering }).proposedName).toBe('T_Door_2049');
    expect(single('Brick_100', { numbering: { enabled: true, pad: 2, start: 100 } }).proposedName)
      .toBe('T_Brick_100');
  });

  it('keeps a date in a name while numbering it', () => {
    const numbering = { enabled: true, pad: 2, start: 1 };
    expect(single('Sky 2026-12-04-05_39', { prefix: 'T_', numbering }).proposedName)
      .toBe('T_Sky 2026-12-04-05_39');
  });

  it.each(['title', 'pascal', 'snake'])('settles generic and mixed-case names after one pass: %s', (namingFormat) => {
    const names = [
      'tex_c483469396d2', 'Tripo-Rig', '3f2b9c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f',
      'iPhone', 'Aluna01 png region', 'BeautyQueen1966 image0',
    ];
    for (const [suffix, enabled] of [['', false], ['_D', true]]) {
      const rules = {
        types: {
          texture: {
            enabled: true, prefix: 'T_', suffix, namingFormat, numbering: { enabled, pad: 2, start: 1 },
          },
        },
      };
      let current = rows(names);
      const seen = [];
      for (let pass = 0; pass < 2; pass += 1) {
        const out = generateLineProducerProposals(current, rules, { registryAssets: current });
        current = current.map((row) => ({ ...row, name: out[row.id].proposedName }));
        seen.push(current.map((row) => row.name));
      }
      expect(seen[1]).toEqual(seen[0]);
    }
  });

  it('keeps flagging a generic name after a prefix is added to it', () => {
    expect(single('T_tex_c483469396d2', { prefix: 'T_' }).needsReview).toBe(true);
  });

  it('does not read the end of a machine id as a sequence number', () => {
    const numbering = { enabled: true, pad: 2, start: 1 };
    for (const id of ['550e8400-e29b-41d4-a716-446655440000', 'tex_123456789012']) {
      expect(single(id, { prefix: 'T_', numbering }).proposedName).toBe(`T_${id}_01`);
    }
  });

  it('keeps the prefix on a name that begins with the same letters', () => {
    const format = { prefix: 'T_', namingFormat: 'snake' };
    expect(single('T Rex', format).proposedName).toBe('T_t_rex');
    expect(single('T_t_rex', format).proposedName).toBe('T_t_rex');
  });

  it('only strips real file extensions from names', () => {
    for (const name of ['Dr.Strange', 'Wall 2.5m', 'rock.wall.albedo']) {
      expect(single(name, { prefix: 'T_' }).proposedName).toBe(`T_${name}`);
    }
    expect(single('crate.png', { prefix: 'T_' }).proposedName).toBe('T_crate');
  });

  it('keeps letters from every language', () => {
    const format = { prefix: 'T_', namingFormat: 'title' };
    expect(single('Café Größe', format).proposedName).toBe('T_Café_Größe');
    expect(single('石の壁', format).proposedName).toBe('T_石の壁');
    expect(single('Дверь', format).proposedName).toBe('T_Дверь');
  });

  it('does not nest the same subfolder again on the next pass', () => {
    let row = rows(['crate'])[0];
    const rules = {
      subfolders: { byKind: true },
      types: { texture: { enabled: true, preserveFolder: false, destinationFolder: '' } },
    };
    const folders = [];
    for (let pass = 0; pass < 3; pass += 1) {
      const proposal = generateLineProducerProposals([row], rules, { registryAssets: [row] }).tex_0;
      row = { ...row, folder: proposal.proposedFolder };
      folders.push(row.folder);
    }
    expect(folders[1]).toBe(folders[0]);
    expect(folders[2]).toBe(folders[0]);
  });

  it.each(cases)('is stable: $namingFormat "$prefix" "$suffix" numbering=$enabled', (option) => {
    const [first, second, third] = namesPerPass({
      types: {
        texture: {
          enabled: true,
          prefix: option.prefix,
          suffix: option.suffix,
          namingFormat: option.namingFormat,
          numbering: { enabled: option.enabled, pad: 2, start: 1 },
        },
      },
    });
    expect(second).toEqual(first);
    expect(third).toEqual(first);
  });
});
