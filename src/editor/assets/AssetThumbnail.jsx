import {
  IconController,
  IconGlobe,
  IconGrid,
  IconLevel,
  IconParticles,
  IconSpeaker,
  IconTimeline,
  IconVideo,
} from '../../ui/icons.jsx';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { HdrAssetThumb } from './HdrAssetThumb.jsx';
import { isHdrThumbnailUrl } from './hdrThumbnail.js';

/** Lightweight thumbnail for Content Browser tiles / Asset Viewer. */
export function AssetThumbnail({ asset, size = 48, onContextMenu }) {
  const preview = asset?.preview || {};
  const style = { width: size, height: size };
  const type = asset?.type || asset?.kind;

  const handleImageMenu = (event) => {
    suppressNativeImageMenu(event);
    onContextMenu?.(event);
  };

  if (preview.kind === 'image' && preview.url) {
    const lensflare = type === 'lensflare';
    if (isHdrThumbnailUrl(preview.url)) {
      return (
        <HdrAssetThumb
          url={preview.url}
          size={size}
          lensflare={lensflare}
          onContextMenu={onContextMenu}
          handleImageMenu={handleImageMenu}
        />
      );
    }
    return (
      <div
        className={`bb-asset-thumb bb-asset-thumb--image${lensflare ? ' bb-asset-thumb--lensflare' : ''}`}
        style={style}
        aria-hidden
        onContextMenu={onContextMenu ? handleImageMenu : suppressNativeImageMenu}
      >
        <img
          src={preview.url}
          alt=""
          draggable={false}
          onContextMenu={onContextMenu ? handleImageMenu : suppressNativeImageMenu}
        />
      </div>
    );
  }

  if (preview.kind === 'swatch') {
    return (
      <div
        className="bb-asset-thumb bb-asset-thumb--swatch"
        style={{
          ...style,
          background: `linear-gradient(135deg, ${preview.color || '#666'} 0 50%, ${preview.secondary || '#333'} 50% 100%)`,
        }}
        aria-hidden
        onContextMenu={onContextMenu}
      />
    );
  }

  if (preview.kind === 'checker') {
    const a = preview.color || '#bbb';
    const b = preview.secondary || '#444';
    return (
      <div
        className="bb-asset-thumb bb-asset-thumb--checker"
        style={{
          ...style,
          backgroundImage: `linear-gradient(45deg, ${a} 25%, transparent 25%), linear-gradient(-45deg, ${a} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${a} 75%), linear-gradient(-45deg, transparent 75%, ${a} 75%)`,
          backgroundSize: '12px 12px',
          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
          backgroundColor: b,
        }}
        aria-hidden
        onContextMenu={onContextMenu}
      />
    );
  }

  if (preview.kind === 'icon' || type === 'controller' || type === 'level' || type === 'skybox' || type === 'audio' || type === 'video' || type === 'timeline' || type === 'canvas' || type === 'particle') {
    const Icon = type === 'controller'
      ? IconController
      : (type === 'level' ? IconLevel
        : (type === 'skybox' ? IconGlobe
          : (type === 'audio' ? IconSpeaker
            : (type === 'video' ? IconVideo
              : (type === 'timeline' ? IconTimeline
                : (type === 'canvas' ? IconGrid
                  : (type === 'particle' ? IconParticles : null)))))));
    return (
      <div
        className={`bb-asset-thumb bb-asset-thumb--icon bb-asset-thumb--${type || 'unknown'}`}
        style={style}
        aria-hidden
        onContextMenu={onContextMenu}
      >
        {Icon ? <Icon width={Math.max(14, Math.round(size * 0.55))} height={Math.max(14, Math.round(size * 0.55))} /> : (
          <span>{typeGlyph(type)}</span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`bb-asset-thumb bb-asset-thumb--${type || 'unknown'}`}
      style={style}
      aria-hidden
      onContextMenu={onContextMenu}
    >
      <span>{typeGlyph(type)}</span>
    </div>
  );
}

function typeGlyph(type) {
  switch (type) {
    case 'mesh': return 'M';
    case 'material': return 'Mat';
    case 'texture': return 'Tx';
    case 'prefab': return 'Pf';
    case 'lensflare': return 'Fl';
    case 'particle': return 'Fx';
    case 'skybox': return 'Sky';
    case 'controller': return 'Ct';
    case 'level': return 'Lv';
    case 'audio': return 'Au';
    case 'video': return 'Vd';
    case 'timeline': return 'Tl';
    case 'canvas': return 'Cv';
    case 'character': return 'Ch';
    case 'animation': return 'An';
    case 'ai': return 'AI';
    default: return '?';
  }
}
