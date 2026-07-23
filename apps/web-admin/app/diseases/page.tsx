'use client';

import { useEffect, useMemo, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  type ChildhoodDisease,
  createChildhoodDisease,
  listChildhoodDiseases,
  titleize,
  updateChildhoodDisease,
} from '@/lib/child-records';

const CATEGORIES = [
  'respiratory',
  'gastrointestinal',
  'infectious',
  'nutritional',
  'neurological',
  'skin',
  'other',
] as const;

const emptyForm = {
  code: '',
  name: '',
  category: 'infectious',
  description: '',
  commonSymptoms: '',
  isActive: true,
};

export default function DiseasesPage() {
  const [diseases, setDiseases] = useState<ChildhoodDisease[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<ChildhoodDisease | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('disease:manage'));

  async function load() {
    setLoading(true);
    try {
      setDiseases(await listChildhoodDiseases({ includeInactive: true }));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load diseases');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return diseases.filter((disease) => {
      const active = Boolean(disease.is_active);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? active : !active);
      const matchesCategory =
        categoryFilter === 'all' || disease.category === categoryFilter;
      const matchesSearch =
        needle.length === 0 ||
        `${disease.name} ${disease.code} ${disease.description || ''} ${
          disease.common_symptoms || ''
        }`
          .toLowerCase()
          .includes(needle);
      return matchesStatus && matchesCategory && matchesSearch;
    });
  }, [categoryFilter, diseases, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setShowForm(true);
  }

  function openEdit(disease: ChildhoodDisease) {
    setEditing(disease);
    setForm({
      code: disease.code,
      name: disease.name,
      category: disease.category,
      description: disease.description || '',
      commonSymptoms: disease.common_symptoms || '',
      isActive: Boolean(disease.is_active),
    });
    setFormError('');
    setShowForm(true);
  }

  async function submit() {
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim() || null,
        commonSymptoms: form.commonSymptoms.trim() || null,
        isActive: form.isActive,
      };
      if (editing) {
        await updateChildhoodDisease(editing.id, payload);
      } else {
        await createChildhoodDisease(payload);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save disease');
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
            <h2 style={{ margin: 0 }}>Childhood diseases</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Reference catalog used when recording sick child assessments and
              past illnesses.
            </p>
          </div>
          {canManage ? (
            <button className="btn" type="button" onClick={openCreate}>
              Add disease
            </button>
          ) : null}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Filters</h2>
        <div className="grid grid-4">
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label className="label" htmlFor="disease-search">
              Search
            </label>
            <input
              id="disease-search"
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, code, symptoms"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="category-filter">
              Category
            </label>
            <select
              id="category-filter"
              className="input"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleize(category)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="status-filter">
              Status
            </label>
            <select
              id="status-filter"
              className="input"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Showing {filtered.length} of {diseases.length} diseases.
        </p>
      </div>

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading diseases…</p> : null}
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Code</th>
              <th>Category</th>
              <th>Common symptoms</th>
              <th>Status</th>
              {canManage ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 6 : 5} className="muted">
                  No diseases match these filters.
                </td>
              </tr>
            ) : (
              filtered.map((disease) => (
                <tr key={disease.id}>
                  <td>{disease.name}</td>
                  <td>{disease.code}</td>
                  <td>{titleize(disease.category)}</td>
                  <td>{disease.common_symptoms || '—'}</td>
                  <td>{disease.is_active ? 'Active' : 'Inactive'}</td>
                  {canManage ? (
                    <td>
                      <button
                        className="btn secondary"
                        type="button"
                        style={{ padding: '6px 10px' }}
                        onClick={() => openEdit(disease)}
                      >
                        Edit
                      </button>
                    </td>
                  ) : null}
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
            aria-labelledby="disease-form-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="disease-form-title">
                {editing ? 'Edit disease' : 'Add disease'}
              </h3>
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
                <label className="label" htmlFor="disease-name">
                  Name
                </label>
                <input
                  id="disease-name"
                  className="input"
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="disease-code">
                  Code
                </label>
                <input
                  id="disease-code"
                  className="input"
                  required
                  value={form.code}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, code: event.target.value }))
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="disease-category">
                  Category
                </label>
                <select
                  id="disease-category"
                  className="input"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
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
                <label className="label" htmlFor="disease-active">
                  Status
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    id="disease-active"
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        isActive: event.target.checked,
                      }))
                    }
                  />
                  <span className="muted">Active in catalogs</span>
                </label>
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label" htmlFor="disease-symptoms">
                  Common symptoms
                </label>
                <textarea
                  id="disease-symptoms"
                  className="input"
                  rows={3}
                  value={form.commonSymptoms}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      commonSymptoms: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label" htmlFor="disease-description">
                  Description
                </label>
                <textarea
                  id="disease-description"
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
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn" type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save disease'}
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
