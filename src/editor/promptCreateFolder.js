/**
 * Ask for an Outliner folder name, then create it via createCell.
 * @param {(message: string, options?: object) => Promise<string|null>} prompt
 * @param {(name: string, position?: object) => object|null} createCell
 * @param {object} [position]
 * @returns {Promise<object|null>}
 */
export async function promptCreateFolder(prompt, createCell, position) {
  const name = await prompt('Folder name', {
    title: 'New Folder',
    initialValue: 'Folder',
  });
  if (!name?.trim()) return null;
  return createCell(name.trim(), position) || null;
}

/**
 * Ask for a name, then create a folder and parent the current selection under it.
 * @param {(message: string, options?: object) => Promise<string|null>} prompt
 * @param {(name: string) => object|null} createFolderFromSelection
 * @returns {Promise<object|null>}
 */
export async function promptCreateFolderFromSelection(prompt, createFolderFromSelection) {
  const name = await prompt('Folder name', {
    title: 'Create Folder From Selection',
    initialValue: 'Folder',
  });
  if (!name?.trim()) return null;
  return createFolderFromSelection(name.trim()) || null;
}
