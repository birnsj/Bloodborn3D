import { useEffect, useState } from 'react';
import { IconGrid, IconMesh, IconSpeaker } from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { getOpenArtUiState, subscribeOpenArtUi } from '../openart/openArtUiStore.js';
import { getMeshyUiState, subscribeMeshyUi } from '../meshy/meshyUiStore.js';
import { getElevenLabsUiState, subscribeElevenLabsUi } from '../elevenlabs/elevenLabsUiStore.js';
import { AI_PROVIDER_CATEGORIES } from './providers.js';
import { selectAiProvider } from './aiAssetsUiStore.js';

function CategoryIcon({ categoryId }) {
  if (categoryId === 'mesh') return <IconMesh />;
  if (categoryId === 'sound') return <IconSpeaker />;
  return <IconGrid />;
}

function ProviderIcon({ providerId }) {
  if (providerId === 'meshy') return <IconMesh />;
  if (providerId === 'elevenlabs') return <IconSpeaker />;
  return <IconGrid />;
}

function liveUiFor(provider, openArtUi, meshyUi, elevenUi) {
  if (provider.id === 'openart') return openArtUi;
  if (provider.id === 'meshy') return meshyUi;
  if (provider.id === 'elevenlabs') return elevenUi;
  return null;
}

function providerStatusLabel(provider, openArtUi, meshyUi, elevenUi) {
  if (provider.status === 'coming_soon') return 'Soon';
  const ui = liveUiFor(provider, openArtUi, meshyUi, elevenUi);
  if (!ui) return '—';
  if (ui.phase === 'connecting') return '…';
  if (ui.status?.ok) return 'On';
  if (ui.errorCode === 'CLI_MISSING' || ui.status?.code === 'CLI_MISSING') return 'CLI';
  if (ui.errorCode === 'AUTH_FAILED' || ui.status?.code === 'AUTH_FAILED') return 'Auth';
  if (ui.phase === 'running' || ui.phase === 'submitting') return 'Busy';
  if (ui.phase === 'failed') return 'Err';
  return '—';
}

function providerStatusClass(provider, openArtUi, meshyUi, elevenUi) {
  if (provider.status === 'coming_soon') return 'is-soon';
  const ui = liveUiFor(provider, openArtUi, meshyUi, elevenUi);
  if (!ui) return '';
  if (ui.status?.ok) return 'is-ok';
  if (ui.phase === 'connecting' || ui.phase === 'running' || ui.phase === 'submitting') {
    return 'is-busy';
  }
  return 'is-bad';
}

function providerHelpId(provider) {
  if (provider.status === 'coming_soon') return 'ai.provider.soon';
  if (provider.id === 'meshy') return 'ai.provider.meshy';
  if (provider.id === 'elevenlabs') return 'ai.provider.elevenlabs';
  return 'ai.provider.openart';
}

/**
 * Left column — providers grouped by category.
 */
export function ProviderNav({ selectedProviderId }) {
  const [openArtUi, setOpenArtUi] = useState(() => getOpenArtUiState());
  const [meshyUi, setMeshyUi] = useState(() => getMeshyUiState());
  const [elevenUi, setElevenUi] = useState(() => getElevenLabsUiState());
  useEffect(() => subscribeOpenArtUi(setOpenArtUi), []);
  useEffect(() => subscribeMeshyUi(setMeshyUi), []);
  useEffect(() => subscribeElevenLabsUi(setElevenUi), []);

  return (
    <div className="bb-ai-assets__nav-body">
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
              const status = providerStatusLabel(provider, openArtUi, meshyUi, elevenUi);
              const statusClass = providerStatusClass(provider, openArtUi, meshyUi, elevenUi);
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
    </div>
  );
}
