import { createContext, useContext } from 'react';

export const AssetReferencesContext = createContext(null);

/**
 * `{ findReferences(id), referencesMenuItem(id), confirmDelete(ids, options) }`.
 * Kept apart from the provider so the provider file only exports a component (fast refresh).
 */
export function useAssetReferences() {
  const ctx = useContext(AssetReferencesContext);
  if (!ctx) throw new Error('useAssetReferences must be used within AssetReferencesProvider');
  return ctx;
}
