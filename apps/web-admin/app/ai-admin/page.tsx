'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AiAdminCharts from '@/components/AiAdminCharts';
import {
  importAiJsonl,
  listAiDatasets,
  searchAiRecords,
  testAssistantQuestion,
} from '@/lib/admin-suite';

type Dataset = Awaited<ReturnType<typeof listAiDatasets>>[number];
type AiTab = 'overview' | 'knowledge' | 'test' | 'import';

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function AiAdminPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [query, setQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<Record<string, unknown> | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [importFilename, setImportFilename] = useState('');
  const [previewMessage, setPreviewMessage] = useState('');
  const [previewIsError, setPreviewIsError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingDatasets, setLoadingDatasets] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<AiTab>('overview');

  async function refreshDatasets() {
    setLoadingDatasets(true);
    try {
      setDatasets(await listAiDatasets());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load datasets');
    } finally {
      setLoadingDatasets(false);
    }
  }

  useEffect(() => {
    void refreshDatasets();
  }, []);

  useEffect(() => {
    if (tab !== 'knowledge') return;
    searchAiRecords(query, selectedFile)
      .then(setRecords)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to search records'),
      );
  }, [query, selectedFile, tab]);

  const totals = useMemo(() => {
    const domains = new Set<string>();
    for (const dataset of datasets) {
      for (const domain of dataset.domains) domains.add(domain || 'unknown');
    }
    return {
      records: datasets.reduce((sum, dataset) => sum + dataset.records, 0),
      files: datasets.length,
      intents: datasets.reduce((sum, dataset) => sum + dataset.intents, 0),
      domains: domains.size,
    };
  }, [datasets]);

  async function runQuestion(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      setAnswer(await testAssistantQuestion(question));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Question test failed');
    } finally {
      setLoading(false);
    }
  }

  function previewImport() {
    setPreviewMessage('');
    setPreviewIsError(false);
    const lines = previewText.split(/\r?\n/).filter(Boolean);
    try {
      lines.forEach((line) => {
        const record = JSON.parse(line);
        if (!record.question || !record.answer) {
          throw new Error('Each record needs question and answer fields.');
        }
      });
    } catch (err) {
      setPreviewIsError(true);
      setPreviewMessage(err instanceof Error ? err.message : 'Invalid JSONL');
      return false;
    }
    if (!lines.length) {
      setPreviewIsError(true);
      setPreviewMessage('Paste JSONL records to preview.');
      return false;
    }
    setPreviewMessage(`Validated ${lines.length} JSONL records.`);
    return true;
  }

  async function importRecords() {
    if (!previewImport()) return;
    setLoading(true);
    try {
      const result = await importAiJsonl(previewText, importFilename);
      setPreviewIsError(false);
      setPreviewMessage(
        `Imported ${result.records} records into ${result.filename}.`,
      );
      setPreviewText('');
      setImportFilename('');
      await refreshDatasets();
      if (tab === 'knowledge') {
        setRecords(await searchAiRecords(query, selectedFile));
      }
    } catch (err) {
      setPreviewIsError(true);
      setPreviewMessage(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  }

  const answerText = String(answer?.answer || '');
  const nextAction = String(answer?.nextAction || '');
  const redFlags = Array.isArray(answer?.redFlags)
    ? answer.redFlags.map(String).filter(Boolean)
    : [];
  const matchedId = answer?.matchedId == null ? '' : String(answer.matchedId);
  const score =
    typeof answer?.score === 'number' ? answer.score : Number(answer?.score || 0);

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
              AI knowledge admin
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Review training datasets, search Q&amp;A knowledge, test the
              assistant, and import new JSONL records used by CliniVoice
              guidance.
            </p>
          </div>
          <button
            className="btn secondary"
            type="button"
            onClick={() => void refreshDatasets()}
            disabled={loadingDatasets}
            style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
          >
            {loadingDatasets ? 'Refreshing…' : 'Refresh datasets'}
          </button>
        </div>

        <div className="metrics-row" style={{ marginTop: 16 }}>
          <span>
            <strong>{loadingDatasets ? '—' : totals.files}</strong> datasets
          </span>
          <span>
            <strong>{loadingDatasets ? '—' : totals.records}</strong> records
          </span>
          <span>
            <strong>{loadingDatasets ? '—' : totals.intents}</strong> intents
          </span>
          <span>
            <strong>{loadingDatasets ? '—' : totals.domains}</strong> domains
          </span>
        </div>

        <div
          className="tabs"
          style={{ marginTop: 18 }}
          role="tablist"
          aria-label="AI admin sections"
        >
          {(
            [
              ['overview', 'Overview'],
              ['knowledge', 'Knowledge'],
              ['test', 'Test assistant'],
              ['import', 'Import'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`tab-button ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 16 }}>
          <p className="error" style={{ margin: 0 }}>
            {error}
          </p>
        </div>
      ) : null}

      {tab === 'overview' ? (
        loadingDatasets ? (
          <div className="card" style={{ padding: 18 }}>
            <p className="muted" style={{ margin: 0 }}>
              Loading charts…
            </p>
          </div>
        ) : (
          <>
            <AiAdminCharts datasets={datasets} />
            <div className="card" style={{ padding: 18 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>
                Dataset inventory
              </h3>
              {datasets.length === 0 ? (
                <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                  No knowledge files found in the training data folder.
                </p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="table table-compact">
                    <thead>
                      <tr>
                        <th>Dataset</th>
                        <th>Records</th>
                        <th>Intents</th>
                        <th>Domains</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datasets.map((dataset) => (
                        <tr key={dataset.file}>
                          <td>{dataset.file}</td>
                          <td>{dataset.records}</td>
                          <td>{dataset.intents}</td>
                          <td>
                            {dataset.domains.length
                              ? dataset.domains.map(titleize).join(', ')
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )
      ) : null}

      {tab === 'knowledge' ? (
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>
            Search knowledge records
          </h3>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: '0.8125rem' }}>
            Find questions and answers across imported training files.
          </p>
          <div className="grid grid-2" style={{ marginBottom: 14, gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="ai-search">
                Search
              </label>
              <input
                id="ai-search"
                className="input"
                placeholder="Question, answer, intent…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="ai-file">
                Dataset
              </label>
              <select
                id="ai-file"
                className="input"
                value={selectedFile}
                onChange={(event) => setSelectedFile(event.target.value)}
              >
                <option value="">All datasets</option>
                {datasets.map((dataset) => (
                  <option value={dataset.file} key={dataset.file}>
                    {dataset.file}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {records.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              No matching records.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table table-compact">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Question</th>
                    <th>Answer</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record, index) => (
                    <tr key={`${String(record.file)}-${index}`}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {String(record.file || '—')}
                      </td>
                      <td style={{ minWidth: 180 }}>
                        {String(record.question || record.prompt || '—')}
                      </td>
                      <td style={{ minWidth: 220 }}>
                        {String(record.answer || record.response || '—')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'test' ? (
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>
            Test assistant
          </h3>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: '0.8125rem' }}>
            Run a live question against the same assistant used by mobile and
            voice tools.
          </p>
          <form
            onSubmit={runQuestion}
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
          >
            <input
              className="input"
              style={{ flex: '1 1 280px' }}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a maternal or under-5 health question"
              required
            />
            <button className="btn" type="submit" disabled={loading}>
              {loading ? 'Testing…' : 'Run test'}
            </button>
          </form>

          {answer ? (
            <div className="grid" style={{ gap: 12, marginTop: 16 }}>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                {matchedId ? (
                  <span className="badge info">Match: {matchedId}</span>
                ) : (
                  <span className="badge medium">No strong match</span>
                )}
                <span className="badge">{`Score ${Number.isFinite(score) ? score : '—'}`}</span>
              </div>
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 14,
                  background: '#fff',
                }}
              >
                <p
                  className="muted"
                  style={{ margin: '0 0 6px', fontSize: '0.75rem', fontWeight: 700 }}
                >
                  Answer
                </p>
                <p style={{ margin: 0, lineHeight: 1.5 }}>
                  {answerText || 'No answer returned.'}
                </p>
              </div>
              {nextAction ? (
                <div
                  style={{
                    border: '1px solid #99f6e4',
                    borderRadius: 12,
                    padding: 14,
                    background: '#f0fdfa',
                  }}
                >
                  <p
                    style={{
                      margin: '0 0 6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#0f766e',
                    }}
                  >
                    What to do next
                  </p>
                  <p style={{ margin: 0, lineHeight: 1.5, color: '#115e59' }}>
                    {nextAction}
                  </p>
                </div>
              ) : null}
              {redFlags.length > 0 ? (
                <div
                  style={{
                    border: '1px solid #fecaca',
                    borderRadius: 12,
                    padding: 14,
                    background: '#fef2f2',
                  }}
                >
                  <p
                    style={{
                      margin: '0 0 6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#b91c1c',
                    }}
                  >
                    Watch for
                  </p>
                  <p style={{ margin: 0, lineHeight: 1.5, color: '#991b1b' }}>
                    {redFlags.join(', ')}
                  </p>
                </div>
              ) : null}
              <details>
                <summary className="muted" style={{ cursor: 'pointer' }}>
                  Raw response
                </summary>
                <pre className="code-card" style={{ marginTop: 8 }}>
                  {JSON.stringify(answer, null, 2)}
                </pre>
              </details>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'import' ? (
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>
            Import training JSONL
          </h3>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: '0.8125rem' }}>
            Paste JSONL records with <code>question</code> and{' '}
            <code>answer</code> fields. Validate first, then import into the
            knowledge folder.
          </p>
          <div className="field">
            <label className="label" htmlFor="ai-jsonl">
              JSONL content
            </label>
            <textarea
              id="ai-jsonl"
              className="input"
              rows={8}
              value={previewText}
              onChange={(event) => setPreviewText(event.target.value)}
              placeholder='{"question":"...","answer":"...","intent":"...","domain":"..."}'
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="ai-filename">
              Filename (optional)
            </label>
            <input
              id="ai-filename"
              className="input"
              value={importFilename}
              onChange={(event) => setImportFilename(event.target.value)}
              placeholder="maternal_skin_questions.jsonl"
            />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn secondary"
              type="button"
              onClick={previewImport}
            >
              Validate preview
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => void importRecords()}
              disabled={loading}
            >
              {loading ? 'Importing…' : 'Import validated JSONL'}
            </button>
          </div>
          {previewMessage ? (
            <p
              className={previewIsError ? 'error' : 'muted'}
              style={{ margin: '12px 0 0', fontSize: '0.875rem' }}
            >
              {previewMessage}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
