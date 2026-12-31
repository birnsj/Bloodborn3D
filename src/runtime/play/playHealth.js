/**
 * Play / player runtime Health.
 * Prefab Health is configuration. Current health lives only on this Play session.
 */
import { createDisabledHealthBlock, normalizeHealthBlock } from '../../prefabs/healthPrefab.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';

function clampHealth(value, maximumHealth) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(maximumHealth, Math.max(0, n));
}

function positiveAmount(raw) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function damageBlocked(config) {
  return !config?.enabled || !(config.health > 0);
}

export function createHealthRuntimeState(config) {
  const health = normalizeHealthBlock(config);
  if (!health) return null;
  const currentHealth = clampHealth(health.health, health.health);
  return {
    config: health,
    currentHealth,
    maximumHealth: health.health,
    dead: false,
    deathNotified: false,
    timeSinceDamage: health.regenerationDelay,
  };
}

function snapshot(state) {
  return {
    currentHealth: state.currentHealth,
    maximumHealth: state.maximumHealth,
    dead: state.dead,
  };
}

function emit(listeners, event) {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      /* a listener must not break Play */
    }
  }
}

function noteHealthChange(state, previous, listeners, instanceId) {
  if (state.currentHealth === previous) return;
  emit(listeners, {
    type: 'healthChanged',
    instanceId,
    previous,
    currentHealth: state.currentHealth,
    maximumHealth: state.maximumHealth,
    dead: state.dead,
  });
}

function noteDeath(state, listeners, instanceId) {
  if (!state.dead || state.deathNotified) return;
  state.deathNotified = true;
  emit(listeners, {
    type: 'death',
    instanceId,
    currentHealth: state.currentHealth,
    maximumHealth: state.maximumHealth,
    dead: true,
  });
}

export function applyHealthDamage(state, amount, listeners = [], instanceId = null) {
  if (!state || state.dead) return snapshot(state);
  const requested = positiveAmount(amount);
  if (!requested) return snapshot(state);
  const applied = (state.config.invulnerable || damageBlocked(state.config)) ? 0 : requested;
  emit(listeners, {
    type: 'damage',
    instanceId,
    amount: requested,
    applied,
    currentHealth: state.currentHealth,
    maximumHealth: state.maximumHealth,
    dead: state.dead,
  });
  if (!applied) return snapshot(state);
  const previous = state.currentHealth;
  state.currentHealth = clampHealth(previous - applied, state.maximumHealth);
  state.dead = state.currentHealth <= 0;
  state.timeSinceDamage = 0;
  noteHealthChange(state, previous, listeners, instanceId);
  noteDeath(state, listeners, instanceId);
  return snapshot(state);
}

export function applyHealthHeal(state, amount, listeners = [], instanceId = null) {
  if (!state || state.dead) return snapshot(state);
  const requested = positiveAmount(amount);
  if (!requested) return snapshot(state);
  const previous = state.currentHealth;
  state.currentHealth = clampHealth(previous + requested, state.maximumHealth);
  noteHealthChange(state, previous, listeners, instanceId);
  return snapshot(state);
}

export function tickHealthRuntime(state, dt, listeners = [], instanceId = null) {
  if (!state || state.dead) return snapshot(state);
  const step = Number(dt);
  if (!Number.isFinite(step) || step <= 0) return snapshot(state);
  state.timeSinceDamage += step;
  if (!state.config.regenerationEnabled) return snapshot(state);
  if (state.timeSinceDamage <= state.config.regenerationDelay) return snapshot(state);
  if (state.currentHealth >= state.maximumHealth) return snapshot(state);
  const regenTime = Math.min(step, state.timeSinceDamage - state.config.regenerationDelay);
  if (regenTime <= 0) return snapshot(state);
  const previous = state.currentHealth;
  state.currentHealth = clampHealth(
    previous + state.config.regenerationRate * regenTime,
    state.maximumHealth,
  );
  noteHealthChange(state, previous, listeners, instanceId);
  return snapshot(state);
}

export function resetHealthRuntime(state) {
  if (!state) return null;
  const next = createHealthRuntimeState(state.config);
  state.currentHealth = next.currentHealth;
  state.maximumHealth = next.maximumHealth;
  state.dead = next.dead;
  state.deathNotified = next.deathNotified;
  state.timeSinceDamage = next.timeSinceDamage;
  return snapshot(state);
}

export function listPlayHealthInstances(world) {
  const byInstance = new Map();
  for (const actor of world?.actors || []) {
    const instanceId = actor?.prefab?.instanceId;
    const prefabId = actor?.prefab?.prefabId;
    if (!instanceId || !prefabId) continue;
    const current = byInstance.get(instanceId);
    if (!current) {
      byInstance.set(instanceId, {
        instanceId: String(instanceId),
        prefabId: String(prefabId),
        actorId: actor.id,
        isRoot: Boolean(actor.prefab.isRoot),
      });
      continue;
    }
    if (actor.prefab.isRoot && !current.isRoot) {
      current.actorId = actor.id;
      current.isRoot = true;
    }
  }
  return [...byInstance.values()];
}

export async function resolvePlayHealthConfig(prefabId, getPrefabDefinition) {
  if (!prefabId || typeof getPrefabDefinition !== 'function') return null;
  const raw = await getPrefabDefinition(prefabId);
  if (!raw) return null;
  if (!raw.parentId) return normalizeHealthBlock(raw.health) || createDisabledHealthBlock();
  const parent = await getPrefabDefinition(raw.parentId);
  const resolved = resolvePrefabInstance(raw, parent).definition;
  return normalizeHealthBlock(resolved?.health) || createDisabledHealthBlock();
}

export function createPlayHealth() {
  /** @type {Map<string, { instanceId: string, prefabId: string, actorId: string, state: object }>} */
  const instances = new Map();
  const actorToInstance = new Map();
  const listeners = new Set();
  let ready = false;
  /** @type {Array<() => void>} */
  let readyWaiters = [];

  function notifyReady() {
    ready = true;
    const waiters = readyWaiters;
    readyWaiters = [];
    for (const resolve of waiters) resolve();
  }

  function keyFor(id) {
    if (!id) return null;
    if (instances.has(id)) return id;
    return actorToInstance.get(id) || null;
  }

  function read(id) {
    const key = keyFor(id);
    const row = key ? instances.get(key) : null;
    if (!row) return null;
    return {
      instanceId: row.instanceId,
      prefabId: row.prefabId,
      actorId: row.actorId,
      ...snapshot(row.state),
    };
  }

  return {
    isReady() {
      return ready;
    },
    whenReady() {
      if (ready) return Promise.resolve();
      return new Promise((resolve) => {
        readyWaiters.push(resolve);
      });
    },
    async start(world, getPrefabDefinition) {
      ready = false;
      instances.clear();
      actorToInstance.clear();
      try {
        const listed = listPlayHealthInstances(world);
        for (const actor of world?.actors || []) {
          if (actor?.prefab?.instanceId) {
            actorToInstance.set(actor.id, String(actor.prefab.instanceId));
          }
        }
        for (const row of listed) {
          try {
            const config = await resolvePlayHealthConfig(row.prefabId, getPrefabDefinition);
            const state = createHealthRuntimeState(config);
            if (!state) continue;
            instances.set(row.instanceId, { ...row, state });
          } catch {
            /* A missing or invalid prefab leaves that instance without Health. */
          }
        }
      } finally {
        notifyReady();
      }
    },
    update(dt) {
      for (const row of instances.values()) {
        tickHealthRuntime(row.state, dt, listeners, row.instanceId);
      }
    },
    get(id) {
      return read(id);
    },
    damage(id, amount) {
      const key = keyFor(id);
      const row = key ? instances.get(key) : null;
      if (!row) return null;
      applyHealthDamage(row.state, amount, listeners, row.instanceId);
      return read(key);
    },
    heal(id, amount) {
      const key = keyFor(id);
      const row = key ? instances.get(key) : null;
      if (!row) return null;
      applyHealthHeal(row.state, amount, listeners, row.instanceId);
      return read(key);
    },
    reset() {
      for (const row of instances.values()) resetHealthRuntime(row.state);
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      instances.clear();
      actorToInstance.clear();
      listeners.clear();
      notifyReady();
    },
  };
}
