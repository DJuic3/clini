import fs from 'fs';
import path from 'path';

export interface RagHit {
  docId: string;
  source: string;
  sourceType: 'qa' | 'protocol' | string;
  score: number;
  metadata: {
    id?: string;
    answer?: string;
    next_action?: string;
    red_flags?: string[];
    intent?: string;
    question?: string;
    domain?: string;
    tags?: string[];
    [key: string]: unknown;
  };
  textPreview?: string;
}

interface VectorRow {
  doc_id: string;
  source: string;
  source_type: string;
  metadata?: RagHit['metadata'];
  text_preview?: string;
  vector: number[];
}

interface VectorizerBundle {
  vocabulary: Record<string, number>;
  idf: number[];
  svdComponents: number[][]; // shape: [dim][vocab]
  dim: number;
  sublinear_tf?: boolean;
}

let cachedRows: VectorRow[] | null = null;
let cachedMatrix: Float32Array[] | null = null;
let cachedBundle: VectorizerBundle | null = null;

function indexDir() {
  return path.resolve(__dirname, '../../../../ml/rag/index');
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9]+/g) || []).filter(
    (token) => token.length > 1,
  );
}

function loadVectors(): VectorRow[] {
  if (cachedRows) return cachedRows;
  const file = path.join(indexDir(), 'vectors.json');
  if (!fs.existsSync(file)) {
    cachedRows = [];
    cachedMatrix = [];
    return cachedRows;
  }
  cachedRows = JSON.parse(fs.readFileSync(file, 'utf8')) as VectorRow[];
  cachedMatrix = cachedRows.map((row) => Float32Array.from(row.vector));
  return cachedRows;
}

function loadBundle(): VectorizerBundle | null {
  if (cachedBundle) return cachedBundle;
  const file = path.join(indexDir(), 'query_encoder.json');
  if (!fs.existsSync(file)) return null;
  cachedBundle = JSON.parse(fs.readFileSync(file, 'utf8')) as VectorizerBundle;
  return cachedBundle;
}

function encodeQuery(question: string): Float32Array | null {
  const bundle = loadBundle();
  if (!bundle) return null;
  const { vocabulary, idf, svdComponents, dim } = bundle;
  const sublinear = Boolean((bundle as VectorizerBundle & { sublinear_tf?: boolean }).sublinear_tf);
  const counts = new Map<string, number>();
  const tokens = tokenize(question);
  for (let i = 0; i < tokens.length; i += 1) {
    counts.set(tokens[i], (counts.get(tokens[i]) || 0) + 1);
    if (i + 1 < tokens.length) {
      const bigram = `${tokens[i]} ${tokens[i + 1]}`;
      counts.set(bigram, (counts.get(bigram) || 0) + 1);
    }
  }

  const tfidf = new Float32Array(idf.length);
  for (const [term, count] of counts) {
    const idx = vocabulary[term];
    if (idx === undefined) continue;
    const tf = sublinear ? 1 + Math.log(count) : count;
    tfidf[idx] = tf * idf[idx];
  }

  // Match sklearn TfidfVectorizer norm='l2' before SVD.
  let tfNorm = 0;
  for (let i = 0; i < tfidf.length; i += 1) tfNorm += tfidf[i] * tfidf[i];
  tfNorm = Math.sqrt(tfNorm) || 1;
  for (let i = 0; i < tfidf.length; i += 1) tfidf[i] /= tfNorm;

  const dense = new Float32Array(dim);
  for (let d = 0; d < dim; d += 1) {
    const component = svdComponents[d];
    let sum = 0;
    for (let v = 0; v < component.length; v += 1) {
      const weight = tfidf[v];
      if (weight) sum += weight * component[v];
    }
    dense[d] = sum;
  }

  let norm = 0;
  for (let i = 0; i < dense.length; i += 1) norm += dense[i] * dense[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dense.length; i += 1) dense[i] /= norm;
  return dense;
}

function cosine(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += a[i] * b[i];
  return sum;
}

export function ragIndexAvailable(): boolean {
  return (
    fs.existsSync(path.join(indexDir(), 'vectors.json')) &&
    fs.existsSync(path.join(indexDir(), 'query_encoder.json'))
  );
}

export function retrieveRag(
  question: string,
  options?: { topK?: number; sourceType?: 'qa' | 'protocol' },
): RagHit[] {
  const rows = loadVectors();
  const matrix = cachedMatrix || [];
  const query = encodeQuery(question);
  if (!query || rows.length === 0) return [];

  const scored: Array<{ row: VectorRow; score: number }> = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (options?.sourceType && row.source_type !== options.sourceType) continue;
    scored.push({ row, score: cosine(query, matrix[i]) });
  }
  scored.sort((a, b) => b.score - a.score);
  const topK = options?.topK ?? 5;
  return scored.slice(0, topK).map(({ row, score }) => ({
    docId: row.doc_id,
    source: row.source,
    sourceType: row.source_type,
    score,
    metadata: row.metadata || {},
    textPreview: row.text_preview,
  }));
}

export function answerFromRag(question: string): {
  answer: string;
  nextAction: string;
  redFlags: string[];
  matchedId: string | null;
  score: number;
  retrieval: 'rag';
  hits: RagHit[];
} | null {
  if (!ragIndexAvailable()) return null;
  const hits = retrieveRag(question, { topK: 5 });
  const qaHit = hits.find(
    (hit) => hit.sourceType === 'qa' && hit.metadata.answer && hit.score >= 0.12,
  );
  if (!qaHit?.metadata.answer) return null;

  return {
    answer: String(qaHit.metadata.answer),
    nextAction: String(qaHit.metadata.next_action || 'Follow the guidance and seek care if unsure.'),
    redFlags: Array.isArray(qaHit.metadata.red_flags)
      ? qaHit.metadata.red_flags.map(String)
      : [],
    matchedId: qaHit.metadata.id ? String(qaHit.metadata.id) : null,
    score: qaHit.score,
    retrieval: 'rag',
    hits,
  };
}

/** Test helper / hot-reload after re-ingest. */
export function clearRagCache() {
  cachedRows = null;
  cachedMatrix = null;
  cachedBundle = null;
}
