import { useState } from 'react';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { TextureMapInspectDialog } from '../../ui/TextureMapInspectDialog.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { PREVIEW_MATERIAL_MAP_SLOTS } from './extractPreviewMaterialMaps.js';

/**
 * PBR maps (albedo, normal, roughness, metallic, specular, AO, emission).
 * Shows every slot; missing ones read as empty. Optional collapsible shell.
 */
export function PreviewMaterialMapsStrip({
  maps = [],
  className = 'bb-preview-material-maps',
  /** When true, wrap in <details> (starts collapsed unless defaultOpen). */
  collapsible = false,
  summary = 'Material maps',
  defaultOpen = false,
}) {
  const [inspect, setInspect] = useState(null);
  const byId = new Map((Array.isArray(maps) ? maps : []).map((m) => [m.id, m]));
  const rows = PREVIEW_MATERIAL_MAP_SLOTS.map((slot) => byId.get(slot.id) || {
    id: slot.id,
    label: slot.label,
    url: null,
    width: 0,
    height: 0,
    note: 'Not on this mesh',
  });
  const present = rows.filter((m) => m.url).length;
  if (!present && !collapsible) return null;

  const body = (
    <div
      className={className}
      role="region"
      aria-label="Material maps"
      {...helpProps('meshy.materialMaps')}
    >
      <div className="bb-preview-material-maps__head">
        {!collapsible && <span className="bb-field-caption">Material maps</span>}
        <span className="bb-muted">
          {present
            ? `${present} on this mesh · empty slots were not authored (Specular / AO / Emission often omitted)`
            : 'No maps on this mesh yet'}
        </span>
      </div>
      <ul className="bb-preview-material-maps__list">
        {rows.map((m) => {
          const size = m.url && m.width && m.height ? `${m.width}×${m.height}` : null;
          return (
            <li key={m.id} className={`bb-preview-material-maps__item${m.url ? '' : ' is-empty'}`}>
              <button
                type="button"
                className="bb-preview-material-maps__preview"
                disabled={!m.url}
                title={m.url
                  ? `Inspect ${m.label}${size ? ` (${size})` : ''}${m.note ? ` · ${m.note}` : ''}`
                  : (m.note || 'Not on this mesh')}
                onClick={() => {
                  if (!m.url) return;
                  setInspect({
                    url: m.url,
                    title: m.label,
                    subtitle: [size, m.note].filter(Boolean).join(' · ') || null,
                  });
                }}
              >
                {m.url ? (
                  <img
                    src={m.url}
                    alt={m.label}
                    draggable={false}
                    onContextMenu={suppressNativeImageMenu}
                  />
                ) : (
                  <span className="bb-muted">—</span>
                )}
              </button>
              <div className="bb-preview-material-maps__meta">
                <strong>{m.label}</strong>
                <span className="bb-muted">{size || m.note || '—'}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <>
      {collapsible ? (
        <details className="bb-meshy-results__material-maps" open={defaultOpen}>
          <summary>
            {summary}
            {present ? ` (${present})` : ''}
          </summary>
          {body}
        </details>
      ) : body}
      <TextureMapInspectDialog
        key={inspect?.url || 'closed'}
        open={Boolean(inspect)}
        url={inspect?.url || null}
        title={inspect?.title || 'Material map'}
        subtitle={inspect?.subtitle || null}
        onClose={() => setInspect(null)}
      />
    </>
  );
}
