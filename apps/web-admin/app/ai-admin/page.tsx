'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import {
  importAiJsonl,
  listAiDatasets,
  searchAiRecords,
  testAssistantQuestion,
} from '@/lib/admin-suite';

type Dataset = Awaited<ReturnType<typeof listAiDatasets>>[number];

export default function AiAdminPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [records, setRecords] = useState<Array<Record<string, unknown>>>([]);
  const [query, setQuery] = useState('');
  const [selectedFile, setSelectedFile] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<Record<string, unknown> | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [importFilename, setImportFilename] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAiDatasets()
      .then(setDatasets)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load datasets'),
      );
  }, []);

  useEffect(() => {
    searchAiRecords(query, selectedFile)
      .then(setRecords)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to search records'),
      );
  }, [query, selectedFile]);

  const totals = useMemo(
    () => ({
      records: datasets.reduce((sum, dataset) => sum + dataset.records, 0),
      files: datasets.length,
      intents: datasets.reduce((sum, dataset) => sum + dataset.intents, 0),
    }),
    [datasets],
  );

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
    setPreviewError('');
    const lines = previewText.split(/\r?\n/).filter(Boolean);
    try {
      lines.forEach((line) => {
        const record = JSON.parse(line);
        if (!record.question || !record.answer) {
          throw new Error('Each record needs question and answer fields.');
        }
      });
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Invalid JSONL');
      return false;
    }
    setPreviewError(lines.length ? `Validated ${lines.length} JSONL records.` : 'Paste JSONL records to preview.');
    return lines.length > 0;
  }

  async function importRecords() {
    if (!previewImport()) return;
    setLoading(true);
    try {
      const result = await importAiJsonl(previewText, importFilename);
      setPreviewError(`Imported ${result.records} records into ${result.filename}.`);
      setPreviewText('');
      setImportFilename('');
      setDatasets(await listAiDatasets());
      setRecords(await searchAiRecords(query, selectedFile));
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        {error ? <p className="error">{error}</p> : null}
        <div className="stats-grid">
          <div className="stat">
            <span>Datasets</span>
            <strong>{totals.files}</strong>
          </div>
          <div className="stat">
            <span>Records</span>
            <strong>{totals.records}</strong>
          </div>
          <div className="stat">
            <span>Intent groups</span>
            <strong>{totals.intents}</strong>
          </div>
        </div>

        <section className="card">
          <h2>Knowledge Inventory</h2>
          <div className="table-wrap">
            <table className="data-table">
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
                    <td>{dataset.domains.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>Search Knowledge Records</h2>
          <div className="filters">
            <input
              className="input"
              placeholder="Search question, answer, intent..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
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
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Question</th>
                  <th>Answer</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record, index) => (
                  <tr key={`${record.file}-${index}`}>
                    <td>{String(record.file || '—')}</td>
                    <td>{String(record.question || record.prompt || '—')}</td>
                    <td>{String(record.answer || record.response || '—')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>Test Question Runner</h2>
          <form onSubmit={runQuestion} className="filters">
            <input
              className="input"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask the assistant a test question"
              required
            />
            <button className="btn" type="submit" disabled={loading}>
              {loading ? 'Testing...' : 'Run test'}
            </button>
          </form>
          {answer ? (
            <pre className="code-card">{JSON.stringify(answer, null, 2)}</pre>
          ) : null}
        </section>

        <section className="card">
          <h2>Training Data Import Preview</h2>
          <p className="muted">
            Paste JSONL here to validate structure before adding it to training
            data. This preview does not write files.
          </p>
          <textarea
            className="input"
            rows={6}
            value={previewText}
            onChange={(event) => setPreviewText(event.target.value)}
            placeholder='{"question":"...","answer":"..."}'
          />
          <input
            className="input"
            value={importFilename}
            onChange={(event) => setImportFilename(event.target.value)}
            placeholder="Optional filename, e.g. maternal_skin_questions.jsonl"
          />
          <button className="btn secondary" type="button" onClick={previewImport}>
            Validate preview
          </button>
          <button className="btn" type="button" onClick={importRecords} disabled={loading}>
            {loading ? 'Importing...' : 'Import validated JSONL'}
          </button>
          {previewError ? <p className="muted">{previewError}</p> : null}
        </section>
      </div>
    </AppShell>
  );
}
