'use client';

import { useEffect, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  type Campaign,
  type CampaignCategory,
  type CampaignInput,
  createCampaign,
  deleteCampaign,
  listCampaigns,
  updateCampaign,
} from '@/lib/campaigns';

const CATEGORIES: CampaignCategory[] = [
  'cleanup',
  'conference',
  'health_outreach',
  'community',
  'other',
];

const emptyForm: CampaignInput = {
  title: '',
  summary: '',
  category: 'community',
  imageUrl: '',
  location: '',
  linkUrl: '',
  ctaLabel: '',
  audience: 'all',
  sortOrder: 0,
  isActive: true,
  startsAt: '',
  endsAt: '',
};

function clean(input: CampaignInput): CampaignInput {
  const blank = (v?: string | null) => {
    const t = (v || '').trim();
    return t.length ? t : null;
  };
  return {
    title: input.title.trim(),
    summary: blank(input.summary),
    category: input.category || 'other',
    imageUrl: blank(input.imageUrl),
    location: blank(input.location),
    linkUrl: blank(input.linkUrl),
    ctaLabel: blank(input.ctaLabel),
    audience: input.audience || 'all',
    sortOrder: Number(input.sortOrder || 0),
    isActive: input.isActive !== false,
    startsAt: blank(input.startsAt),
    endsAt: blank(input.endsAt),
  };
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [form, setForm] = useState<CampaignInput>(emptyForm);
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('campaign:manage'));

  async function load() {
    setLoading(true);
    try {
      setCampaigns(await listCampaigns());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load campaigns');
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

  function openEdit(campaign: Campaign) {
    setEditing(campaign);
    setForm({
      title: campaign.title,
      summary: campaign.summary || '',
      category: campaign.category,
      imageUrl: campaign.imageUrl || '',
      location: campaign.location || '',
      linkUrl: campaign.linkUrl || '',
      ctaLabel: campaign.ctaLabel || '',
      audience: campaign.audience,
      sortOrder: campaign.sortOrder,
      isActive: campaign.isActive,
      startsAt: campaign.startsAt
        ? String(campaign.startsAt).slice(0, 16).replace('T', ' ')
        : '',
      endsAt: campaign.endsAt
        ? String(campaign.endsAt).slice(0, 16).replace('T', ' ')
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
    setSaving(true);
    setFormError('');
    try {
      const payload = clean(form);
      if (editing) {
        await updateCampaign(editing.id, payload);
      } else {
        await createCampaign(payload);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save campaign');
    } finally {
      setSaving(false);
    }
  }

  async function remove(campaign: Campaign) {
    if (!window.confirm(`Delete campaign “${campaign.title}”?`)) return;
    try {
      await deleteCampaign(campaign.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete campaign');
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
            <h2 style={{ margin: 0 }}>Campaigns</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Clean-ups, women&apos;s conferences, and community events shown on
              the mobile home screen.
            </p>
          </div>
          {canManage ? (
            <button className="btn" type="button" onClick={openCreate}>
              New campaign
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>All campaigns</h2>
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && campaigns.length === 0 ? (
          <p className="muted">No campaigns yet.</p>
        ) : null}
        <div className="grid" style={{ gap: 12 }}>
          {campaigns.map((campaign) => (
            <div
              key={campaign.id}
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
                  <strong>{campaign.title}</strong>
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {titleize(campaign.category)} · {campaign.audience} · order{' '}
                    {campaign.sortOrder} ·{' '}
                    {campaign.isActive ? 'active' : 'inactive'}
                  </p>
                </div>
                {canManage ? (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => openEdit(campaign)}
                    >
                      Edit
                    </button>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => remove(campaign)}
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>
              {campaign.summary ? (
                <p style={{ marginTop: 10 }}>{campaign.summary}</p>
              ) : null}
              {campaign.location ? (
                <p className="muted">Location: {campaign.location}</p>
              ) : null}
              {campaign.imageUrl ? (
                <p className="muted" style={{ wordBreak: 'break-all' }}>
                  Image: {campaign.imageUrl}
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
              <h3>{editing ? 'Edit campaign' : 'New campaign'}</h3>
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
                <label className="label" htmlFor="campaign-title">
                  Title
                </label>
                <input
                  id="campaign-title"
                  className="input"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label className="label" htmlFor="campaign-summary">
                  Summary
                </label>
                <textarea
                  id="campaign-summary"
                  className="input"
                  rows={3}
                  value={form.summary || ''}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-category">
                  Category
                </label>
                <select
                  id="campaign-category"
                  className="input"
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as CampaignCategory,
                    })
                  }
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {titleize(category)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-audience">
                  Audience
                </label>
                <select
                  id="campaign-audience"
                  className="input"
                  value={form.audience}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      audience: e.target.value as Campaign['audience'],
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
                <label className="label" htmlFor="campaign-location">
                  Location
                </label>
                <input
                  id="campaign-location"
                  className="input"
                  value={form.location || ''}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-order">
                  Sort order
                </label>
                <input
                  id="campaign-order"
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
                <label className="label" htmlFor="campaign-image">
                  Image URL
                </label>
                <input
                  id="campaign-image"
                  className="input"
                  placeholder="https://…/campaign.jpg"
                  value={form.imageUrl || ''}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-link">
                  Link URL
                </label>
                <input
                  id="campaign-link"
                  className="input"
                  placeholder="https://…"
                  value={form.linkUrl || ''}
                  onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-cta">
                  CTA label
                </label>
                <input
                  id="campaign-cta"
                  className="input"
                  placeholder="Join now"
                  value={form.ctaLabel || ''}
                  onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-starts">
                  Starts at
                </label>
                <input
                  id="campaign-starts"
                  className="input"
                  placeholder="2026-08-01 09:00"
                  value={form.startsAt || ''}
                  onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="campaign-ends">
                  Ends at
                </label>
                <input
                  id="campaign-ends"
                  className="input"
                  placeholder="2026-08-01 13:00"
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
                  {saving ? 'Saving…' : 'Save campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
