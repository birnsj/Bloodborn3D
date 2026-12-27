import { listCharacters } from '../../io/charactersClient.js';
import { setCharactersSelection } from './charactersUiStore.js';
import { characterIdForMeshAsset } from './skeletalMeshAssets.js';

/**
 * Open Avatars for a skeletal mesh and select the matching character when one exists.
 * @param {{ id?: string, name?: string }|null|undefined} asset
 * @param {{ openCharactersEditor: Function, notify?: Function }} deps
 */
export async function openSkeletalMeshInAvatars(asset, { openCharactersEditor, notify } = {}) {
  openCharactersEditor?.();
  if (!asset?.id) return;
  try {
    const result = await listCharacters();
    const characters = result?.index?.characters || result?.characters || [];
    const characterId = characterIdForMeshAsset(characters, asset.id, asset.name);
    if (!characterId) {
      notify?.(`No character uses ${asset.name || 'this mesh'}. Opened Avatars.`);
      return;
    }
    await setCharactersSelection(characterId);
  } catch (err) {
    notify?.(err?.message || String(err));
  }
}
