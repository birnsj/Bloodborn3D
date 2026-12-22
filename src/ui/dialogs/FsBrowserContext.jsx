/**
 * Host for the React file / folder picker. Sits above editor dialogs so
 * Create Project Browse can open the picker without closing Create Project.
 */
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FsBrowserDialog } from './FsBrowserDialog.jsx';
import { registerFsBrowserPick, setFsBrowserPickOpen } from '../../io/fsBrowserPick.js';

const FsBrowserContext = createContext(null);

export function FsBrowserProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolveRef = useRef(null);
  const openRef = useRef(false);

  const finish = useCallback((result) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    openRef.current = false;
    setFsBrowserPickOpen(false);
    setRequest(null);
    resolve?.(result);
  }, []);

  const pickPath = useCallback((opts = {}) => new Promise((resolve) => {
    if (openRef.current) {
      resolve({ cancelled: true, path: null });
      return;
    }
    openRef.current = true;
    setFsBrowserPickOpen(true);
    resolveRef.current = resolve;
    setRequest({
      mode: opts.mode === 'open' || opts.mode === 'save' ? opts.mode : 'folder',
      title: opts.title || (opts.mode === 'save' ? 'Save' : opts.mode === 'open' ? 'Open' : 'Choose a folder'),
      initialDir: opts.initialDir || '',
      fileName: opts.fileName || '',
      extensions: Array.isArray(opts.extensions) ? opts.extensions : undefined,
      confirmLabel: opts.confirmLabel || '',
    });
  }), []);

  useEffect(() => registerFsBrowserPick(pickPath), [pickPath]);

  const value = useMemo(() => ({ pickPath }), [pickPath]);

  return (
    <FsBrowserContext.Provider value={value}>
      {children}
      {request && (
        <FsBrowserDialog
          request={request}
          onCancel={() => finish({ cancelled: true, path: null })}
          onConfirm={(path) => finish({ cancelled: false, path })}
        />
      )}
    </FsBrowserContext.Provider>
  );
}

