import { useCallback, useMemo } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { isEditableImageName } from '../imageEdit/imageEditRecipe.js';
import {
  SEND_TO_WHITEBOARD_LABEL,
  sendArtItemsToWhiteboard,
  sendTextureToWhiteboard,
  sendUrlImageToWhiteboard,
} from './sendToWhiteboard.js';

function reportResult(notify, res, err) {
  if (err) {
    notify?.(err.message || String(err));
    return;
  }
  if (res?.message) notify?.(res.message);
}

/**
 * Shared Send to Whiteboard actions + menu-item builders for image RMB menus
 * across Asset Viewer, Materials, Project Art trays, Meshy/Tripo/OpenArt refs, etc.
 */
export function useSendToWhiteboard() {
  const { registry, refreshRegistry, notify } = useAssetBrowser();
  const { setWorkspace } = useLayout();
  const deps = useMemo(
    () => ({ registry, refreshRegistry, setWorkspace }),
    [registry, refreshRegistry, setWorkspace],
  );

  const sendTexture = useCallback((asset) => (
    sendTextureToWhiteboard(asset, deps)
      .then((res) => {
        reportResult(notify, res);
        return res;
      })
      .catch((err) => {
        reportResult(notify, null, err);
        throw err;
      })
  ), [deps, notify]);

  const sendUrl = useCallback((sourceUrl, title = 'Image') => (
    sendUrlImageToWhiteboard({ sourceUrl, title, ...deps })
      .then((res) => {
        reportResult(notify, res);
        return res;
      })
      .catch((err) => {
        reportResult(notify, null, err);
        throw err;
      })
  ), [deps, notify]);

  const sendArt = useCallback((items) => (
    sendArtItemsToWhiteboard(items, deps)
      .then((res) => {
        reportResult(notify, res);
        return res;
      })
      .catch((err) => {
        reportResult(notify, null, err);
        throw err;
      })
  ), [deps, notify]);

  const textureMenuItem = useCallback((asset) => {
    const fileName = String(asset?.path || asset?.originalName || asset?.name || '');
    const ok = Boolean(asset)
      && (asset.kind || asset.type) === 'texture'
      && isEditableImageName(fileName);
    return {
      id: 'send-whiteboard',
      label: SEND_TO_WHITEBOARD_LABEL,
      disabled: !ok,
      onSelect: () => sendTexture(asset),
    };
  }, [sendTexture]);

  const urlMenuItem = useCallback((sourceUrl, title = 'Image') => ({
    id: 'send-whiteboard',
    label: SEND_TO_WHITEBOARD_LABEL,
    disabled: !sourceUrl,
    onSelect: () => sendUrl(sourceUrl, title),
  }), [sendUrl]);

  const artMenuItem = useCallback((items) => {
    const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
    return {
      id: 'send-whiteboard',
      label: SEND_TO_WHITEBOARD_LABEL,
      disabled: list.length === 0,
      onSelect: () => sendArt(list),
    };
  }, [sendArt]);

  return {
    sendTexture,
    sendUrl,
    sendArt,
    textureMenuItem,
    urlMenuItem,
    artMenuItem,
  };
}
