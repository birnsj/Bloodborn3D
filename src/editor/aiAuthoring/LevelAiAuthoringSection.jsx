/**
 * Level Details AI Authoring strip (kept out of DetailsPanel.jsx for size budget).
 */
import { AiAuthoringPanel } from './AiAuthoringPanel.jsx';
import { buildLevelAiMessages, parseAndValidateLevelAi } from './levelAiPrompt.js';
import { applyLevelAiCommandPlan } from './levelAiApply.js';

/**
 * @param {{
 *   disabled: boolean,
 *   world: object,
 *   selectedActorIds: string[],
 *   materials: { id: string }[],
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
      buildMessages={({ prompt, refine, contextSnapshot }) => buildLevelAiMessages({
        prompt,
        refine,
        selectionSummary: contextSnapshot,
      })}
      parseAndValidate={(raw) => parseAndValidateLevelAi(raw, {
        allowedActorIds: selectedActorIds,
      })}
      onApply={(plan) => {
        if (!executeCommand || !world) return;
        applyLevelAiCommandPlan({ world, plan, executeCommand });
      }}
    />
  );
}
