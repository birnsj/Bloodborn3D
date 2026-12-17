import { useEffect, useMemo, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { listCharacters } from '../../io/charactersClient.js';
import { listAnimations } from '../../io/animationsClient.js';

/**
 * Details → NPC Character: bind a Characters doc + optional loop clip for Play.
 */
export function NpcCharacterDetailsSection({
  npc,
  actorId = null,
  disabled = false,
  updateSelectedNpcCharacter,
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
    <Collapsible title="NPC Character" storageKey="details.npcCharacter" defaultOpen>
      <label className="bb-field" {...helpProps('details.npcCharacter.character')}>
        <span className="bb-field__label">Character</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={npc.characterId || ''}
          onChange={(e) => updateSelectedNpcCharacter?.({
            characterId: e.target.value || null,
          })}
        >
          <option value="">None</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>{c.name || c.id}</option>
          ))}
        </select>
      </label>
      <label className="bb-field" {...helpProps('details.npcCharacter.animation')}>
        <span className="bb-field__label">Animation</span>
        <select
          className="bb-select"
          disabled={disabled || !npc.characterId}
          value={npc.animationId || ''}
          onChange={(e) => updateSelectedNpcCharacter?.({
            animationId: e.target.value || null,
          })}
        >
          <option value="">Character default / bind pose</option>
          {clipsForCharacter.map((a) => (
            <option key={a.id} value={a.id}>{a.name || a.id}</option>
          ))}
        </select>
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
