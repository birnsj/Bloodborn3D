import { useEffect, useMemo, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { listCharacters } from '../../io/charactersClient.js';
import { listAnimations } from '../../io/animationsClient.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

/**
 * Details → NPC Character: bind a Characters doc + optional loop clip for Play.
 */
export function NpcCharacterDetailsSection({
  npc,
  actorId = null,
  disabled = false,
  materials = [],
  updateSelectedNpcCharacter,
  storageKey = 'details.npcCharacter',
}) {
  const [characterChoices, setCharacterChoices] = useState([]);
  const [animationChoices, setAnimationChoices] = useState([]);
  const active = Boolean(actorId && npc);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    void listCharacters()
      .then((result) => {
        if (!cancelled) setCharacterChoices(result?.index?.characters || []);
      })
      .catch(() => {
        if (!cancelled) setCharacterChoices([]);
      });
    return () => { cancelled = true; };
  }, [active, actorId]);

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    void listAnimations()
      .then((result) => {
        if (!cancelled) setAnimationChoices(result?.index?.animations || []);
      })
      .catch(() => {
        if (!cancelled) setAnimationChoices([]);
      });
    return () => { cancelled = true; };
  }, [active, actorId]);

  const clipsForCharacter = useMemo(() => {
    const cid = npc?.characterId || null;
    const all = active ? (animationChoices || []) : [];
    if (!cid) return all;
    return all.filter((a) => !a.characterId || a.characterId === cid);
  }, [active, animationChoices, npc?.characterId]);

  if (!npc) return null;

  const characters = active ? characterChoices : [];

  return (
    <Collapsible title="NPC Character" storageKey={storageKey} defaultOpen>
      <label className="bb-field" {...helpProps('details.npcCharacter.character')}>
        <span className="bb-field__label">Character</span>
        <AssetSelect
          disabled={disabled}
          value={npc.characterId || ''}
          assets={characters.map((c) => ({ ...c, kind: 'character' }))}
          leading={[{ value: '', label: 'None' }]}
          onChange={(id) => updateSelectedNpcCharacter?.({
            characterId: id || null,
          })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.npcCharacter.animation')}>
        <span className="bb-field__label">Animation</span>
        <AssetSelect
          disabled={disabled || !npc.characterId}
          value={npc.animationId || ''}
          assets={clipsForCharacter.map((a) => ({ ...a, kind: 'animation' }))}
          leading={[{ value: '', label: 'Character default / bind pose' }]}
          onChange={(id) => updateSelectedNpcCharacter?.({
            animationId: id || null,
          })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.npcCharacter.material')}>
        <span className="bb-field__label">Material</span>
        <AssetSelect
          disabled={disabled}
          value={npc.materialId || ''}
          assets={materials}
          leading={[{ value: '', label: 'Default enemy material' }]}
          onChange={(id) => updateSelectedNpcCharacter?.({
            materialId: id || null,
          })}
        />
      </label>
      <label className="bb-field bb-field--row" {...helpProps('details.npcCharacter.loop')}>
        <input
          type="checkbox"
          disabled={disabled}
          checked={npc.loop !== false}
          onChange={(e) => updateSelectedNpcCharacter?.({ loop: e.target.checked })}
        />
        <span className="bb-field__label">Loop clip in Play</span>
      </label>
      <p className="bb-muted">
        Place from Actors → NPC Character. In Play, the body loops the clip until shot
        into ragdoll (crosshair + Force).
      </p>
    </Collapsible>
  );
}
