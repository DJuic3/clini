'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import {
  deleteCareTipImage,
  fetchCareTipImageBlob,
  type CareTip,
  type CareTipAudience,
  type CareTipCategory,
  type CareTipInput,
} from '@/lib/careTips';

export const CARE_TIP_CATEGORIES: CareTipCategory[] = [
  'nutrition',
  'hygiene',
  'growth',
  'immunization',
  'breastfeeding',
  'safety',
  'fitness',
  'other',
];

export const CARE_TIP_AUDIENCES: CareTipAudience[] = [
  'mother',
  'caregiver',
  'all',
];

export function titleizeCareTip(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function cleanCareTipInput(input: CareTipInput): CareTipInput {
  const blank = (v?: string | null) => {
    const t = (v || '').trim();
    return t.length ? t : null;
  };
  return {
    title: input.title.trim(),
    summary: blank(input.summary),
    body: input.body.trim(),
    category: input.category || 'other',
    audience: input.audience || 'mother',
    sortOrder: input.sortOrder ?? 0,
    isActive: input.isActive !== false,
    notifyAudience: Boolean(input.notifyAudience),
  };
}

export const emptyCareTipForm: CareTipInput = {
  title: '',
  summary: '',
  body: '',
  category: 'nutrition',
  audience: 'mother',
  sortOrder: 0,
  isActive: true,
  notifyAudience: false,
};

type CareTipFormProps = {
  initial?: CareTipInput;
  tipId?: number | null;
  existingImageUrl?: string | null;
  submitLabel: string;
  onSubmit: (payload: CareTipInput, pendingImage: File | null) => Promise<void>;
  onCancelHref: string;
};

export function CareTipForm({
  initial = emptyCareTipForm,
  tipId = null,
  existingImageUrl = null,
  submitLabel,
  onSubmit,
  onCancelHref,
}: CareTipFormProps) {
  const [form, setForm] = useState<CareTipInput>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [existingPreview, setExistingPreview] = useState<string | null>(null);
  const [hasExistingImage, setHasExistingImage] = useState(
    Boolean(existingImageUrl),
  );
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    setForm(initial);
  }, [initial]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    async function loadPreview() {
      setHasExistingImage(Boolean(existingImageUrl));
      if (!existingImageUrl) {
        setExistingPreview(null);
        return;
      }
      try {
        const blob = await fetchCareTipImageBlob(existingImageUrl);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setExistingPreview(objectUrl);
      } catch {
        if (!cancelled) setExistingPreview(null);
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [existingImageUrl]);

  useEffect(() => {
    return () => {
      if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    };
  }, [pendingPreview]);

  function clearImageSelection() {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingImage(null);
    setPendingPreview(null);
  }

  function onPickImage(file: File | null) {
    clearImageSelection();
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, WebP, or GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    setPendingImage(file);
    setPendingPreview(URL.createObjectURL(file));
    setError('');
  }

  async function onRemoveExistingImage() {
    if (tipId == null) return;
    if (!window.confirm('Remove the image from this tip?')) return;
    setImageBusy(true);
    try {
      await deleteCareTipImage(tipId);
      if (existingPreview) URL.revokeObjectURL(existingPreview);
      setExistingPreview(null);
      setHasExistingImage(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove image');
    } finally {
      setImageBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const payload = cleanCareTipInput(form);
    if (payload.title.length < 2 || payload.body.length < 10) {
      setError('Title and a longer body are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit(payload, pendingImage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save care tip');
      setSaving(false);
      return;
    }
    setSaving(false);
  }

  const previewSrc = pendingPreview || existingPreview;

  return (
    <form onSubmit={handleSubmit} className="grid" style={{ gap: 12 }}>
      {error ? <p className="error">{error}</p> : null}

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="tip-title">
          Title
        </label>
        <input
          id="tip-title"
          className="input"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
          maxLength={160}
        />
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="tip-summary">
          Short summary
        </label>
        <textarea
          id="tip-summary"
          className="input"
          rows={2}
          value={form.summary || ''}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
          maxLength={2000}
        />
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="tip-body">
          Full guidance
        </label>
        <textarea
          id="tip-body"
          className="input"
          rows={12}
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          required
          maxLength={20000}
        />
      </div>

      <div className="grid grid-2" style={{ gap: 12 }}>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="tip-category">
            Category
          </label>
          <select
            id="tip-category"
            className="input"
            value={form.category}
            onChange={(e) =>
              setForm({
                ...form,
                category: e.target.value as CareTipCategory,
              })
            }
          >
            {CARE_TIP_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {titleizeCareTip(category)}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="tip-audience">
            Audience
          </label>
          <select
            id="tip-audience"
            className="input"
            value={form.audience}
            onChange={(e) =>
              setForm({
                ...form,
                audience: e.target.value as CareTipAudience,
              })
            }
          >
            {CARE_TIP_AUDIENCES.map((audience) => (
              <option key={audience} value={audience}>
                {titleizeCareTip(audience)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="tip-sort">
          Sort order
        </label>
        <input
          id="tip-sort"
          className="input"
          type="number"
          min={0}
          max={9999}
          value={form.sortOrder ?? 0}
          onChange={(e) =>
            setForm({
              ...form,
              sortOrder: Number(e.target.value) || 0,
            })
          }
        />
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="tip-image">
          Image (optional)
        </label>
        <input
          id="tip-image"
          className="input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => onPickImage(e.target.files?.[0] || null)}
        />
        <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.75rem' }}>
          Upload a JPG, PNG, WebP, or GIF up to 5 MB.
        </p>
        {previewSrc ? (
          <div style={{ marginTop: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewSrc}
              alt="Care tip preview"
              style={{
                width: '100%',
                maxHeight: 240,
                objectFit: 'cover',
                borderRadius: 10,
                border: '1px solid var(--border, #e5e7eb)',
              }}
            />
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                marginTop: 8,
              }}
            >
              {pendingImage ? (
                <button
                  className="btn secondary"
                  type="button"
                  style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                  onClick={clearImageSelection}
                >
                  Clear selected file
                </button>
              ) : null}
              {!pendingImage && hasExistingImage && tipId != null ? (
                <button
                  className="btn secondary"
                  type="button"
                  style={{
                    fontSize: '0.75rem',
                    padding: '6px 10px',
                    color: '#b42318',
                  }}
                  disabled={imageBusy}
                  onClick={() => void onRemoveExistingImage()}
                >
                  {imageBusy ? 'Removing…' : 'Remove image'}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <label
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          fontSize: '0.875rem',
        }}
      >
        <input
          type="checkbox"
          checked={form.isActive !== false}
          onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
        />
        Active (visible on mobile)
      </label>

      <label
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          fontSize: '0.875rem',
        }}
      >
        <input
          type="checkbox"
          checked={Boolean(form.notifyAudience)}
          onChange={(e) =>
            setForm({ ...form, notifyAudience: e.target.checked })
          }
        />
        Notify audience after save
      </label>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" type="submit" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        <Link className="btn secondary" href={onCancelHref}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function careTipToForm(tip: CareTip): CareTipInput {
  return {
    title: tip.title,
    summary: tip.summary || '',
    body: tip.body,
    category: tip.category,
    audience: tip.audience,
    sortOrder: tip.sortOrder,
    isActive: tip.isActive,
    notifyAudience: false,
  };
}
