/**
 * Level Details AI Authoring strip (kept out of DetailsPanel.jsx for size budget).
 */
import { useMemo, useState } from 'react';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { AiAuthoringPanel } from './AiAuthoringPanel.jsx';
import { buildLevelAiMessages, parseAndValidateLevelAi } from './levelAiPrompt.js';
import { applyLevelAiCommandPlan } from './levelAiApply.js';
import { pinLevelAiChosenMaterial } from './aiAuthoringChosenAsset.js';

/**
 * @param {{
 *   disabled: boolean,
 *   world: object,
 *   selectedActorIds: string[],
 *   materials: { id: string, name?: string, kind?: string }[],
 *   executeCommand: Function,
 * }} props
 */
export function LevelAiAuthoringSection({
  disabled,
  world,
  selectedActorIds,
  materials,
  executeCommand,
}) {
  const [materialId, setMaterialId] = useState('');
  const materialAssets = useMemo(
    () => (materials || []).map((entry) => toCatalogAsset(entry) || entry).filter((entry) => entry?.id),
    [materials],
  );

  return (
    <AiAuthoringPanel
      domainId="level"
      storageKey="details.level.aiAuthoring"
      disabled={disabled}
      contextSnapshot={{
        selectedActorIds,
        actors: selectedActorIds.map((id) => {
          const a = world?.getActor?.(id);
          if (!a) return { id };
          const comps = Array.isArray(a.components)
            ? a.components.map((c) => c.type).filter(Boolean)
            : [];
          return {
            id: a.id,
            name: a.name,
            components: comps,
            visible: a.visible !== false,
            locked: Boolean(a.locked),
          };
        }),
        materialIds: materials.slice(0, 40).map((m) => m.id),
      }}
      assetPicker={{
        label: 'Material',
        assets: materialAssets,
        value: materialId,
        onChange: setMaterialId,
        emptyLabel: 'None',
      }}
      buildMessages={({ prompt, refine, contextSnapshot, chosenAsset }) => buildLevelAiMessages({
        prompt,
        refine,
        selectionSummary: contextSnapshot,
        chosenAsset,
      })}
      parseAndValidate={(raw, ctx) => pinLevelAiChosenMaterial(
        parseAndValidateLevelAi(raw, { allowedActorIds: selectedActorIds }),
        {
          prompt: ctx?.prompt,
          materialId: ctx?.chosenAsset?.id || '',
          actorIds: selectedActorIds,
        },
      )}
      onApply={(plan) => {
        if (!executeCommand || !world) return;
        applyLevelAiCommandPlan({ world, plan, executeCommand });
      }}
    />
  );
}
