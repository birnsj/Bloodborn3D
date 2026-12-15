import { useCallback, useEffect, useRef, useState } from 'react';

import { OpenArtControls } from '../openart/OpenArtControls.jsx';
import { OpenArtResults } from '../openart/OpenArtResults.jsx';
import { MeshyControls } from '../meshy/MeshyControls.jsx';
import { MeshyResults } from '../meshy/MeshyResults.jsx';
import { ElevenLabsControls } from '../elevenlabs/ElevenLabsControls.jsx';
import { ElevenLabsResults } from '../elevenlabs/ElevenLabsResults.jsx';
import { TripoControls } from '../tripo/TripoControls.jsx';
import { TripoResults } from '../tripo/TripoResults.jsx';
import { TripoMcpControls } from '../tripoMcp/TripoMcpControls.jsx';
import { TripoMcpResults } from '../tripoMcp/TripoMcpResults.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getAiAssetsUiState,
  subscribeAiAssetsUi,
} from './aiAssetsUiStore.js';
import { getAiProvider } from './providers.js';
import { isAssetWizardId } from './assetWizards.js';
import { EnvironmentWizardPanel, EnvironmentWizardResults } from './EnvironmentWizardPanel.jsx';
import { ProviderNav } from './ProviderNav.jsx';
import { AiAssetsProjectArtNav } from './AiAssetsProjectArtNav.jsx';
import { AiAssetDestinationHost } from './AiAssetDestinationDialog.jsx';
import './aiAssetDestination.css';
import './environmentWizard.css';

const NAV_MIN = 200;
const NAV_MAX = 420;
const SETTINGS_MIN = 240;
const SETTINGS_MAX = 360;
const RESULTS_MIN = 360;

/**
 * AI Assets workspace — Asset Generation only (OpenArt + Meshy + ElevenLabs).
 * Project Art Library is its own top-level workspace.
 */
export function AiAssetsWorkspace() {
  const [ui, setUi] = useState(() => getAiAssetsUiState());
  useEffect(() => subscribeAiAssetsUi(setUi), []);

  const provider = getAiProvider(ui.selectedProviderId);
  const wizardMode = isAssetWizardId(ui.selectedProviderId);
  const artSaveMode = ui.artSaveTargetFolder != null;
  const conceptSaveMode = Boolean(ui.conceptSaveTargetAreaId);

  return (
    <div className="bb-workspace bb-ai-assets-shell" {...tutorialProps('workspace.ai')}>
      <AiAssetDestinationHost />
      <GenerationWorkspace
        provider={provider}
        selectedProviderId={ui.selectedProviderId}
        wizardMode={wizardMode}
        conceptSaveMode={conceptSaveMode}
        artSaveMode={artSaveMode}
        artSaveFolder={ui.artSaveTargetFolder}
      />
    </div>
  );
}

function GenerationWorkspace({
  provider, selectedProviderId, wizardMode, conceptSaveMode, artSaveMode, artSaveFolder,
}) {
  const rootRef = useRef(null);
  const [navW, setNavW] = useState(220);
  const [settingsW, setSettingsW] = useState(260);

  /** Grow/shrink Results by adjusting Settings (Results is the remaining 1fr). */
  const resizeResultsBy = useCallback((deltaFromResultsEdge) => {
    // Dragging the results handle right → shrink results → grow settings.
    // Dragging left → grow results → shrink settings.
    setSettingsW((w) => {
      const root = rootRef.current;
      const total = root?.clientWidth || 1200;
      const splitter = 16;
      const maxSettings = Math.min(
        SETTINGS_MAX,
        Math.max(SETTINGS_MIN, total - navW - splitter - RESULTS_MIN),
      );
      return clamp(w + deltaFromResultsEdge, SETTINGS_MIN, maxSettings);
    });
  }, [navW]);

  return (
    <div
      ref={rootRef}
      className="bb-ai-assets"
      style={{
        '--bb-ai-nav-w': `${navW}px`,
        '--bb-ai-settings-w': `${settingsW}px`,
      }}
    >
      <aside className="bb-panel-chrome bb-ai-assets__nav">
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">Providers</span>
        </div>
        <div className="bb-ai-assets__nav-body">
          <ProviderNav selectedProviderId={selectedProviderId} />
          <AiAssetsProjectArtNav />
        </div>
      </aside>

      <ColumnResizeHandle
        ariaLabel="Resize providers column"
        onDelta={(delta) => {
          setNavW((w) => clamp(w + delta, NAV_MIN, NAV_MAX));
        }}
      />

      <section className="bb-panel-chrome bb-ai-assets__controls">
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">
            {wizardMode ? 'Environment Wizard' : 'Generation Settings'}
          </span>
          {provider?.status === 'coming_soon' && (
            <span className="bb-ai-assets__badge">Coming soon</span>
          )}
          {artSaveMode && (
            <span className="bb-ai-assets__badge" title={artSaveFolder || '/'}>
              Project Art save
            </span>
          )}
          {!artSaveMode && conceptSaveMode && (
            <span className="bb-ai-assets__badge">Concept save mode</span>
          )}
        </div>
        <div className="bb-panel-chrome__body bb-ai-assets__controls-body">
          {wizardMode ? (
            <EnvironmentWizardPanel wizardId={selectedProviderId} />
          ) : provider?.id === 'openart' ? (
            <OpenArtControls />
          ) : provider?.id === 'meshy' ? (
            <MeshyControls />
          ) : provider?.id === 'elevenlabs' ? (
            <ElevenLabsControls />
          ) : provider?.id === 'tripo' ? (
            <TripoControls />
          ) : provider?.id === 'tripo-studio' ? (
            <TripoMcpControls />
          ) : (
            <ComingSoonPanel provider={provider} />
          )}
        </div>
      </section>

      <ColumnResizeHandle
        ariaLabel="Resize result preview column"
        title="Drag to resize Result Preview"
        onDelta={resizeResultsBy}
      />

      <section className="bb-panel-chrome bb-ai-assets__results">
        <div className="bb-panel-chrome__head bb-ai-assets__results-head">
          <span className="bb-panel-chrome__title">Result Preview</span>
        </div>
        <div className="bb-panel-chrome__body bb-ai-assets__results-body">
          {wizardMode ? (
            <EnvironmentWizardResults wizardId={selectedProviderId} />
          ) : provider?.id === 'openart' ? (
            <OpenArtResults />
          ) : provider?.id === 'meshy' ? (
            <MeshyResults />
          ) : provider?.id === 'elevenlabs' ? (
            <ElevenLabsResults />
          ) : provider?.id === 'tripo' ? (
            <TripoResults />
          ) : provider?.id === 'tripo-studio' ? (
            <TripoMcpResults />
          ) : (
            <div className="bb-muted bb-ai-assets__empty-results">
              Select an available provider to generate assets.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ColumnResizeHandle({ onDelta, ariaLabel, title }) {
  const dragging = useRef(false);

  const onPointerDown = useCallback((e) => {
    e.preventDefault();
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
  }, []);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    onDelta?.(e.movementX);
  }, [onDelta]);

  const onPointerUp = useCallback((e) => {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.classList.remove('is-dragging');
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      className="bb-resize-v bb-ai-assets__splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      title={title || ariaLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}

function ComingSoonPanel({ provider }) {
  return (
    <div className="bb-ai-assets__coming-soon">
      <h3>{provider?.name || 'Provider'}</h3>
      <p>{provider?.blurb || 'This provider is not available yet.'}</p>
      <p className="bb-muted">
        The workspace layout already reserves a slot — no redesign needed when this ships.
      </p>
    </div>
  );
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
