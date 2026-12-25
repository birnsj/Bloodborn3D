import { useEffect, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { ProjectArtFloatWindow } from './ProjectArtFloatWindow.jsx';
import {
  getProjectArtFloatState,
  subscribeProjectArtFloat,
} from './projectArtFloatStore.js';

/**
 * Shell host for Project Art floating previews. Each open image gets its own window.
 */
export function ProjectArtFloatViewer() {
  const { mode } = useEditor();
  const [state, setState] = useState(() => getProjectArtFloatState());

  useEffect(() => subscribeProjectArtFloat(setState), []);

  if (typeof document === 'undefined') return null;
  if (mode === 'play' || !state.windows?.length) return null;

  return state.windows.map((win, index) => (
    <ProjectArtFloatWindow
      key={win.id}
      win={win}
      focused={win.id === state.windowId}
      zIndex={214 + index + (win.id === state.windowId ? state.windows.length : 0)}
    />
  ));
}
