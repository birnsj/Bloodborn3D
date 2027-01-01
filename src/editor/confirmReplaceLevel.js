/**
 * Saving over an existing level replaces all of it and cannot be undone, so a
 * picker choice that names an existing file is confirmed before anything is written.
 * `openName` is the file the editor's world came from: saving onto it is an ordinary save.
 * `note` says what else replacing will lose.
 * @returns {Promise<boolean>} true when the write may go ahead
 */
export async function confirmReplaceLevel(confirm, picked, { openName = null, note = '' } = {}) {
  if (!picked?.exists) return true;
  const name = String(picked.name);
  if (openName && name.toLowerCase() === String(openName).toLowerCase()) return true;
  return Boolean(await confirm(
    `“${name}” already exists. Replace it? ${note ? `${note} ` : ''}This cannot be undone.`,
    { title: 'Replace level?', confirmLabel: 'Replace', tone: 'danger' },
  ));
}
