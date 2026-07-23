'use client';

import { useEffect, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  type AdBanner,
  type AdBannerInput,
  createAdBanner,
  deleteAdBanner,
  listAdBanners,
  updateAdBanner,
} from '@/lib/banners';

const emptyForm: AdBannerInput = {
  title: '',
  body: '',
  imageUrl: '',
  linkUrl: '',
  ctaLabel: '',
  placement: 'home',
  audience: 'all',
  sortOrder: 0,
  isActive: true,
  startsAt: '',
  endsAt: '',
};

function clean(input: AdBannerInput): AdBannerInput {
  const blank = (v?: string | null) => {
    const t = (v || '').trim();
    return t.length ? t : null;
  };
  return {
    title: input.title.trim(),
    body: blank(input.body),
    imageUrl: blank(input.imageUrl),
    linkUrl: blank(input.linkUrl),
    ctaLabel: blank(input.ctaLabel),
    placement: input.placement || 'home',
    audience: input.audience || 'all',
    sortOrder: Number(input.sortOrder || 0),
    isActive: input.isActive !== false,
    startsAt: blank(input.startsAt),
    endsAt: blank(input.endsAt),
  };
}

export default function BannersPage() {
  const [banners, setBanners] = useState<AdBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<AdBanner | null>(null);
  const [form, setForm] = useState<AdBannerInput>(emptyForm);
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('banner:manage'));

  async function load() {
    setLoading(true);
    try {
      setBanners(await listAdBanners());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load banners');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
  }

  function openEdit(banner: AdBanner) {
    setEditing(banner);
    setForm({
      title: banner.title,
      body: banner.body || '',
      imageUrl: banner.imageUrl || '',
      linkUrl: banner.linkUrl || '',
      ctaLabel: banner.ctaLabel || '',
      placement: banner.placement,
      audience: banner.audience,
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
      startsAt: banner.startsAt
        ? String(banner.startsAt).slice(0, 16).replace('T', ' ')
        : '',
      endsAt: banner.endsAt
        ? String(banner.endsAt).slice(0, 16).replace('T', ' ')
        : '',
    });
    setFormError('');
    setShowForm(true);
  }

  async function submit() {
    if (!form.title.trim()) {
      setFormError('Title is required');
      return;
    }
    if (!(form.imageUrl || '').trim()) {
      setFormError('Image URL is required for mobile ads');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = clean(form);
      if (editing) {
        await updateAdBanner(editing.id, payload);
      } else {
        await createAdBanner(payload);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save banner');
    } finally {
      setSaving(false);
    }
  }

  async function remove(banner: AdBanner) {
    if (!window.confirm(`Delete banner “${banner.title}”?`)) return;
    try {
      await deleteAdBanner(banner.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete banner');
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: 0 }}>Ad banners</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Image ads for the mobile home carousel. Set an Image URL for each
              banner — mobile only shows banners with images.
            </p>
          </div>
          {canManage ? (
            <button className="btn" type="button" onClick={openCreate}>
              New banner
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Banners</h2>
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && banners.length === 0 ? (
          <p className="muted">No banners yet.</p>
        ) : null}
        <div className="grid" style={{ gap: 12 }}>
          {banners.map((banner) => (
            <div
              key={banner.id}
              style={{
                border: '1px solid var(--border, #e5e7eb)',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong>{banner.title}</strong>
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {banner.placement} · {banner.audience} · order{' '}
                    {banner.sortOrder} · {banner.isActive ? 'active' : 'inactive'}
                  </p>
                </div>
                {canManage ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => openEdit(banner)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => remove(banner)}
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>
              {banner.body ? <p style={{ marginTop: 10 }}>{banner.body}</p> : null}
              {banner.imageUrl ? (
                <p className="muted" style={{ wordBreak: 'break-all' }}>
                  Image: {banner.imageUrl}
                </p>
              ) : null}
              {banner.linkUrl ? (
                <p className="muted" style={{ wordBreak: 'break-all' }}>
                  Link: {banner.linkUrl}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      {showForm ? (
        <div className="modal-backdrop" role="presentation">
          <div className="modal-panel" role="dialog" aria-modal="true">
            <div className="modal-header">
              <h3>{editing ? 'Edit banner' : 'New banner'}</h3>
              <button
                className="modal-close"
                type="button"
                onClick={() => setShowForm(false)}
              >
                ×
              </button>
            </div>
            {formError ? <p className="error">{formError}</p> : null}
            <form
              className="grid grid-2"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label className="label" htmlFor="banner-title">
                  Title
                </label>
                <input
                  id="banner-title"
                  className="input"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label className="label" htmlFor="banner-body">
                  Body
                </label>
                <textarea
                  id="banner-body"
                  className="input"
                  rows={3}
                  value={form.body || ''}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-image">
                  Image URL (required for mobile ads)
                </label>
                <input
                  id="banner-image"
                  className="input"
                  required
                  placeholder="https://…/banner.jpg"
                  value={form.imageUrl || ''}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-link">
                  Link URL
                </label>
                <input
                  id="banner-link"
                  className="input"
                  placeholder="https://…"
                  value={form.linkUrl || ''}
                  onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-cta">
                  CTA label
                </label>
                <input
                  id="banner-cta"
                  className="input"
                  placeholder="Learn more"
                  value={form.ctaLabel || ''}
                  onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-order">
                  Sort order
                </label>
                <input
                  id="banner-order"
                  className="input"
                  type="number"
                  min={0}
                  value={form.sortOrder ?? 0}
                  onChange={(e) =>
                    setForm({ ...form, sortOrder: Number(e.target.value || 0) })
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-placement">
                  Placement
                </label>
                <select
                  id="banner-placement"
                  className="input"
                  value={form.placement}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      placement: e.target.value as AdBanner['placement'],
                    })
                  }
                >
                  <option value="home">Home</option>
                  <option value="care">Care</option>
                  <option value="all">All</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-audience">
                  Audience
                </label>
                <select
                  id="banner-audience"
                  className="input"
                  value={form.audience}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      audience: e.target.value as AdBanner['audience'],
                    })
                  }
                >
                  <option value="all">All users</option>
                  <option value="mother">Mothers</option>
                  <option value="caregiver">Caregivers</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-starts">
                  Starts at
                </label>
                <input
                  id="banner-starts"
                  className="input"
                  placeholder="2026-07-23 09:00"
                  value={form.startsAt || ''}
                  onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="banner-ends">
                  Ends at
                </label>
                <input
                  id="banner-ends"
                  className="input"
                  placeholder="2026-08-01 18:00"
                  value={form.endsAt || ''}
                  onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={form.isActive !== false}
                    onChange={(e) =>
                      setForm({ ...form, isActive: e.target.checked })
                    }
                  />
                  <span className="muted">Active</span>
                </label>
              </div>
              <div
                style={{
                  gridColumn: '1 / -1',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 8,
                }}
              >
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button className="btn" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
