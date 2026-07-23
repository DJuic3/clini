'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  createWard,
  listFacilityOptions,
  listWardOptions,
  type FacilityOption,
  type WardOption,
  updateWard,
} from '@/lib/user-admin';

export default function WardsPage() {
  const [wards, setWards] = useState<WardOption[]>([]);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WardOption | null>(null);
  const [form, setForm] = useState({
    facilityId: '',
    name: '',
    code: '',
    description: '',
    isActive: true,
  });
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('ward:manage'));

  async function load() {
    setLoading(true);
    try {
      const [wardRows, facilityRows] = await Promise.all([
        listWardOptions({ includeInactive: true }),
        listFacilityOptions(),
      ]);
      setWards(wardRows);
      setFacilities(facilityRows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load wards');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return wards.filter((ward) => {
      const matchesFacility =
        facilityFilter === 'all' || String(ward.facilityId) === facilityFilter;
      const matchesSearch =
        needle.length === 0 ||
        `${ward.name} ${ward.code || ''} ${ward.facilityName || ''}`
          .toLowerCase()
          .includes(needle);
      return matchesFacility && matchesSearch;
    });
  }, [facilityFilter, search, wards]);

  function openCreate() {
    setEditing(null);
    setForm({
      facilityId: facilities[0] ? String(facilities[0].id) : '',
      name: '',
      code: '',
      description: '',
      isActive: true,
    });
    setFormError('');
    setShowForm(true);
  }

  function openEdit(ward: WardOption) {
    setEditing(ward);
    setForm({
      facilityId: String(ward.facilityId),
      name: ward.name,
      code: ward.code || '',
      description: '',
      isActive: Boolean(ward.isActive),
    });
    setFormError('');
    setShowForm(true);
  }

  async function submit() {
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        facilityId: Number(form.facilityId),
        name: form.name.trim(),
        code: form.code.trim() || null,
        description: form.description.trim() || null,
        isActive: form.isActive,
      };
      if (editing) {
        await updateWard(editing.id, payload);
      } else {
        await createWard(payload);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save ward');
    } finally {
      setSaving(false);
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
            <h2 style={{ margin: 0 }}>Wards</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Each ward belongs to one facility. Caregivers can be assigned to one
              or more wards and only see patients in those wards.
            </p>
          </div>
          {canManage ? (
            <button className="btn" type="button" onClick={openCreate}>
              Add ward
            </button>
          ) : null}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Filters</h2>
        <div className="grid grid-4">
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label className="label" htmlFor="ward-search">
              Search
            </label>
            <input
              id="ward-search"
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Ward, code, facility"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="facility-filter">
              Facility
            </label>
            <select
              id="facility-filter"
              className="input"
              value={facilityFilter}
              onChange={(event) => setFacilityFilter(event.target.value)}
            >
              <option value="all">All facilities</option>
              {facilities.map((facility) => (
                <option key={facility.id} value={String(facility.id)}>
                  {facility.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Showing {filtered.length} of {wards.length} wards.
        </p>
      </div>

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading wards…</p> : null}
        <table className="table">
          <thead>
            <tr>
              <th>Ward</th>
              <th>Facility</th>
              <th>Code</th>
              <th>Caregivers</th>
              <th>Patients</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No wards match these filters.
                </td>
              </tr>
            ) : (
              filtered.map((ward) => (
                <tr key={ward.id}>
                  <td>{ward.name}</td>
                  <td>{ward.facilityName || '—'}</td>
                  <td>{ward.code || '—'}</td>
                  <td>{ward.caregiverCount ?? 0}</td>
                  <td>{ward.patientCount ?? 0}</td>
                  <td>{ward.isActive ? 'Active' : 'Inactive'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Link
                        className="btn secondary"
                        href={`/wards/${ward.id}`}
                        style={{ padding: '6px 10px' }}
                      >
                        View
                      </Link>
                      {canManage ? (
                        <button
                          className="btn"
                          type="button"
                          style={{ padding: '6px 10px' }}
                          onClick={() => openEdit(ward)}
                        >
                          Edit
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setShowForm(false)}
        >
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{editing ? 'Edit ward' : 'Add ward'}</h3>
              <button
                className="modal-close"
                type="button"
                aria-label="Close"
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
              <div className="field">
                <label className="label" htmlFor="ward-facility">
                  Facility
                </label>
                <select
                  id="ward-facility"
                  className="input"
                  required
                  value={form.facilityId}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      facilityId: event.target.value,
                    }))
                  }
                >
                  <option value="">Select facility</option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={String(facility.id)}>
                      {facility.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="ward-name">
                  Ward name
                </label>
                <input
                  id="ward-name"
                  className="input"
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="ward-code">
                  Code
                </label>
                <input
                  id="ward-code"
                  className="input"
                  value={form.code}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, code: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="ward-active">
                  Status
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    id="ward-active"
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        isActive: event.target.checked,
                      }))
                    }
                  />
                  <span className="muted">Active</span>
                </label>
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label" htmlFor="ward-description">
                  Description
                </label>
                <textarea
                  id="ward-description"
                  className="input"
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                />
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn" type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save ward'}
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
