'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  listSuggestions,
  updateSuggestion,
  type AppSuggestion,
  type SuggestionStatus,
} from '@/lib/suggestions';

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusBadge(status: string) {
  if (status === 'new') return 'high';
  if (status === 'reviewed' || status === 'planned') return 'medium';
  if (status === 'done') return 'info';
  return '';
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

export default function SuggestionsPage() {
  const [suggestions, setSuggestions] = useState<AppSuggestion[]>([]);
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AppSuggestion | null>(null);
  const [note, setNote] = useState('');
  const [nextStatus, setNextStatus] = useState<SuggestionStatus>('reviewed');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const rows = await listSuggestions({ status, category });
      setSuggestions(rows);
      setError('');
      if (selected) {
        const refreshed = rows.find((row) => row.id === selected.id) || null;
        setSelected(refreshed);
        setNote(refreshed?.adminNote || '');
        setNextStatus(refreshed?.status || 'reviewed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load suggestions');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, category]);

  const counts = useMemo(() => {
    return {
      total: suggestions.length,
      newCount: suggestions.filter((row) => row.status === 'new').length,
      planned: suggestions.filter((row) => row.status === 'planned').length,
      done: suggestions.filter((row) => row.status === 'done').length,
    };
  }, [suggestions]);

  function openSuggestion(row: AppSuggestion) {
    setSelected(row);
    setNote(row.adminNote || '');
    setNextStatus(row.status === 'new' ? 'reviewed' : row.status);
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await updateSuggestion(selected.id, {
        status: nextStatus,
        adminNote: note.trim() || null,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update suggestion');
    } finally {
      setSaving(false);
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
          <div style={{ maxWidth: 720 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              Mobile suggestions
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Ideas and feedback submitted from the CliniVoice mobile app.
            </p>
          </div>
          <button
            className="btn secondary"
            type="button"
            onClick={() => void load()}
            disabled={loading}
            style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        <div className="metrics-row" style={{ marginTop: 16 }}>
          <span>
            <strong>{loading ? '—' : counts.total}</strong> total
          </span>
          <span>
            <strong>{loading ? '—' : counts.newCount}</strong> new
          </span>
          <span>
            <strong>{loading ? '—' : counts.planned}</strong> planned
          </span>
          <span>
            <strong>{loading ? '—' : counts.done}</strong> done
          </span>
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 16 }}>
          <p className="error" style={{ margin: 0 }}>
            {error}
          </p>
        </div>
      ) : null}

      <div className="card" style={{ padding: 16 }}>
        <div className="grid grid-2" style={{ gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="status-filter">
              Status
            </label>
            <select
              id="status-filter"
              className="input"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="new">New</option>
              <option value="reviewed">Reviewed</option>
              <option value="planned">Planned</option>
              <option value="done">Done</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="category-filter">
              Category
            </label>
            <select
              id="category-filter"
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              <option value="improvement">Improvement</option>
              <option value="bug">Bug</option>
              <option value="feature">Feature</option>
              <option value="content">Content</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-2" style={{ gap: 16, alignItems: 'start' }}>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Inbox</h3>
          {loading ? (
            <p className="muted" style={{ margin: 0 }}>
              Loading…
            </p>
          ) : null}
          {!loading && suggestions.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No suggestions yet.
            </p>
          ) : null}
          {!loading && suggestions.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>From</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((row) => (
                    <tr
                      key={row.id}
                      style={{
                        cursor: 'pointer',
                        background:
                          selected?.id === row.id ? 'rgba(15,118,110,0.08)' : undefined,
                      }}
                      onClick={() => openSuggestion(row)}
                    >
                      <td>
                        <strong>{row.userName || `User #${row.userId}`}</strong>
                        <div className="muted" style={{ fontSize: '0.75rem' }}>
                          {(row.message || '').slice(0, 72)}
                          {(row.message || '').length > 72 ? '…' : ''}
                        </div>
                      </td>
                      <td>{titleize(row.category)}</td>
                      <td>
                        <span className={`badge ${statusBadge(row.status)}`}>
                          {titleize(row.status)}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {formatWhen(row.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Details</h3>
          {!selected ? (
            <p className="muted" style={{ margin: 0 }}>
              Select a suggestion to review it.
            </p>
          ) : (
            <form onSubmit={onSave} className="grid" style={{ gap: 12 }}>
              <div>
                <p className="muted" style={{ margin: '0 0 4px', fontSize: '0.75rem' }}>
                  From
                </p>
                <strong>{selected.userName || `User #${selected.userId}`}</strong>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.8125rem' }}>
                  {[selected.userEmail, selected.userPhone, selected.facilityName]
                    .filter(Boolean)
                    .join(' · ') || 'No contact details'}
                </p>
              </div>
              <div>
                <p className="muted" style={{ margin: '0 0 4px', fontSize: '0.75rem' }}>
                  Category
                </p>
                <span className="badge info">{titleize(selected.category)}</span>
              </div>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 12,
                  background: '#fff',
                }}
              >
                <p className="muted" style={{ margin: '0 0 6px', fontSize: '0.75rem' }}>
                  Suggestion
                </p>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                  {selected.message}
                </p>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="suggestion-status">
                  Status
                </label>
                <select
                  id="suggestion-status"
                  className="input"
                  value={nextStatus}
                  onChange={(event) =>
                    setNextStatus(event.target.value as SuggestionStatus)
                  }
                >
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="planned">Planned</option>
                  <option value="done">Done</option>
                  <option value="dismissed">Dismissed</option>
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="suggestion-note">
                  Admin note
                </label>
                <textarea
                  id="suggestion-note"
                  className="input"
                  rows={4}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Internal note for the team"
                />
              </div>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save review'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
