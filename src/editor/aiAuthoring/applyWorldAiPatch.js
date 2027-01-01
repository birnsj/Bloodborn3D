/**
 * Apply a validated World Settings AI patch as one undo step.
 * Reuses the same SetWorld* commands and merge paths as the panel controls.
 */

import {
  CompositeCommand,
  SetWorldAmbientCommand,
  SetWorldPlayCommand,
  SetWorldPostProcessingCommand,
  SetWorldRendererCommand,
  SetWorldSceneCommand,
} from '../history/commands.js';
import { formatWorldAiStatus, planWorldAiApply } from './worldAiPrompt.js';

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * @param {{
 *   world: object,
 *   patch: object,
 *   executeCommand: Function,
 *   sceneView?: object|null,
 *   refine?: boolean,
 * }} args
 * @returns {string} status line for the AI Authoring panel
 */
export function applyWorldAiPatch({
  world,
  patch,
  executeCommand,
  sceneView = null,
  refine = false,
} = {}) {
  const unsupported = Array.isArray(patch?.unsupported) ? patch.unsupported : [];
  if (!world || typeof executeCommand !== 'function') {
    return formatWorldAiStatus({ changed: false, unsupported, refine });
  }

  const { before, after } = planWorldAiApply(world, patch || {});
  const commands = [];

  if (!same(before.play, after.play)) {
    commands.push(new SetWorldPlayCommand({
      world,
      before: before.play,
      after: after.play,
      label: 'AI world play',
    }));
  }
  if (!same(before.ambient, after.ambient)) {
    commands.push(new SetWorldAmbientCommand({
      world,
      before: before.ambient,
      after: after.ambient,
      label: 'AI world ambient',
      onApply: (ambient) => sceneView?.applyWorldAmbient?.(ambient),
    }));
  }
  if (!same(before.scene, after.scene)) {
    commands.push(new SetWorldSceneCommand({
      world,
      before: before.scene,
      after: after.scene,
      label: 'AI world scene',
      onApply: (scene) => sceneView?.applyWorldScene?.(scene),
    }));
  }
  if (!same(before.renderer, after.renderer)) {
    commands.push(new SetWorldRendererCommand({
      world,
      before: before.renderer,
      after: after.renderer,
      label: 'AI world renderer',
      onApply: (renderer) => sceneView?.applyWorldRenderer?.(renderer),
    }));
  }
  if (!same(before.post, after.post)) {
    commands.push(new SetWorldPostProcessingCommand({
      world,
      before: before.post,
      after: after.post,
      label: 'AI world post-processing',
      onApply: (settings) => sceneView?.applyPostProcessing?.(settings),
    }));
  }

  if (!commands.length) {
    return formatWorldAiStatus({ changed: false, unsupported, refine });
  }

  executeCommand(
    commands.length === 1
      ? commands[0]
      : new CompositeCommand({ commands, label: 'AI world settings' }),
  );
  return formatWorldAiStatus({ changed: true, unsupported, refine });
}
