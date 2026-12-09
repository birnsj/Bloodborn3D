import { useEffect, useMemo, useState } from 'react';
import {
  downloadHdri,
  fetchHdriFiles,
  listHdriCatalog,
} from '../../io/hdriClient.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/** Mirrors src/dev/hdriDownload/shared.js site catalog (kept local so the browser never imports src/dev). */
const SITE_CHOICES = [
  {
    id: 'polyhaven',
    label: 'Poly Haven',
    defaultCategory: 'outdoor',
    categories: [
      { id: 'outdoor', label: 'Outdoor' },
      { id: 'indoor', label: 'Indoor' },
      { id: 'skies', label: 'Skies' },
      { id: 'night', label: 'Night' },
      { id: 'overcast', label: 'Overcast' },
      { id: 'sunrise-sunset', label: 'Sunrise / sunset' },
      { id: 'studio', label: 'Studio' },
      { id: 'nature', label: 'Nature' },
      { id: 'urban', label: 'Urban' },
    ],
    resolutions: ['1k', '2k', '4k'],
  },
  {
    id: 'ambientcg',
    label: 'ambientCG',
    defaultCategory: 'all',
    categories: [
      { id: 'all', label: 'All' },
      { id: 'sky', label: 'Sky' },
      { id: 'night', label: 'Night' },
      { id: 'indoor', label: 'Indoor' },
      { id: 'outdoor', label: 'Outdoor' },
      { id: 'studio', label: 'Studio' },
    ],
    resolutions: ['1k', '2k', '4k'],
  },
];

const PAGE_SIZE = 48;

function resolutionLabel(id) {
  if (id === '1k') return '1k (smallest)';
  if (id === '4k') return '4k (large file)';
  return id;
}

/**
 * Browse CC0 HDRIs from Poly Haven or ambientCG and download into
 * Project Content/Environments. Sets the current Skybox draft image.
 */
export function DownloadSkySection({ onDownloaded }) {
  const { refreshRegistry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const [site, setSite] = useState('polyhaven');
  const siteMeta = useMemo(
    () => SITE_CHOICES.find((s) => s.id === site) || SITE_CHOICES[0],
    [site],
  );
  const [category, setCategory] = useState(SITE_CHOICES[0].defaultCategory);
  const [search, setSearch] = useState('');
  const [resolution, setResolution] = useState('1k');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [fileInfo, setFileInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    void fetchHdriFiles({ site, id: selectedId })
      .then((result) => {
        if (!cancelled) setFileInfo(result);
      })
      .catch((err) => {
        if (!cancelled) setMessage(`Could not read sizes: ${err.message}`);
      });
    return () => { cancelled = true; };
  }, [selectedId, site]);

  const availableResolutions = fileInfo?.id === selectedId && fileInfo?.resolutions?.length
    ? fileInfo.resolutions.map((r) => r.resolution)
    : siteMeta.resolutions;
  const activeResolution = availableResolutions.includes(resolution)
    ? resolution
    : (availableResolutions[0] || resolution);

  const selectedSize = (
    fileInfo?.id === selectedId
      ? fileInfo.resolutions?.find((r) => r.resolution === activeResolution)
      : null
  ) || null;

  async function loadPage({
    reset,
    siteOverride,
    categoryOverride,
    searchOverride,
    offset = 0,
  } = {}) {
    const nextSite = siteOverride ?? site;
    const nextCategory = categoryOverride ?? category;
    const nextSearch = searchOverride ?? search;
    const nextMeta = SITE_CHOICES.find((s) => s.id === nextSite) || SITE_CHOICES[0];
    setBusy(true);
    setMessage(reset ? `Browsing ${nextMeta.label}…` : 'Loading more…');
    if (reset) {
      setSelectedId('');
      setFileInfo(null);
    }
    try {
      const result = await listHdriCatalog({
        site: nextSite,
        category: nextCategory,
        search: nextSearch,
        limit: PAGE_SIZE,
        offset: reset ? 0 : offset,
      });
      const page = result.items || [];
      const nextItems = reset ? page : [...items, ...page];
      setItems(nextItems);
      setTotal(result.total || 0);
      setHasMore(Boolean(result.hasMore));
      setMessage(
        result.total
          ? `Showing ${nextItems.length} of ${result.total} · ${nextMeta.label} · ${result.category} (CC0).`
          : `No HDRIs for ${nextMeta.label} / ${result.category || nextCategory}.`,
      );
    } catch (err) {
      if (reset) {
        setItems([]);
        setTotal(0);
        setHasMore(false);
      }
      setMessage(`Could not browse: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  function onSiteChange(next) {
    const meta = SITE_CHOICES.find((s) => s.id === next) || SITE_CHOICES[0];
    setSite(next);
    setCategory(meta.defaultCategory);
    setResolution(meta.resolutions[0] || '1k');
    setSearch('');
    void loadPage({
      reset: true,
      siteOverride: next,
      categoryOverride: meta.defaultCategory,
      searchOverride: '',
    });
  }

  function onCategoryChange(next) {
    setCategory(next);
    void loadPage({ reset: true, categoryOverride: next });
  }

  async function onDownload() {
    if (!selectedId) return;
    if (selectedSize?.tooLarge) {
      setMessage(`${activeResolution} is too large to import. Choose a smaller size.`);
      return;
    }
    if (activeResolution === '4k' && selectedSize?.size > 15 * 1024 * 1024) {
      const ok = await confirm(
        `This ${activeResolution} HDR is about ${selectedSize.sizeLabel}. Download and import it?`,
        { title: 'Large HDR download', confirmLabel: 'Download', cancelLabel: 'Cancel' },
      );
      if (!ok) return;
    }
    setBusy(true);
    setMessage(`Downloading ${selectedId} (${activeResolution}) from ${siteMeta.label}…`);
    try {
      const result = await downloadHdri({ site, id: selectedId, resolution: activeResolution });
      await refreshRegistry?.();
      onDownloaded?.(result.asset);
      setMessage(
        `Saved "${result.asset.name}" (${result.sizeLabel}) into Project Content/Environments and set it as this Skybox's image.`,
      );
    } catch (err) {
      setMessage(`Not downloaded: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Collapsible title="Download HDRI" storageKey="skyboxEditor.downloadHdr" defaultOpen={false}>
      <p className="bb-muted">
        Free CC0 skies from Poly Haven or ambientCG. Download saves into Project Content/Environments and sets this Skybox&apos;s image.
      </p>
      <label className="bb-field">
        <span className="bb-field__label">Site</span>
        <select
          className="bb-select"
          value={site}
          disabled={busy}
          onChange={(e) => onSiteChange(e.target.value)}
        >
          {SITE_CHOICES.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Category</span>
        <select
          className="bb-select"
          value={category}
          disabled={busy}
          onChange={(e) => onCategoryChange(e.target.value)}
        >
          {siteMeta.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Search</span>
        <input
          className="bb-input"
          value={search}
          disabled={busy}
          placeholder="name or tag"
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void loadPage({ reset: true });
            }
          }}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Resolution</span>
        <select
          className="bb-select"
          value={activeResolution}
          disabled={busy}
          onChange={(e) => setResolution(e.target.value)}
        >
          {availableResolutions.map((id) => (
            <option key={id} value={id}>{resolutionLabel(id)}</option>
          ))}
        </select>
      </label>
      <div className="bb-skybox-editor__row-actions">
        <button type="button" className="bb-btn" disabled={busy} onClick={() => void loadPage({ reset: true })}>
          Browse
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !selectedId || selectedSize?.tooLarge}
          onClick={() => void onDownload()}
        >
          Download
        </button>
      </div>
      {selectedSize ? (
        <p className="bb-muted">
          Selected size: {selectedSize.sizeLabel}
          {selectedSize.tooLarge ? ' (too large — pick a smaller resolution)' : ''}
        </p>
      ) : null}
      {items.length ? (
        <ul className="bb-skybox-editor__hdr-grid" role="listbox" aria-label={`${siteMeta.label} HDRIs`}>
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <li key={`${site}:${item.id}`}>
                <button
                  type="button"
                  className={`bb-skybox-editor__hdr-tile${selected ? ' is-selected' : ''}`}
                  disabled={busy}
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedId(item.id);
                    setFileInfo(null);
                  }}
                >
                  <img src={item.thumbUrl} alt="" loading="lazy" width={72} height={72} />
                  <span className="bb-skybox-editor__hdr-name" title={item.name}>{item.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {hasMore ? (
        <div className="bb-skybox-editor__row-actions">
          <button
            type="button"
            className="bb-btn"
            disabled={busy}
            onClick={() => void loadPage({ reset: false, offset: items.length })}
          >
            Load more ({items.length} of {total})
          </button>
        </div>
      ) : null}
      {message ? <p className="bb-muted" role="status">{message}</p> : null}
    </Collapsible>
  );
}
