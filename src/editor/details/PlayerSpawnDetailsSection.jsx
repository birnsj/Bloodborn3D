import { useEffect, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { listCharacters } from '../../io/charactersClient.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';

function toPrefabChoice(entry) {
  return {
    id: entry.id,
    name: entry.name || entry.id,
    kind: 'prefab',
    folder: entry.folder,
  };
}

/**
 * Details → Player Spawn: bind a Player prefab and keep the legacy Character assignment.
 */
export function PlayerSpawnDetailsSection({
  spawn,
  actorId = null,
  disabled = false,
  updateSelectedPlayerSpawn,
}) {
  const { registry, getPrefabDefinition } = useAssetBrowser();
  const [characterChoices, setCharacterChoices] = useState([]);
  const [playerPrefabChoices, setPlayerPrefabChoices] = useState([]);

  useEffect(() => {
    if (!actorId || !spawn) {
      setCharacterChoices([]);
      setPlayerPrefabChoices([]);
      return undefined;
    }
    let cancelled = false;
    const entries = listByKind(registry, ASSET_KINDS.prefab);
    void Promise.all([
      listCharacters().then((result) => result?.index?.characters || []).catch(() => []),
      Promise.all(entries.map(async (entry) => {
        const def = await getPrefabDefinition?.(entry.id);
        if (!def) return null;
        let resolved = def;
        if (def.parentId) {
          const parent = await getPrefabDefinition?.(def.parentId);
          resolved = resolvePrefabInstance(def, parent).definition || def;
        }
        return resolved?.player ? toPrefabChoice(entry) : null;
      })).then((rows) => rows.filter(Boolean)).catch(() => []),
    ]).then(([characters, prefabs]) => {
      if (cancelled) return;
      setCharacterChoices(characters);
      setPlayerPrefabChoices(prefabs);
    });
    return () => { cancelled = true; };
  }, [actorId, spawn, registry, getPrefabDefinition]);

  if (!spawn) return null;

  return (
    <Collapsible title="Player Spawn" storageKey="details.spawn">
      <label className="bb-field" {...helpProps('details.playerSpawn.playerPrefab')}>
        <span className="bb-field__label">Player prefab</span>
        <AssetSelect
          disabled={disabled}
          value={spawn.playerPrefabId || ''}
          assets={playerPrefabChoices}
          leading={[{ value: '', label: 'None' }]}
          onChange={(id) => updateSelectedPlayerSpawn?.({
            playerPrefabId: id || null,
          })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.playerSpawn.character')}>
        <span className="bb-field__label">Character</span>
        <AssetSelect
          disabled={disabled}
          value={spawn.characterId || ''}
          assets={characterChoices.map((c) => ({ ...c, kind: 'character' }))}
          leading={[{ value: '', label: 'Level Play / Camera defaults' }]}
          onChange={(id) => updateSelectedPlayerSpawn?.({
            characterId: id || null,
          })}
        />
      </label>
      <p className="bb-muted">
        Legacy eye height {spawn.eyeHeight} · move speed {spawn.moveSpeed}
        {spawn.playerPrefabId
          ? ' (Player prefab sets Controller, Character, Health and starting Weapon)'
          : spawn.characterId ? ' (overridden by Character play when set)' : ''}
      </p>
    </Collapsible>
  );
}
