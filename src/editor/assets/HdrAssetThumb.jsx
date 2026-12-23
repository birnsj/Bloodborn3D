import { useEffect, useState } from 'react';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { loadHdrThumbnail, peekHdrThumbnail } from './hdrThumbnail.js';

/** HDR/EXR tile: tone-mapped PNG, or an empty dark square while that loads. */
export function HdrAssetThumb({
  url,
  size = 48,
  lensflare = false,
  onContextMenu,
  handleImageMenu,
}) {
  const [decoded, setDecoded] = useState(() => ({ url, src: peekHdrThumbnail(url) || '' }));
  const src = peekHdrThumbnail(url) || (decoded.url === url ? decoded.src : '');

  useEffect(() => {
    let live = true;
    if (peekHdrThumbnail(url)) return undefined;
    loadHdrThumbnail(url).then((next) => {
      if (live && next) setDecoded({ url, src: next });
    });
    return () => {
      live = false;
    };
  }, [url]);

  const menu = onContextMenu ? handleImageMenu : suppressNativeImageMenu;

  return (
    <div
      className={`bb-asset-thumb bb-asset-thumb--image${lensflare ? ' bb-asset-thumb--lensflare' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden
      onContextMenu={onContextMenu ? handleImageMenu : suppressNativeImageMenu}
    >
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          onContextMenu={menu}
        />
      ) : null}
    </div>
  );
}
