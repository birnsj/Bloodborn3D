/**
 * Apply a validated level AI command plan through HistoryStack command classes only.
 */
import {
  CompositeCommand,
  RenameActorCommand,
  SetActorFlagsCommand,
  SetBrushMaterialCommand,
  SetTransformsCommand,
  SetParticleEmitterPropertiesCommand,
  SetStaticMeshPropertiesCommand,
  SetLightPropertiesCommand,
} from '../history/commands.js';

/**
 * @param {object} args
 * @param {import('../../core/World.js').World} args.world
 * @param {{ ops: object[] }} args.plan
 * @param {(cmd: object, opts?: object) => void} args.executeCommand
 * @returns {{ applied: number, skipped: number, errors: string[] }}
 */
export function applyLevelAiCommandPlan({ world, plan, executeCommand }) {
  const ops = Array.isArray(plan?.ops) ? plan.ops : [];
  const commands = [];
  const errors = [];
  let skipped = 0;

  for (const op of ops) {
    const actor = world?.getActor?.(op.actorId);
    if (!actor) {
      skipped += 1;
      errors.push(`Unknown actor ${op.actorId}`);
      continue;
    }
    try {
      if (op.op === 'rename') {
        commands.push(new RenameActorCommand({
          world,
          actorId: op.actorId,
          before: actor.name,
          after: op.name,
        }));
        continue;
      }
      if (op.op === 'setTransform') {
        const before = actor.transform.toJSON
          ? actor.transform.toJSON()
          : structuredClone(actor.transform);
        const after = structuredClone(before);
        if (op.position) after.position = { ...after.position, ...op.position };
        if (op.rotation) after.rotation = { ...after.rotation, ...op.rotation };
        if (op.scale) after.scale = { ...after.scale, ...op.scale };
        commands.push(new SetTransformsCommand({
          world,
          label: 'AI transform',
          changes: [{ actorId: op.actorId, before, after }],
        }));
        continue;
      }
      if (op.op === 'setFlags') {
        const before = {
          visible: actor.visible !== false,
          locked: Boolean(actor.locked),
        };
        const after = { ...before };
        if (typeof op.visible === 'boolean') after.visible = op.visible;
        if (typeof op.locked === 'boolean') after.locked = op.locked;
        commands.push(new SetActorFlagsCommand({
          world,
          actorId: op.actorId,
          before,
          after,
          label: 'AI flags',
        }));
        continue;
      }
      if (op.op === 'setBrushMaterial') {
        const brush = actor.getComponent?.('Brush');
        if (!brush) {
          skipped += 1;
          continue;
        }
        commands.push(new SetBrushMaterialCommand({
          world,
          actorId: op.actorId,
          before: { materialId: brush.materialId ?? null },
          after: { materialId: op.materialId ?? null },
        }));
        continue;
      }
      if (op.op === 'setStaticMeshAsset') {
        const mesh = actor.getComponent?.('StaticMesh');
        if (!mesh) {
          skipped += 1;
          continue;
        }
        commands.push(new SetStaticMeshPropertiesCommand({
          world,
          actorId: op.actorId,
          before: { meshAssetId: mesh.meshAssetId ?? null },
          after: { meshAssetId: op.meshAssetId },
        }));
        continue;
      }
      if (op.op === 'setParticleAsset') {
        const pe = actor.getComponent?.('ParticleEmitter');
        if (!pe) {
          skipped += 1;
          continue;
        }
        commands.push(new SetParticleEmitterPropertiesCommand({
          world,
          actorId: op.actorId,
          before: { particleAssetId: pe.particleAssetId ?? null },
          after: { particleAssetId: op.particleAssetId },
        }));
        continue;
      }
      if (op.op === 'setComponentNumber') {
        const comp = actor.getComponent?.(op.component);
        if (!comp || !(op.property in comp)) {
          skipped += 1;
          continue;
        }
        const before = { [op.property]: comp[op.property] };
        const after = { [op.property]: op.value };
        if (op.component === 'Light' || op.component === 'PointLight' || op.component === 'SpotLight'
          || op.component === 'DirectionalLight') {
          commands.push(new SetLightPropertiesCommand({
            world,
            actorId: op.actorId,
            before,
            after,
          }));
        } else if (op.component === 'ParticleEmitter') {
          commands.push(new SetParticleEmitterPropertiesCommand({
            world,
            actorId: op.actorId,
            before,
            after,
          }));
        } else {
          skipped += 1;
        }
        continue;
      }
      skipped += 1;
    } catch (err) {
      skipped += 1;
      errors.push(String(err?.message || err));
    }
  }

  if (!commands.length) {
    return { applied: 0, skipped, errors: errors.length ? errors : ['Nothing to apply'] };
  }

  const cmd = commands.length === 1
    ? commands[0]
    : new CompositeCommand({ commands, label: 'AI Authoring' });
  executeCommand(cmd);
  return { applied: commands.length, skipped, errors };
}
