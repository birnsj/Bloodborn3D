import { useContext } from 'react';
import { EditorContextMenuContext } from './editorContextMenuContext.js';

/**
 * Same menu as useEditorContextMenu when the provider is mounted.
 * Isolated tests that mount Sky Works without the provider get null.
 */
export function useOptionalEditorContextMenu() {
  return useContext(EditorContextMenuContext);
}
