import { useSyncExternalStore } from 'react';
import { WORKSPACE_ICON_COLORS } from '../../assets/assetKindColors.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  closeMinimizedWindow,
  getMinimizedWindowTray,
  restoreMinimizedWindow,
  subscribeMinimizedWindowTray,
} from '../../ui/minimizedWindowTrayStore.js';

const TRAY_KIND_COLORS = {
  characters: WORKSPACE_ICON_COLORS.characters,
  animation: WORKSPACE_ICON_COLORS.animation,
  video: WORKSPACE_ICON_COLORS.video,
  materials: WORKSPACE_ICON_COLORS.materials,
  textures: WORKSPACE_ICON_COLORS.textures,
  imageEdit: WORKSPACE_ICON_COLORS.imageEdit,
  particles: WORKSPACE_ICON_COLORS.particles,
  skybox: WORKSPACE_ICON_COLORS.skybox,
  lensflare: WORKSPACE_ICON_COLORS.lensflare,
  projectArt: WORKSPACE_ICON_COLORS.projectArt,
};

/**
 * Bottom tray of minimized floating windows.
 * Hidden while empty. A chip restores that window; × closes it.
 */
export function MinimizedWindowTray() {
  const items = useSyncExternalStore(
    subscribeMinimizedWindowTray,
    getMinimizedWindowTray,
    getMinimizedWindowTray,
  );
  if (!items.length) return null;

  return (
    <div className="bb-minimized-tray" role="toolbar" aria-label="Minimized windows">
      <span className="bb-minimized-tray__label">Minimized</span>
      {items.map((item) => {
        const tint = item.kind ? TRAY_KIND_COLORS[item.kind] : null;
        return (
          <div
            key={item.id}
            className={`bb-minimized-tray__chip${tint ? ' bb-minimized-tray__chip--tinted' : ''}`}
            style={tint ? { '--bb-tray-chip': tint } : undefined}
          >
            <button
              type="button"
              className="bb-minimized-tray__restore"
              onClick={() => restoreMinimizedWindow(item.id)}
              {...helpProps('window.minimizedTray')}
            >
              {item.title}
            </button>
            <button
              type="button"
              className="bb-minimized-tray__close"
              aria-label={`Close ${item.title}`}
              title={`Close ${item.title}`}
              onClick={() => closeMinimizedWindow(item.id)}
              {...helpProps('window.minimizedTrayClose')}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
