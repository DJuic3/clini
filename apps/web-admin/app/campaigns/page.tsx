'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  type Campaign,
  type CampaignCategory,
  type CampaignInput,
  activateOnlyCampaign,
  createCampaign,
  deleteCampaign,
  listCampaigns,
  swapCampaignSortOrder,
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

function formatWhen(value: string | null) {
  if (!value) return '—';
  return String(value).slice(0, 16).replace('T', ' ');
}

function formatRange(startsAt: string | null, endsAt: string | null) {
  if (!startsAt && !endsAt) return null;
  if (startsAt && endsAt) return `${formatWhen(startsAt)} → ${formatWhen(endsAt)}`;
  if (startsAt) return `From ${formatWhen(startsAt)}`;
  return `Until ${formatWhen(endsAt)}`;
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [viewing, setViewing] = useState<Campaign | null>(null);
  const [form, setForm] = useState<CampaignInput>(emptyForm);
  const [deactivateOthers, setDeactivateOthers] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>(
    'all',
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | CampaignCategory>(
    'all',
  );
  const [audienceFilter, setAudienceFilter] = useState<
    'any' | Campaign['audience']
  >('any');
  const [imageFilter, setImageFilter] = useState<'all' | 'with' | 'without'>(
    'all',
  );
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('campaign:manage'));

  useEffect(() => {
    if (menuOpenId == null) return;

    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpenId(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpenId(null);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpenId]);

  const sortedCampaigns = useMemo(
    () =>
      [...campaigns].sort((a, b) => {
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.id - b.id;
      }),
    [campaigns],
  );

  const filteredCampaigns = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return sortedCampaigns.filter((campaign) => {
      const haystack = [
        campaign.title,
        campaign.summary,
        campaign.location,
        campaign.ctaLabel,
        campaign.category,
        campaign.audience,
        campaign.linkUrl,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesQuery =
        normalizedQuery.length === 0 || haystack.includes(normalizedQuery);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? campaign.isActive : !campaign.isActive);
      const matchesCategory =
        categoryFilter === 'all' || campaign.category === categoryFilter;
      const matchesAudience =
        audienceFilter === 'any' || campaign.audience === audienceFilter;
      const hasImage = Boolean(campaign.imageUrl?.trim());
      const matchesImage =
        imageFilter === 'all' ||
        (imageFilter === 'with' ? hasImage : !hasImage);

      return (
        matchesQuery &&
        matchesStatus &&
        matchesCategory &&
        matchesAudience &&
        matchesImage
      );
    });
  }, [
    sortedCampaigns,
    query,
    statusFilter,
    categoryFilter,
    audienceFilter,
    imageFilter,
  ]);

  const activeCount = campaigns.filter((campaign) => campaign.isActive).length;
  const inactiveCount = campaigns.length - activeCount;
  const filtersActive =
    query.trim().length > 0 ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    audienceFilter !== 'any' ||
    imageFilter !== 'all';

  function clearFilters() {
    setQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setAudienceFilter('any');
    setImageFilter('all');
  }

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
    setForm({
      ...emptyForm,
      sortOrder:
        sortedCampaigns.length > 0
          ? Math.max(...sortedCampaigns.map((c) => c.sortOrder)) + 1
          : 0,
    });
    setDeactivateOthers(false);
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
    setDeactivateOthers(false);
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
      let campaignId = editing?.id;
      if (editing) {
        await updateCampaign(editing.id, payload);
      } else {
        const created = await createCampaign(payload);
        campaignId = created.campaignId;
      }

      if (payload.isActive && deactivateOthers && campaignId) {
        const latest = await listCampaigns();
        await activateOnlyCampaign(campaignId, latest);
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

  async function move(campaign: Campaign, direction: -1 | 1) {
    const index = sortedCampaigns.findIndex((item) => item.id === campaign.id);
    const swapWith = sortedCampaigns[index + direction];
    if (!swapWith) return;

    setBusyId(campaign.id);
    try {
      await swapCampaignSortOrder(campaign, swapWith);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder campaigns');
    } finally {
      setBusyId(null);
    }
  }

  async function setActive(campaign: Campaign, isActive: boolean) {
    setBusyId(campaign.id);
    try {
      await updateCampaign(campaign.id, { isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update campaign');
    } finally {
      setBusyId(null);
    }
  }

  async function makeOnlyActive(campaign: Campaign) {
    if (
      !window.confirm(
        `Activate “${campaign.title}” and make all other campaigns inactive?`,
      )
    ) {
      return;
    }
    setBusyId(campaign.id);
    try {
      await activateOnlyCampaign(campaign.id, campaigns);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update campaigns');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>Campaigns</h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Clean-ups, conferences, and community events on the mobile home
              screen.
            </p>
          </div>
          {canManage ? (
            <button
              className="btn"
              type="button"
              onClick={openCreate}
              style={{ fontSize: '0.875rem' }}
            >
              New campaign
            </button>
          ) : null}
        </div>

        <div className="metrics-row" style={{ marginTop: 16 }}>
          <span>
            <strong>{loading ? '—' : campaigns.length}</strong> total
          </span>
          <span>
            <strong>{loading ? '—' : activeCount}</strong> active
          </span>
          <span>
            <strong>{loading ? '—' : inactiveCount}</strong> inactive
          </span>
          <span>
            <strong>{loading ? '—' : filteredCampaigns.length}</strong> matching
          </span>
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="grid grid-4" style={{ marginBottom: 12 }}>
          <div className="field" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label
              className="label"
              htmlFor="campaign-search"
              style={{ fontSize: '0.8rem' }}
            >
              Search
            </label>
            <input
              id="campaign-search"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              placeholder="Title, summary, location, CTA…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="campaign-status-filter"
              style={{ fontSize: '0.8rem' }}
            >
              Status
            </label>
            <select
              id="campaign-status-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="campaign-category-filter"
              style={{ fontSize: '0.8rem' }}
            >
              Category
            </label>
            <select
              id="campaign-category-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | CampaignCategory)
              }
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleize(category)}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="campaign-audience-filter"
              style={{ fontSize: '0.8rem' }}
            >
              Audience
            </label>
            <select
              id="campaign-audience-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={audienceFilter}
              onChange={(e) =>
                setAudienceFilter(
                  e.target.value as 'any' | Campaign['audience'],
                )
              }
            >
              <option value="any">Any audience</option>
              <option value="all">All users</option>
              <option value="mother">Mothers</option>
              <option value="caregiver">Caregivers</option>
              <option value="staff">Staff</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="campaign-image-filter"
              style={{ fontSize: '0.8rem' }}
            >
              Image
            </label>
            <select
              id="campaign-image-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={imageFilter}
              onChange={(e) =>
                setImageFilter(e.target.value as 'all' | 'with' | 'without')
              }
            >
              <option value="all">Any</option>
              <option value="with">Has image</option>
              <option value="without">No image</option>
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <button
            className="btn secondary"
            type="button"
            onClick={clearFilters}
            disabled={!filtersActive}
            style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
          >
            Clear filters
          </button>
          <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
            Showing {filteredCampaigns.length} of {campaigns.length}
            {canManage ? ' · Use ↑↓ to change mobile display order' : ''}
          </p>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="card" style={{ padding: 18 }}>
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && filteredCampaigns.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {campaigns.length === 0
              ? 'No campaigns yet. Create one to show events on mobile.'
              : 'No campaigns match these filters.'}
          </p>
        ) : null}

        <div className="campaign-list">
          {filteredCampaigns.map((campaign) => {
            const globalIndex = sortedCampaigns.findIndex(
              (item) => item.id === campaign.id,
            );
            const when = formatRange(campaign.startsAt, campaign.endsAt);
            const busy = busyId === campaign.id;

            return (
              <article
                key={campaign.id}
                className={`campaign-row${campaign.isActive ? '' : ' is-inactive'}`}
              >
                {canManage ? (
                  <div className="campaign-sort">
                    <button
                      className="btn secondary"
                      type="button"
                      title="Move up"
                      disabled={busy || globalIndex <= 0}
                      onClick={() => move(campaign, -1)}
                    >
                      ↑
                    </button>
                    <button
                      className="btn secondary"
                      type="button"
                      title="Move down"
                      disabled={
                        busy || globalIndex >= sortedCampaigns.length - 1
                      }
                      onClick={() => move(campaign, 1)}
                    >
                      ↓
                    </button>
                  </div>
                ) : (
                  <div />
                )}

                {campaign.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="campaign-thumb"
                    src={campaign.imageUrl}
                    alt=""
                  />
                ) : (
                  <div className="campaign-thumb campaign-thumb--empty">
                    No image
                  </div>
                )}

                <div className="campaign-main">
                  <div className="campaign-title-row">
                    <strong>{campaign.title}</strong>
                    <span
                      className={`badge ${campaign.isActive ? 'ok' : 'warn'}`}
                    >
                      {campaign.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <span className="badge">{titleize(campaign.category)}</span>
                  </div>

                  {campaign.summary ? (
                    <p className="campaign-summary">{campaign.summary}</p>
                  ) : null}

                  <div className="campaign-meta">
                    <span>Audience: {titleize(campaign.audience)}</span>
                    <span>Order #{campaign.sortOrder}</span>
                    {campaign.location ? (
                      <span>{campaign.location}</span>
                    ) : null}
                    {when ? <span>{when}</span> : null}
                  </div>
                </div>

                <div
                  className="campaign-actions"
                  ref={menuOpenId === campaign.id ? menuRef : undefined}
                >
                  <div className="menu-dropdown">
                    <button
                      className="btn secondary"
                      type="button"
                      aria-expanded={menuOpenId === campaign.id}
                      aria-haspopup="menu"
                      disabled={busy}
                      onClick={() =>
                        setMenuOpenId((current) =>
                          current === campaign.id ? null : campaign.id,
                        )
                      }
                    >
                      Actions ▾
                    </button>
                    {menuOpenId === campaign.id ? (
                      <div className="menu-dropdown__panel" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpenId(null);
                            setViewing(campaign);
                          }}
                        >
                          View
                        </button>
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpenId(null);
                                openEdit(campaign);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={() => {
                                setMenuOpenId(null);
                                setActive(campaign, !campaign.isActive);
                              }}
                            >
                              {campaign.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={busy}
                              onClick={() => {
                                setMenuOpenId(null);
                                makeOnlyActive(campaign);
                              }}
                            >
                              Only this active
                            </button>
                            <div className="menu-dropdown__divider" />
                            <button
                              type="button"
                              role="menuitem"
                              className="is-danger"
                              onClick={() => {
                                setMenuOpenId(null);
                                remove(campaign);
                              }}
                            >
                              Delete
                            </button>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {viewing ? (
        <div className="modal-backdrop" role="presentation">
          <div className="modal-panel" role="dialog" aria-modal="true">
            <div className="modal-header">
              <div>
                <h3 style={{ marginBottom: 4 }}>Campaign details</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                  {titleize(viewing.category)} · {titleize(viewing.audience)}
                </p>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={() => setViewing(null)}
              >
                ×
              </button>
            </div>
            {viewing.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={viewing.imageUrl}
                alt={viewing.title}
                style={{
                  width: '100%',
                  maxHeight: 240,
                  objectFit: 'cover',
                  borderRadius: 12,
                  marginBottom: 14,
                  border: '1px solid var(--border)',
                }}
              />
            ) : null}
            <div className="campaign-title-row" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>{viewing.title}</h2>
              <span className={`badge ${viewing.isActive ? 'ok' : 'warn'}`}>
                {viewing.isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            {viewing.summary ? (
              <p style={{ marginTop: 0, lineHeight: 1.45 }}>{viewing.summary}</p>
            ) : null}
            <div className="grid grid-2" style={{ gap: 12 }}>
              <div>
                <div className="label">Location</div>
                <div>{viewing.location || '—'}</div>
              </div>
              <div>
                <div className="label">CTA</div>
                <div>{viewing.ctaLabel || '—'}</div>
              </div>
              <div>
                <div className="label">Starts</div>
                <div>{formatWhen(viewing.startsAt)}</div>
              </div>
              <div>
                <div className="label">Ends</div>
                <div>{formatWhen(viewing.endsAt)}</div>
              </div>
              <div>
                <div className="label">Sort order</div>
                <div>#{viewing.sortOrder}</div>
              </div>
              <div>
                <div className="label">Audience</div>
                <div>{titleize(viewing.audience)}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="label">Image URL</div>
                <div style={{ wordBreak: 'break-all' }}>
                  {viewing.imageUrl || '—'}
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="label">Link URL</div>
                <div style={{ wordBreak: 'break-all' }}>
                  {viewing.linkUrl || '—'}
                </div>
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 8,
                marginTop: 16,
              }}
            >
              {canManage ? (
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => {
                    setViewing(null);
                    openEdit(viewing);
                  }}
                >
                  Edit
                </button>
              ) : null}
              <button
                className="btn"
                type="button"
                onClick={() => setViewing(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
              {form.isActive !== false ? (
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label
                    style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                  >
                    <input
                      type="checkbox"
                      checked={deactivateOthers}
                      onChange={(e) => setDeactivateOthers(e.target.checked)}
                    />
                    <span className="muted">
                      Make all other campaigns inactive
                    </span>
                  </label>
                </div>
              ) : null}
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
