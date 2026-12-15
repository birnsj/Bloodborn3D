import { createContext, useContext } from 'react';

/** Children of WorkspaceToolDock — rendered inside the locked workspaceMain panel. */
export const WorkspaceToolContentContext = createContext(null);

export function useWorkspaceToolContent() {
  return useContext(WorkspaceToolContentContext);
}
