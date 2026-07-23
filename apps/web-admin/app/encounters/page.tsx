'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getStoredUser } from '@/lib/api';

interface EncounterRow {
  id: number;
  patient_user_id: number;
  patient_name?: string;
  encounter_type: string;
  input_mode: string;
  status: string;
  risk_level?: string;
  recommended_action?: string;
  score?: number;
  started_at: string;
}

export default function EncountersPage() {
  const [encounters, setEncounters] = useState<EncounterRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [inputModeFilter, setInputModeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('encounter:create');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ encounters: EncounterRow[] }>('/encounters')
      .then((data) => setEncounters(data.encounters))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load encounters'),
      )
      .finally(() => setLoading(false));
  }, []);

  const encounterTypes = useMemo(
    () => Array.from(new Set(encounters.map((encounter) => encounter.encounter_type))).sort(),
    [encounters],
  );
  const riskLevels = useMemo(
    () =>
      Array.from(
        new Set(encounters.map((encounter) => encounter.risk_level).filter(Boolean)),
      ).sort() as string[],
    [encounters],
  );
  const statuses = useMemo(
    () => Array.from(new Set(encounters.map((encounter) => encounter.status))).sort(),
    [encounters],
  );
  const inputModes = useMemo(
    () => Array.from(new Set(encounters.map((encounter) => encounter.input_mode))).sort(),
    [encounters],
  );

  const filteredEncounters = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return encounters.filter((encounter) => {
      const matchesType =
        typeFilter === 'all' || encounter.encounter_type === typeFilter;
      const matchesRisk =
        riskFilter === 'all' || encounter.risk_level === riskFilter;
      const matchesStatus = statusFilter === 'all' || encounter.status === statusFilter;
      const matchesInputMode =
        inputModeFilter === 'all' || encounter.input_mode === inputModeFilter;
      const matchesSearch =
        normalizedSearch.length === 0 ||
        String(encounter.id).includes(normalizedSearch) ||
        String(encounter.patient_user_id).includes(normalizedSearch) ||
        encounter.patient_name?.toLowerCase().includes(normalizedSearch) ||
        encounter.recommended_action?.toLowerCase().includes(normalizedSearch);

      return (
        matchesType &&
        matchesRisk &&
        matchesStatus &&
        matchesInputMode &&
        matchesSearch
      );
    });
  }, [encounters, inputModeFilter, riskFilter, search, statusFilter, typeFilter]);

  const highRiskCount = encounters.filter((encounter) =>
    ['high', 'critical', 'emergency'].includes(encounter.risk_level || ''),
  ).length;
  const referredCount = encounters.filter(
    (encounter) =>
      encounter.status === 'referred' ||
      encounter.recommended_action === 'urgent_referral' ||
      encounter.recommended_action === 'emergency_referral',
  ).length;
  const childCount = encounters.filter(
    (encounter) => encounter.encounter_type === 'child',
  ).length;

  function clearFilters() {
    setTypeFilter('all');
    setRiskFilter('all');
    setStatusFilter('all');
    setInputModeFilter('all');
    setSearch('');
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 16,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Triage encounters</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Sessions visible to you based on your role scope (own, linked,
                facility, or all).
              </p>
            </div>
            {canCreate ? (
              <Link className="btn" href="/encounters/new">
                New encounter
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total encounters</h3>
            <p>{loading ? '—' : encounters.length}</p>
          </div>
          <div className="stat">
            <h3>High risk</h3>
            <p>{loading ? '—' : highRiskCount}</p>
          </div>
          <div className="stat">
            <h3>Referred</h3>
            <p>{loading ? '—' : referredCount}</p>
          </div>
          <div className="stat">
            <h3>Child cases</h3>
            <p>{loading ? '—' : childCount}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field">
              <label className="label" htmlFor="search">
                Search ID, patient, or action
              </label>
              <input
                id="search"
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search encounters"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="type-filter">
                Encounter type
              </label>
              <select
                id="type-filter"
                className="input"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All types</option>
                {encounterTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="risk-filter">
                Risk level
              </label>
              <select
                id="risk-filter"
                className="input"
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
              >
                <option value="all">All risks</option>
                {riskLevels.map((risk) => (
                  <option key={risk} value={risk}>
                    {risk}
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
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="input-mode-filter">
                Input mode
              </label>
              <select
                id="input-mode-filter"
                className="input"
                value={inputModeFilter}
                onChange={(e) => setInputModeFilter(e.target.value)}
              >
                <option value="all">All input modes</option>
                {inputModes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>
            <div
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-end',
                paddingBottom: 14,
              }}
            >
              <button className="btn secondary" type="button" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredEncounters.length} of {encounters.length} encounters.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading encounters…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Patient</th>
                <th>Type</th>
                <th>Input</th>
                <th>Risk</th>
                <th>Action</th>
                <th>Status</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredEncounters.length === 0 ? (
                <tr>
                  <td colSpan={8} className="muted">
                    No encounters match these filters.
                  </td>
                </tr>
              ) : (
                filteredEncounters.map((encounter) => (
                  <tr key={encounter.id}>
                    <td>
                      <Link href={`/encounters/${encounter.id}`}>
                        #{encounter.id}
                      </Link>
                    </td>
                    <td>{encounter.patient_name || `User ${encounter.patient_user_id}`}</td>
                    <td>{encounter.encounter_type}</td>
                    <td>{encounter.input_mode}</td>
                    <td>
                      {encounter.risk_level ? (
                        <span className={`badge ${encounter.risk_level}`}>
                          {encounter.risk_level}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {encounter.recommended_action?.replace('_', ' ') || '—'}
                    </td>
                    <td>{encounter.status}</td>
                    <td>{new Date(encounter.started_at).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
  );
}
