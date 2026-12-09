/**
 * Animation: Meshy Auto-rig a target character's mesh so Text-to-Motion gets a real
 * meshyRigTaskId (needed for Tripo / other characters that only have a skinned GLB).
 */
import { MESHY_RIG_CREDITS, summarizeRiggingSettings } from '../../providers/meshy/meshyRigging.js';
import { updateCharacter } from '../../io/charactersClient.js';
import {
  approveMeshyRigging,
  createMeshyRigEstimate,
  importMeshyMesh,
  pollMeshyJob,
} from '../../io/meshyClient.js';

/**
 * @param {{
 *   character: { id: string, name?: string, heightMeters?: number|null },
 *   meshAsset: { path?: string, folder?: string|null, name?: string },
 *   confirm: (message: string, options?: object) => Promise<boolean>,
 *   onStatus?: (message: string|null) => void,
 * }} opts
 * @returns {Promise<{ character: object, asset: object, job: object }>}
 */
export async function meshyAutoRigForCharacter({
  character,
  meshAsset,
  confirm,
  onStatus = null,
} = {}) {
  if (!character?.id) {
    const err = new Error('Select a target character first');
    err.code = 'NO_CHARACTER';
    throw err;
  }
  const glbPath = String(meshAsset?.path || '').trim();
  if (!glbPath.toLowerCase().endsWith('.glb')) {
    const err = new Error('Target mesh must be a .glb file to Meshy Auto-rig');
    err.code = 'INVALID_MESH';
    throw err;
  }

  const heightMeters = Number(character.heightMeters) > 0.1
    ? Number(character.heightMeters)
    : 1.7;
  const settings = {
    model_url: glbPath,
    height_meters: heightMeters,
    animation_type: 'biped',
  };

  onStatus?.('Estimating Meshy Auto-rig…');
  const estimate = await createMeshyRigEstimate({ settings });
  const credits = estimate.credits ?? MESHY_RIG_CREDITS;
  const summary = summarizeRiggingSettings(settings);
  const ok = await confirm(
    `Spend approximately ${credits} Meshy credits on Auto-rig for “${character.name || 'character'}”?\n\n`
    + `${summary}\n\n`
    + 'Creates a Meshy rig task id for Text-to-Motion, imports the rigged mesh, '
    + 'and updates this character (mesh + meshyRigTaskId).',
    {
      title: 'Approve Meshy Auto-rig',
      confirmLabel: 'Auto-rig',
      tone: 'warning',
    },
  );
  if (!ok) {
    onStatus?.(null);
    return null;
  }

  onStatus?.('Submitting Meshy Auto-rig…');
  const submitted = await approveMeshyRigging({
    estimateId: estimate.estimateId,
    confirmSpend: true,
  });

  onStatus?.('Meshy Auto-rig running…');
  const started = Date.now();
  const maxMs = 60 * 60 * 1000;
  let delay = 5000;
  let job = null;
  while (Date.now() - started < maxMs) {
    const result = await pollMeshyJob(submitted.jobId);
    job = result.job;
    if (job?.phase === 'succeeded' || job?.phase === 'failed' || job?.phase === 'discarded') {
      break;
    }
    delay = Math.max(2000, Number(result.retryAfterSec) * 1000 || delay);
    await new Promise((r) => setTimeout(r, delay));
  }
  if (!job || job.phase !== 'succeeded') {
    const err = new Error(
      job?.error
      || (job?.phase === 'failed'
        ? 'Meshy Auto-rig failed'
        : 'Timed out waiting for Meshy Auto-rig — recover the task later with the task ID'),
    );
    err.code = job?.code || (job?.phase === 'failed' ? 'RIG_FAILED' : 'POLL_TIMEOUT');
    throw err;
  }

  const taskId = String(job.taskId || '').trim();
  if (!taskId) {
    const err = new Error('Meshy Auto-rig finished but returned no task id');
    err.code = 'NO_TASK_ID';
    throw err;
  }

  onStatus?.('Importing Meshy-rigged mesh…');
  const imported = await importMeshyMesh({
    jobId: job.jobId,
    name: `${character.name || 'Character'} Meshy Rig`,
    folder: meshAsset.folder || null,
    character: true,
    heightMeters,
  });
  const asset = imported?.asset;
  if (!asset?.id) {
    const err = new Error('Meshy Auto-rig import did not return a mesh asset');
    err.code = 'IMPORT_FAILED';
    throw err;
  }

  onStatus?.('Updating character…');
  const updated = await updateCharacter({
    id: character.id,
    meshAssetId: asset.id,
    meshyRigTaskId: taskId,
    heightMeters,
  });

  onStatus?.(`Meshy Auto-rig ready — task ${taskId.slice(0, 8)}…`);
  return {
    character: updated.character || updated,
    asset,
    job,
  };
}
