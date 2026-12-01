import { useEffect, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { listCharacters } from '../../io/charactersClient.js';

/**
 * Details → Player Spawn: bind a Characters-library character for Play.
 */
export function PlayerSpawnDetailsSection({
  spawn,
  actorId = null,
  disabled = false,
  updateSelectedPlayerSpawn,
}) {
  const [characterChoices, setCharacterChoices] = useState([]);

  useEffect(() => {
    if (!actorId || !spawn) {
      setCharacterChoices([]);
      return undefined;
    }
    let cancelled = false;
    void listCharacters()
      .then((result) => {
        if (!cancelled) setCharacterChoices(result?.index?.characters || []);
      })
      .catch(() => {
        if (!cancelled) setCharacterChoices([]);
      });
    return () => { cancelled = true; };
  }, [actorId, spawn]);

  if (!spawn) return null;

  return (
    <Collapsible title="Player Spawn" storageKey="details.spawn">
      <label className="bb-field" {...helpProps('details.playerSpawn.character')}>
        <span className="bb-field__label">Character</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={spawn.characterId || ''}
          onChange={(e) => updateSelectedPlayerSpawn?.({
            characterId: e.target.value || null,
          })}
        >
          <option value="">Level Play / Camera defaults</option>
          {characterChoices.map((c) => (
            <option key={c.id} value={c.id}>{c.name || c.id}</option>
          ))}
        </select>
      </label>
      <p className="bb-muted">
        Legacy eye height {spawn.eyeHeight} · move speed {spawn.moveSpeed}
        {spawn.characterId ? ' (overridden by Character play when set)' : ''}
      </p>
    </Collapsible>
  );
}
