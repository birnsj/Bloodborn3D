import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { getWorldTransform, setWorldTransform } from '../core/hierarchy.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import {
  createPrefabInstance,
  listOverrides,
  prefabInstanceForDisk,
  resetOverride,
  resolvePrefabInstance,
} from '../prefabs/prefabInstance.js';
import { diffPrefabActors, prefabOverrideLabel } from '../prefabs/prefabActorOverrides.js';
import {
  captureOverrideFromActor,
  instantiatePrefab,
  syncPrefabInstances,
} from '../prefabs/prefabOps.js';
import { planPrefabSourceUpdate } from '../prefabs/prefabUpdateSource.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { buildPrefabEditorSaveDefinition } from '../editor/prefabs/prefabEditorDraft.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';
import { ReplaceActorsCommand } from '../editor/history/commands.js';

const ZERO = { x: 0, y: 0, z: 0 };
const ONE = { x: 1, y: 1, z: 1 };

const xform = (position = ZERO, rotation = ZERO, scale = ONE) => ({
  position: { ...position }, rotation: { ...rotation }, scale: { ...scale },
});

const part = (id, parentId = null, transform = xform(), components = []) => ({
  id, name: id, parentId, transform, components,
});

const npc = (characterId) => ({
  id: 'cmp_npc', type: 'NpcCharacter', characterId, animationId: null, loop: true,
});

function standalone(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_parent',
    name: 'Parent',
    actors: [
      part('tpl_body', null, xform(), [npc('char_parent')]),
      part('tpl_hat', 'tpl_body', xform({ x: 0, y: 100, z: 0 })),
    ],
    rootTemplateIds: ['tpl_body'],
    ...partial,
  });
}

const twoRoots = (rotation = ZERO) => standalone({
  actors: [
    part('tpl_a', null, xform(ZERO, rotation)),
    part('tpl_b', null, xform({ x: 100, y: 0, z: 0 })),
  ],
  rootTemplateIds: ['tpl_a', 'tpl_b'],
});

/** Load a child in the Prefab Editor's own map, change it, and build what Save would write. */
function editorSave(raw, parent, change = () => {}) {
  const { definition: effective } = resolvePrefabInstance(raw, parent);
  const session = createOwnedMapSession();
  const world = session.loadActors(effective.actors, effective.name, effective.sockets);
  change(world);
  return buildPrefabEditorSaveDefinition({
    raw,
    effective,
    world,
    name: raw.name,
    weapon: effective.weapon,
    health: effective.health,
    player: effective.player,
    enemy: effective.enemy,
    sockets: effective.sockets,
    parentId: raw.parentId,
    parentDef: parent,
  });
}

const actorKeys = (def) => Object.keys(def.overrides).filter((k) => /^actor(Add|Remove)?\./.test(k));

const reload = (def, parent) => normalizePrefabDefinition(
  JSON.parse(JSON.stringify(prefabInstanceForDisk(def, parent))),
);

const child = (parent, overrides = {}) => createPrefabInstance(parent, {
  id: 'prefab_child', name: 'Child', overrides,
});

const canonical = (actors) => actors.map((a) => {
  const json = Actor.fromJSON(structuredClone(a), createComponentFromJSON).toJSON();
  delete json.authoringLayerId;
  return json;
});

describe('child prefab inheritance', () => {
  it('stores nothing about actors for an untouched child', () => {
    const parent = standalone();
    expect(actorKeys(editorSave(child(parent), parent))).toEqual([]);
  });

  it('stores only the changed field and keeps inheriting everything else', () => {
    const parent = standalone();
    const saved = editorSave(child(parent), parent, (world) => {
      world.getActor('tpl_body').getComponent('NpcCharacter').characterId = 'char_child';
    });
    expect(actorKeys(saved)).toEqual(['actor.tpl_body.component.NpcCharacter.characterId']);

    const changedParent = standalone({
      actors: [
        part('tpl_body', null, xform(), [{ ...npc('char_parent_v2'), loop: false }]),
        part('tpl_hat', 'tpl_body', xform({ x: 0, y: 130, z: 0 })),
        part('tpl_cape', 'tpl_body'),
      ],
    });
    const { definition } = resolvePrefabInstance(reload(saved, parent), changedParent);
    const [body, hat, cape] = definition.actors;
    expect(body.components[0].characterId).toBe('char_child');
    expect(body.components[0].loop).toBe(false);
    expect(hat.transform.position.y).toBe(130);
    expect(cape.id).toBe('tpl_cape');
  });

  it('keeps added and removed parts, and Reset returns one of them', () => {
    const parent = standalone();
    const saved = editorSave(child(parent), parent, (world) => {
      world.removeActor('tpl_hat');
      world.addActor(new Actor({
        id: 'tpl_badge',
        name: 'Badge',
        parentId: 'tpl_body',
        transform: new Transform({ position: { x: 0, y: 50, z: 0 } }),
      }));
    });
    expect(actorKeys(saved).sort()).toEqual(['actorAdd.tpl_badge', 'actorRemove.tpl_hat']);
    const ids = (def) => resolvePrefabInstance(def, parent).definition.actors.map((a) => a.id);
    expect(ids(reload(saved, parent))).toEqual(['tpl_body', 'tpl_badge']);
    expect(ids(resetOverride(saved, 'actorRemove.tpl_hat'))).toEqual(['tpl_body', 'tpl_hat', 'tpl_badge']);
  });

  it('labels override rows with the actor name and lists each change once', () => {
    const parent = standalone();
    const saved = editorSave(child(parent), parent, (world) => {
      world.getActor('tpl_hat').transform.position.y = 120;
    });
    const rows = listOverrides(saved, parent).filter((r) => r.key.startsWith('actor'));
    expect(rows.map((r) => prefabOverrideLabel(r.key, parent.actors))).toEqual(['tpl_hat · position']);
  });

  it('keeps asset ids inside actor overrides visible to the dependency graph', () => {
    const parent = standalone();
    const saved = editorSave(child(parent), parent, (world) => {
      world.getActor('tpl_body').getComponent('NpcCharacter').characterId = 'char_child';
    });
    const refs = extractAssetReferences(saved, { ownerId: saved.id, ownerKind: 'prefab' });
    expect(refs.map((r) => r.targetId)).toContain('char_child');
  });

  it('keeps an untouched child of every shipped prefab free of actor overrides', () => {
    const shipped = shippedPrefabs().filter((def) => !def.parentId && def.actors.length);
    expect(shipped.length).toBeGreaterThan(3);
    for (const parent of shipped) {
      expect(actorKeys(editorSave(child(parent), parent)), parent.name).toEqual([]);
    }
  });

  it('converts a shipped whole-list child on save without changing how it resolves', () => {
    const all = shippedPrefabs();
    const legacy = all.filter((def) => def.parentId && def.overrides.actors);
    expect(legacy.length).toBeGreaterThan(0);
    for (const raw of legacy) {
      const parent = all.find((def) => def.id === raw.parentId);
      const before = resolvePrefabInstance(raw, parent).definition;
      const saved = reload(editorSave(raw, parent), parent);
      expect(saved.overrides.actors, raw.name).toBeUndefined();
      const after = resolvePrefabInstance(saved, parent).definition;
      expect(canonical(after.actors), raw.name).toEqual(canonical(before.actors));
      expect(after.rootTemplateIds.sort()).toEqual(before.rootTemplateIds.sort());
    }
  });

  it('reports no differences between identical actor lists', () => {
    const { actors } = standalone();
    expect(diffPrefabActors(actors, structuredClone(actors))).toEqual({});
  });
});

function shippedPrefabs() {
  const out = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/^prefab_.*\.json$/.test(entry.name)) {
        out.push(normalizePrefabDefinition(JSON.parse(readFileSync(path, 'utf8'))));
      }
    }
  };
  walk('public/assets');
  return out;
}

const byTemplate = (world, instanceId) => Object.fromEntries(
  world.actors
    .filter((a) => a.prefab?.instanceId === instanceId)
    .map((a) => [a.prefab.templateId, a]),
);

const defs = (...list) => (id) => list.find((d) => d.id === id) || null;

/** What the editor does: one undoable swap of the level's actors. */
function runUpdate(world, history, instanceId, options) {
  const plan = planPrefabSourceUpdate(world, instanceId, options);
  if (!plan.ok) return plan;
  const snapshot = () => world.actors.map((a) => a.toJSON());
  const beforeJson = snapshot();
  plan.apply(world);
  syncPrefabInstances(world, plan.definition, { getDefinition: defs(plan.definition) });
  const afterJson = snapshot();
  history.execute(new ReplaceActorsCommand({ world, beforeJson, afterJson }));
  return plan;
}

describe('Update Source', () => {
  const full = () => standalone({
    health: { health: 75 },
    player: {},
    enemy: {},
    sockets: [{ id: 'sock_head', name: 'Head', parentId: 'tpl_body', position: { x: 0, y: 150, z: 0 } }],
    actors: [
      part('tpl_body', null, xform(), [npc('char_parent')]),
      part('tpl_hat', 'sock_head'),
    ],
  });

  it('keeps health, player, enemy, sockets and template ids', () => {
    const source = full();
    const world = new World();
    const { instanceId } = instantiatePrefab(source, world, { position: { x: 500, y: 0, z: 0 } });
    byTemplate(world, instanceId).tpl_body.getComponent('NpcCharacter').characterId = 'char_new';

    const plan = runUpdate(world, new HistoryStack(), instanceId, { raw: source });
    expect(plan.ok).toBe(true);
    const next = plan.definition;
    expect(next.health).toEqual(source.health);
    expect(next.player).toEqual(source.player);
    expect(next.enemy).toEqual(source.enemy);
    expect(next.sockets).toEqual(source.sockets);
    expect(next.actors.map((a) => [a.id, a.parentId])).toEqual([['tpl_body', null], ['tpl_hat', 'sock_head']]);
    expect(next.actors[0].transform.position).toEqual(ZERO);
    expect(next.actors[0].components[0].characterId).toBe('char_new');
    expect(next.nestedPrefabIds).toEqual([]);
  });

  it('updates other instances, adds new parts once, and undoes and redoes', () => {
    const source = standalone();
    const world = new World();
    const first = instantiatePrefab(source, world);
    const second = instantiatePrefab(source, world, { position: { x: 900, y: 0, z: 0 } });
    const body = byTemplate(world, first.instanceId).tpl_body;
    world.addActor(new Actor({
      id: 'actor_badge',
      name: 'Badge',
      parentId: body.id,
      transform: new Transform({ position: { x: 0, y: 40, z: 0 } }),
    }));
    const history = new HistoryStack();
    const count = world.actors.length;

    const plan = runUpdate(world, history, first.instanceId, { raw: source });
    expect(plan.definition.actors).toHaveLength(3);
    expect(world.actors).toHaveLength(count + 1);
    expect(world.getActor('actor_badge').prefab.instanceId).toBe(first.instanceId);
    const other = world.actors.filter((a) => a.prefab?.instanceId === second.instanceId);
    expect(other.map((a) => a.name).sort()).toEqual(['Badge', 'tpl_body', 'tpl_hat']);
    const otherRoot = byTemplate(world, second.instanceId).tpl_body;
    expect(getWorldTransform(otherRoot, world).position.x).toBe(900);

    history.undo();
    expect(world.actors).toHaveLength(count);
    expect(world.getActor('actor_badge').prefab).toBeFalsy();
    history.redo();
    expect(world.actors).toHaveLength(count + 1);
  });

  it('saves a child instance as differences from its parent', () => {
    const parent = standalone({ health: { health: 40 } });
    const raw = child(parent, { 'health.health': 90 });
    const effective = resolvePrefabInstance(raw, parent).definition;
    const world = new World();
    const { instanceId } = instantiatePrefab(effective, world);
    byTemplate(world, instanceId).tpl_hat.transform.position.y = 160;

    const plan = runUpdate(world, new HistoryStack(), instanceId, { raw, parent });
    expect(plan.definition.parentId).toBe(parent.id);
    expect(plan.definition.overrides).toEqual({
      'health.health': 90,
      'actor.tpl_hat.position': { x: 0, y: 160, z: 0 },
    });
  });

  it('keeps authored root rotation and second-root offsets from a turned instance', () => {
    const source = twoRoots({ x: 0, y: 90, z: 0 });
    const world = new World();
    const { instanceId } = instantiatePrefab(source, world, {
      position: { x: 1000, y: 0, z: 0 },
      rotation: { x: 0, y: 90, z: 0 },
    });
    const plan = runUpdate(world, new HistoryStack(), instanceId, { raw: source });
    const [a, b] = plan.definition.actors;
    expect(a.transform.rotation.y).toBeCloseTo(90, 4);
    expect(b.transform.position.x).toBeCloseTo(100, 4);
    expect(b.transform.position.z).toBeCloseTo(0, 4);
    expect(b.transform.rotation.y).toBeCloseTo(0, 4);
  });

  it('allows a nested prefab and rejects a prefab inside itself', () => {
    const lamp = standalone({
      id: 'prefab_lamp', actors: [part('tpl_lamp')], rootTemplateIds: ['tpl_lamp'],
    });
    const source = standalone();
    const world = new World();
    const outer = instantiatePrefab(source, world);
    const body = byTemplate(world, outer.instanceId).tpl_body;
    const inner = instantiatePrefab(lamp, world, { parentId: body.id });

    const ok = planPrefabSourceUpdate(world, outer.instanceId, {
      raw: source, getDefinition: defs(source, lamp),
    });
    expect(ok.ok).toBe(true);
    expect(ok.definition.nestedPrefabIds).toEqual(['prefab_lamp']);

    const again = instantiatePrefab(source, world, { parentId: body.id });
    expect(again.instanceId).not.toBe(inner.instanceId);
    const cycle = planPrefabSourceUpdate(world, outer.instanceId, {
      raw: source, getDefinition: defs(source, lamp),
    });
    expect(cycle).toEqual({ ok: false, error: 'Circular prefab dependency rejected' });
  });
});

describe('prefab placement and sync', () => {
  // Roots here are unparented, so the stored numbers (what Details shows) are world values.
  const worldOf = (world, actor) => actor.transform;

  it('keeps the authored root rotation when placed', () => {
    const world = new World();
    const { instanceId } = instantiatePrefab(twoRoots({ x: 0, y: 90, z: 0 }), world, {
      position: { x: 1000, y: 0, z: 0 },
    });
    const { tpl_a: a, tpl_b: b } = byTemplate(world, instanceId);
    expect(worldOf(world, a).rotation.y).toBeCloseTo(90, 4);
    expect(worldOf(world, b).rotation.y).toBeCloseTo(0, 4);
    expect(worldOf(world, b).position.x).toBeCloseTo(1100, 4);
  });

  it('turns the whole layout by the placement rotation and stays put on sync', () => {
    const source = twoRoots({ x: 0, y: 90, z: 0 });
    const world = new World();
    const { instanceId } = instantiatePrefab(source, world, { rotation: { x: 0, y: 90, z: 0 } });
    const read = () => {
      const { tpl_a: a, tpl_b: b } = byTemplate(world, instanceId);
      return [worldOf(world, a), worldOf(world, b)];
    };
    const [a, b] = read();
    expect(Math.abs(a.rotation.y)).toBeCloseTo(180, 4);
    expect(b.rotation.y).toBeCloseTo(90, 4);
    expect(Math.abs(b.position.z)).toBeCloseTo(100, 4);

    syncPrefabInstances(world, source);
    const [a2, b2] = read();
    expect(Math.abs(a2.rotation.y)).toBeCloseTo(180, 4);
    expect(b2.position.z).toBeCloseTo(b.position.z, 4);
    expect(b2.rotation.y).toBeCloseTo(90, 4);
  });

  it.each(['tpl_a', 'tpl_b'])('keeps an overridden %s root where it is on sync', (moved) => {
    const source = twoRoots();
    const world = new World();
    const { instanceId } = instantiatePrefab(source, world, { position: { x: 1000, y: 0, z: 0 } });
    const actors = byTemplate(world, instanceId);
    setWorldTransform(actors[moved], xform({ x: 2100, y: 0, z: 0 }), world);
    captureOverrideFromActor(actors.tpl_a, actors[moved], source.actors.find((a) => a.id === moved));
    const positions = () => Object.fromEntries(Object.entries(byTemplate(world, instanceId))
      .map(([tid, actor]) => [tid, worldOf(world, actor).position.x]));
    const before = positions();
    syncPrefabInstances(world, source);
    syncPrefabInstances(world, source);
    expect(positions()[moved]).toBe(before[moved]);
    if (moved === 'tpl_b') expect(positions().tpl_a).toBe(before.tpl_a);
  });

  it('keeps each actor on its layer through sync, including new parts', () => {
    const source = standalone();
    const world = new World();
    const { instanceId, actors } = instantiatePrefab(source, world);
    for (const actor of actors) actor.authoringLayerId = 'layer_props';
    const grown = standalone({ actors: [...source.actors, part('tpl_cape', 'tpl_body')] });
    syncPrefabInstances(world, grown);
    expect(Object.values(byTemplate(world, instanceId)).map((a) => a.authoringLayerId))
      .toEqual(['layer_props', 'layer_props', 'layer_props']);
  });
});
