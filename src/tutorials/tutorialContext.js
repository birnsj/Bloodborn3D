import { createContext, useContext } from 'react';

// Kept in its own module, not in TutorialProvider.jsx. A file that exports both a
// component and a hook/context can lose its context identity on dev hot reload, so
// consumers would throw "useTutorials must be used within TutorialProvider" until a
// page reload. TutorialProvider.jsx now exports only the component.
export const TutorialContext = createContext(null);

export function useTutorials() {
  const ctx = useContext(TutorialContext);
  if (!ctx) throw new Error('useTutorials must be used within TutorialProvider');
  return ctx;
}
