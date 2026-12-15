import { useEffect, useState } from 'react';
import { IconGrid, IconMesh, IconSpeaker } from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { getOpenArtUiState, subscribeOpenArtUi } from '../openart/openArtUiStore.js';
import { getMeshyUiState, subscribeMeshyUi } from '../meshy/meshyUiStore.js';
import { getElevenLabsUiState, subscribeElevenLabsUi } from '../elevenlabs/elevenLabsUiStore.js';
import { getTripoUiState, subscribeTripoUi } from '../tripo/tripoUiStore.js';
import { getTripoMcpUiState, subscribeTripoMcpUi } from '../tripoMcp/tripoMcpUiStore.js';
import { AI_PROVIDER_CATEGORIES } from './providers.js';
import { selectAiProvider } from './aiAssetsUiStore.js';

function CategoryIcon({ categoryId }) {
  if (categoryId === 'wizards') return <IconGrid />;
  if (categoryId === 'mesh') return <IconMesh />;
  if (categoryId === 'sound') return <IconSpeaker />;
  return <IconGrid />;
}

function ProviderIcon({ providerId }) {
  if (String(providerId || '').startsWith('wizard-')) return <IconGrid />;
  if (providerId === 'meshy' || providerId === 'tripo' || providerId === 'tripo-studio') {
    return <IconMesh />;
  }
  if (providerId === 'elevenlabs') return <IconSpeaker />;
  return <IconGrid />;
}

function liveUiFor(provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi) {
  if (provider.id === 'openart') return openArtUi;
  if (provider.id === 'meshy') return meshyUi;
  if (provider.id === 'elevenlabs') return elevenUi;
  if (provider.id === 'tripo') return tripoUi;
  if (provider.id === 'tripo-studio') return tripoMcpUi;
  return null;
}

function providerStatusLabel(provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi) {
  if (provider.status === 'coming_soon') return 'Soon';
  const ui = liveUiFor(provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi);
  if (!ui) return '—';
  if (provider.id === 'tripo-studio') {
    if (ui.busy) return 'Busy';
    if (ui.connected) return 'On';
    if (ui.authorizationUrl) return 'Auth';
    return '—';
  }
  if (ui.phase === 'connecting') return '…';
  if (ui.status?.ok) return 'On';
  if (ui.errorCode === 'CLI_MISSING' || ui.status?.code === 'CLI_MISSING') return 'CLI';
  if (ui.errorCode === 'AUTH_FAILED' || ui.status?.code === 'AUTH_FAILED') return 'Auth';
  if (ui.phase === 'running' || ui.phase === 'submitting') return 'Busy';
  if (ui.phase === 'failed') return 'Err';
  return '—';
}

function providerStatusClass(provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi) {
  if (provider.status === 'coming_soon') return 'is-soon';
  const ui = liveUiFor(provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi);
  if (!ui) return '';
  if (provider.id === 'tripo-studio') {
    if (ui.connected) return 'is-ok';
    if (ui.busy) return 'is-busy';
    return 'is-bad';
  }
  if (ui.status?.ok) return 'is-ok';
  if (ui.phase === 'connecting' || ui.phase === 'running' || ui.phase === 'submitting') {
    return 'is-busy';
  }
  return 'is-bad';
}

function providerHelpId(provider) {
  if (provider.status === 'coming_soon') return 'ai.provider.soon';
  if (provider.id === 'wizard-environment') return 'ai.wizard.environment';
  if (provider.id === 'wizard-prop') return 'ai.wizard.prop';
  if (provider.id === 'wizard-character') return 'ai.wizard.character';
  if (provider.id === 'meshy') return 'ai.provider.meshy';
  if (provider.id === 'elevenlabs') return 'ai.provider.elevenlabs';
  if (provider.id === 'tripo') return 'ai.provider.tripo';
  if (provider.id === 'tripo-studio') return 'ai.provider.tripoStudio';
  return 'ai.provider.openart';
}

function providerStatusLabelWizard(provider) {
  if (String(provider.id || '').startsWith('wizard-')) return 'Guide';
  return null;
}

/**
 * Left column — providers grouped by category.
 */
export function ProviderNav({ selectedProviderId }) {
  const [openArtUi, setOpenArtUi] = useState(() => getOpenArtUiState());
  const [meshyUi, setMeshyUi] = useState(() => getMeshyUiState());
  const [elevenUi, setElevenUi] = useState(() => getElevenLabsUiState());
  const [tripoUi, setTripoUi] = useState(() => getTripoUiState());
  const [tripoMcpUi, setTripoMcpUi] = useState(() => getTripoMcpUiState());
  useEffect(() => subscribeOpenArtUi(setOpenArtUi), []);
  useEffect(() => subscribeMeshyUi(setMeshyUi), []);
  useEffect(() => subscribeElevenLabsUi(setElevenUi), []);
  useEffect(() => subscribeTripoUi(setTripoUi), []);
  useEffect(() => subscribeTripoMcpUi(setTripoMcpUi), []);

  return (
    <>
      {AI_PROVIDER_CATEGORIES.map((category) => (
        <div key={category.id} className="bb-ai-assets__category">
          <div className="bb-ai-assets__category-label">
            <CategoryIcon categoryId={category.id} />
            <span>{category.label}</span>
          </div>
          <ul className="bb-ai-assets__provider-list">
            {category.providers.map((provider) => {
              const active = selectedProviderId === provider.id;
              const soon = provider.status === 'coming_soon';
              const status = providerStatusLabelWizard(provider)
                || providerStatusLabel(
                  provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi,
                );
              const statusClass = String(provider.id || '').startsWith('wizard-')
                ? 'is-ok'
                : providerStatusClass(
                  provider, openArtUi, meshyUi, elevenUi, tripoUi, tripoMcpUi,
                );
              return (
                <li key={provider.id}>
                  <button
                    type="button"
                    className={`bb-ai-assets__provider${active ? ' is-active' : ''}${soon ? ' is-soon' : ''}`}
                    aria-current={active ? 'true' : undefined}
                    title={provider.blurb || undefined}
                    onClick={() => selectAiProvider(provider.id)}
                    {...helpProps(providerHelpId(provider))}
                  >
                    <span className="bb-ai-assets__provider-icon" aria-hidden>
                      <ProviderIcon providerId={provider.id} />
                    </span>
                    <span className="bb-ai-assets__provider-meta">
                      <span className="bb-ai-assets__provider-name">{provider.name}</span>
                      <span className="bb-muted bb-ai-assets__provider-blurb">{provider.blurb}</span>
                    </span>
                    <span className={`bb-ai-assets__provider-status ${statusClass}`}>{status}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}
