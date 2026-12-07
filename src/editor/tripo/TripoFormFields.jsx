/**
 * Mode-driven Tripo settings fields (select / checkbox / number / text).
 */
import { tripoFieldsForMode } from '../../providers/tripo/tripoFormSchema.js';
import { tripoSetFormValue } from './tripoUiStore.js';

export function TripoFormFields({ modeId, formValues = {}, disabled = false }) {
  const fields = tripoFieldsForMode(modeId);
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
                onChange={(e) => tripoSetFormValue(field.id, e.target.checked)}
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
                  tripoSetFormValue(field.id, raw === '' ? '' : Number(raw));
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
                onChange={(e) => tripoSetFormValue(field.id, e.target.value)}
              />
              {field.note ? <span className="bb-muted">{field.note}</span> : null}
            </label>
          );
        }
        const options = field.options || [];
        const fallback = options[0]?.value ?? '';
        return (
          <label key={field.id} className="bb-field">
            <span className="bb-field-caption">{field.label}</span>
            <select
              className="bb-select"
              value={value == null || value === '' ? fallback : value}
              disabled={disabled}
              onChange={(e) => tripoSetFormValue(field.id, e.target.value)}
            >
              {options.map((option) => (
                <option key={String(option.value)} value={option.value}>{option.label}</option>
              ))}
            </select>
            {field.note ? <span className="bb-muted">{field.note}</span> : null}
          </label>
        );
      })}
    </>
  );
}
