/**
 * Mode-driven Tripo Studio MCP settings fields.
 */
import { tripoMcpFieldsForMode } from '../../providers/tripoMcp/tripoMcpModels.js';
import { tripoMcpSetFormValue } from './tripoMcpUiStore.js';

export function TripoMcpFormFields({
  modeId,
  formValues = {},
  disabled = false,
}) {
  const fields = tripoMcpFieldsForMode(modeId);
  if (!fields.length) return null;

  return (
    <>
      {fields.map((field) => {
        const value = formValues[field.id];
        if (field.type === 'checkbox') {
          return (
            <label key={field.id} className="bb-field bb-field--row">
              <input
                type="checkbox"
                checked={Boolean(value)}
                disabled={disabled}
                onChange={(e) => tripoMcpSetFormValue(field.id, e.target.checked)}
              />
              <span className="bb-field-caption">{field.label}</span>
              {field.note ? <span className="bb-muted"> — {field.note}</span> : null}
            </label>
          );
        }
        if (field.type === 'number') {
          return (
            <label key={field.id} className="bb-field">
              <span className="bb-field-caption">{field.label}</span>
              <input
                type="number"
                className="bb-input"
                min={field.min}
                max={field.max}
                step={field.step || 1}
                placeholder={field.placeholder || ''}
                value={value === '' || value == null ? '' : value}
                disabled={disabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  tripoMcpSetFormValue(field.id, raw === '' ? '' : Number(raw));
                }}
              />
              {field.note ? <span className="bb-muted">{field.note}</span> : null}
            </label>
          );
        }
        if (field.type === 'text') {
          return (
            <label key={field.id} className="bb-field">
              <span className="bb-field-caption">{field.label}</span>
              <input
                type="text"
                className="bb-input"
                placeholder={field.placeholder || ''}
                value={value == null ? '' : String(value)}
                disabled={disabled}
                onChange={(e) => tripoMcpSetFormValue(field.id, e.target.value)}
              />
              {field.note ? <span className="bb-muted">{field.note}</span> : null}
            </label>
          );
        }
        const options = field.options || [];
        return (
          <label key={field.id} className="bb-field">
            <span className="bb-field-caption">{field.label}</span>
            <select
              className="bb-select"
              value={value == null || value === '' ? (options[0]?.value ?? '') : value}
              disabled={disabled}
              onChange={(e) => tripoMcpSetFormValue(field.id, e.target.value)}
            >
              {options.map((opt) => (
                <option key={String(opt.value)} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            {field.note ? <span className="bb-muted">{field.note}</span> : null}
          </label>
        );
      })}
    </>
  );
}
