'use client';

import type { FieldConfig } from '@/lib/child-records';

export function ChildRecordForm({
  fields,
  values,
  saving,
  submitLabel,
  onChange,
  onSubmit,
  onCancel,
}: {
  fields: FieldConfig[];
  values: Record<string, string | boolean>;
  saving: boolean;
  submitLabel: string;
  onChange: (name: string, value: string | boolean) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="grid grid-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {fields.map((field) => (
        <div
          className="field"
          key={field.name}
          style={field.type === 'textarea' ? { gridColumn: 'span 2' } : undefined}
        >
          <label className="label" htmlFor={field.name}>
            {field.label}
          </label>
          {field.type === 'textarea' ? (
            <textarea
              id={field.name}
              className="input"
              rows={4}
              value={String(values[field.name] || '')}
              placeholder={field.placeholder}
              onChange={(event) => onChange(field.name, event.target.value)}
              required={field.required}
            />
          ) : field.type === 'select' ? (
            <select
              id={field.name}
              className="input"
              value={String(values[field.name] || field.options?.[0]?.value || '')}
              onChange={(event) => onChange(field.name, event.target.value)}
              required={field.required}
            >
              {field.options?.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : field.type === 'checkbox' ? (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                id={field.name}
                type="checkbox"
                checked={Boolean(values[field.name])}
                onChange={(event) => onChange(field.name, event.target.checked)}
              />
              <span className="muted">Yes</span>
            </label>
          ) : (
            <input
              id={field.name}
              className="input"
              type={field.type || 'text'}
              step={field.type === 'number' ? 'any' : undefined}
              value={String(values[field.name] || '')}
              placeholder={field.placeholder}
              onChange={(event) => onChange(field.name, event.target.value)}
              required={field.required}
            />
          )}
          {field.helpText ? <p className="muted">{field.helpText}</p> : null}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" type="submit" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </button>
        <button className="btn secondary" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
