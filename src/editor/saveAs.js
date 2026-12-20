/** Every editor's Save As button uses this label so the screens read the same. */
export const SAVE_AS_LABEL = 'Save As…';

/** Name offered by Save As: the current name with " Copy". */
export function defaultSaveAsName(currentName, kindLabel = 'Asset') {
  const base = String(currentName || '').trim() || String(kindLabel || 'Asset');
  return `${base} Copy`;
}

/**
 * Ask for the name of the new asset Save As will create.
 * @param {(message: string, options?: object) => Promise<string|null>} prompt from useEditorDialogs
 * @returns {Promise<string|null>} trimmed name, or null when cancelled or left empty
 */
export async function promptSaveAsName(prompt, { kindLabel = 'Asset', currentName = '' } = {}) {
  const value = await prompt(`${kindLabel} name`, {
    title: `Save ${kindLabel} As`,
    initialValue: defaultSaveAsName(currentName, kindLabel),
    confirmLabel: 'Save',
  });
  if (value == null) return null;
  const name = String(value).trim();
  return name || null;
}

/** Create payload for Save As: the draft without identity/timestamps/preview, under the new name. */
export function saveAsPayload(draftPayload, name) {
  if (!draftPayload) return null;
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    previewPath: _previewPath,
    ...rest
  } = draftPayload;
  return { ...rest, name };
}
