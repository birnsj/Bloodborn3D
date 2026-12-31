import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { readUiScale } from '../../ui/uiScale.js';
import {
  getMeasuringRigState,
  setClassicOrbitVisible,
  setMeasuringRigVisible,
  setShowCameraViewVisible,
  setShowGridVisible,
  setShowRigVisible,
  setShowWeightsVisible,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import {
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import {
  getMaterialPreviewPrefs,
  getParticlePreviewPrefs,
  setMaterialPreviewPrefs,
  setParticlePreviewPrefs,
  subscribePreviewStagePrefs,
} from '../materials/previewStagePrefs.js';
import {
  SHOW_HELP_IDS,
  showItemsForSet,
} from './viewportShowSets.js';
import { paneFlareChipAvailable, panePostProcessingChipAvailable } from './viewportPrefs.js';

function showHelpId(showSet, key) {
  if (key === 'showGrid' && showSet === 'animation') return 'characters.showGrid';
  return SHOW_HELP_IDS[key] || null;
}

function itemChecked(pane, key, stores, gridSnap) {
  const { rig, skyOn, material, particle } = stores;
  if (key === 'measuring') return Boolean(rig.show);
  if (key === 'showRig') return Boolean(rig.showRig);
  if (key === 'showWeights') return Boolean(rig.showWeights);
  if (key === 'showGrid' && !pane) return rig.showGrid !== false;
  if (key === 'classicOrbit') return Boolean(rig.classicOrbit);
  if (key === 'skyOn') return Boolean(skyOn);
  if (key === 'showCameraView') return Boolean(rig.showCameraView);
  if (key === 'materialFloor') return material.showFloor !== false;
  if (key === 'particleOrbit') return Boolean(particle.classicOrbit);
  if (key === 'particleFloor') return particle.showFloor !== false;
  if (key === 'particlePivot') return particle.showPivot === true;
  if (key === 'particleFog') return particle.showFog === true;
  if (key === 'particlePp') return particle.showPostProcessing === true;
  if (key === 'gridSnap') return gridSnap !== false;
  if (key === 'gameView') return pane?.gameView === true;
  if (key === 'showLensflare') {
    return paneFlareChipAvailable(pane?.cameraMode) && pane?.showLensflare !== false;
  }
  if (key === 'showPostProcessing') {
    return panePostProcessingChipAvailable(pane?.cameraMode, pane?.displayMode)
      && pane?.showPostProcessing !== false;
  }
  return pane?.[key] !== false;
}

function toggleStoreFlag(key, stores) {
  const { rig, skyOn, material, particle } = stores;
  if (key === 'measuring') {
    setMeasuringRigVisible(!rig.show);
    return true;
  }
  if (key === 'showRig') {
    setShowRigVisible(!rig.showRig);
    return true;
  }
  if (key === 'showWeights') {
    setShowWeightsVisible(!rig.showWeights);
    return true;
  }
  if (key === 'classicOrbit') {
    setClassicOrbitVisible(!rig.classicOrbit);
    return true;
  }
  if (key === 'skyOn') {
    setPreviewSkyPrefs({ skyOn: !skyOn });
    return true;
  }
  if (key === 'showCameraView') {
    setShowCameraViewVisible(!rig.showCameraView);
    return true;
  }
  if (key === 'materialFloor') {
    setMaterialPreviewPrefs({ showFloor: material.showFloor === false });
    return true;
  }
  if (key === 'particleOrbit') {
    setParticlePreviewPrefs({ classicOrbit: !particle.classicOrbit });
    return true;
  }
  if (key === 'particleFloor') {
    setParticlePreviewPrefs({ showFloor: particle.showFloor === false });
    return true;
  }
  if (key === 'particlePivot') {
    setParticlePreviewPrefs({ showPivot: particle.showPivot !== true });
    return true;
  }
  if (key === 'particleFog') {
    setParticlePreviewPrefs({ showFog: particle.showFog !== true });
    return true;
  }
  if (key === 'particlePp') {
    setParticlePreviewPrefs({ showPostProcessing: particle.showPostProcessing !== true });
    return true;
  }
  return false;
}

/**
 * Unreal-style Show checkbox menu for one display.
 * Stays open while toggling so several flags can be changed in one visit.
 * Each window lists only the flags that window uses; unavailable Level Flare / PP
 * rows are omitted. Overlay and Measuring choices persist.
 */
export function ViewportShowMenu({
  pane,
  onToggle,
  measuringOnly = false,
  showSet = null,
  gridSnap = true,
  gridSnapDisabled = false,
  onToggleGridSnap,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const skyPrefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs, getPreviewSkyPrefs);
  useSyncExternalStore(subscribePreviewStagePrefs, getMaterialPreviewPrefs, getMaterialPreviewPrefs);
  useSyncExternalStore(subscribePreviewStagePrefs, getParticlePreviewPrefs, getParticlePreviewPrefs);
  const material = getMaterialPreviewPrefs();
  const particle = getParticlePreviewPrefs();
  const stores = { rig, skyOn: skyPrefs.skyOn, material, particle };
  const resolvedSet = showSet || (measuringOnly ? 'measuring' : 'level');
  const items = showItemsForSet(resolvedSet, pane);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const list = ref.current?.querySelector('.bb-viewport-pane-menu__list--show');
    if (!list) return undefined;
    const fit = () => {
      const host = ref.current?.closest('.bb-viewport-pane')
        || ref.current?.closest('.bb-measuring-stage-chrome')
        || ref.current?.closest('.bb-characters__preview, .bb-animation__preview, .bb-meshy-preview__stage, .bb-mesh-preview-stage, .bb-particle-preview-stage, .bb-viewport, .bb-dock-panel--viewport')
        || ref.current?.parentElement;
      if (!host) return;
      const hostRect = host.getBoundingClientRect();
      const listTop = list.getBoundingClientRect().top;
      const available = Math.floor(hostRect.bottom - listTop - 8);
      if (available > 0) {
        const scale = readUiScale(list) || 1;
        list.style.maxHeight = `${Math.floor(available / scale)}px`;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open, items.length]);

  return (
    <div className={`bb-viewport-pane-menu${open ? ' is-open' : ''}`} ref={ref}>
      <button
        type="button"
        className="bb-viewport-pane-chip"
        title="Show or hide helpers and display flags in this viewport"
        aria-label="Show"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        {...helpProps('viewport.show')}
      >
        <span className="bb-viewport-pane-chip__label">Show</span>
        <span className="bb-viewport-pane-chip__caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul
          className="bb-viewport-pane-menu__list bb-viewport-pane-menu__list--show"
          role="menu"
          onWheel={(e) => e.stopPropagation()}
        >
          {items.map((item, index) => {
            const prev = items[index - 1];
            const checked = itemChecked(
              resolvedSet === 'animation' || resolvedSet === 'characters' || resolvedSet === 'meshy' || resolvedSet === 'particles'
                ? null
                : pane,
              item.key,
              stores,
              gridSnap,
            );
            const disabled = item.key === 'gridSnap' && gridSnapDisabled;
            return (
              <li key={item.key} role="none">
                {prev && prev.group !== item.group ? (
                  <div className="bb-viewport-pane-menu__sep" role="separator" />
                ) : null}
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={checked}
                  className={`bb-viewport-pane-menu__item${checked ? ' is-checked' : ''}`}
                  disabled={disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (disabled) return;
                    if (item.key === 'gridSnap') {
                      onToggleGridSnap?.();
                      return;
                    }
                    if (item.key === 'showGrid' && resolvedSet === 'animation') {
                      setShowGridVisible(rig.showGrid === false);
                      return;
                    }
                    if (toggleStoreFlag(item.key, stores)) return;
                    onToggle?.(item.key);
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  {...(showHelpId(resolvedSet, item.key) ? helpProps(showHelpId(resolvedSet, item.key)) : {})}
                >
                  {checked ? `✓ ${item.label}` : item.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
