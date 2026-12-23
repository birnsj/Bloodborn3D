import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { applyPanelSearchFilter } from './panelSearchFilter.js';

export const PanelSearchContext = createContext('');

export function usePanelSearchQuery() {
  return useContext(PanelSearchContext);
}

/** Keep a panel body filtered to sections that match `query`. */
export function usePanelSearchFilter(query) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    applyPanelSearchFilter(ref.current, query);
  });
  return ref;
}
