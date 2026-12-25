import { openFolder, projectArtMkdir } from '../projectArtStore.js';

/**
 * Ask for a folder name and create it under the open Project Art folder.
 * @returns {Promise<boolean>} true when a folder was created
 */
export async function promptNewProjectArtFolder({
  prompt,
  store,
  notify,
  setStatus,
  onBeforeOpen,
}) {
  const name = await prompt('New folder name', {
    title: 'New Folder',
    initialValue: 'New Folder',
  });
  if (!name) return false;
  const parent = store.currentFolder || '';
  const path = parent ? `${parent}/${name}` : name;
  try {
    await projectArtMkdir({ path });
    onBeforeOpen?.();
    await openFolder(path);
    setStatus(`Created folder “${name}”`);
    return true;
  } catch (err) {
    notify(err.message);
    return false;
  }
}
