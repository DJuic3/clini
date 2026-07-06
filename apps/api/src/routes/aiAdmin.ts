import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions, requirePermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';

const router = Router();
router.use(authenticate);

function qaDir() {
  const candidates = [
    path.resolve(process.cwd(), 'data/qa'),
    path.resolve(process.cwd(), '../../data/qa'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || candidates[0];
}

function readJsonl(filePath: string) {
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter(Boolean) as Record<string, unknown>[];
}

router.get(
  '/datasets',
  requireAnyPermissions('patient:read_facility', 'user:manage'),
  async (_req, res) => {
  const dir = qaDir();
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((file) => file.endsWith('.jsonl'))
    : [];
  const datasets = files.map((file) => {
    const fullPath = path.join(dir, file);
    const records = readJsonl(fullPath);
    return {
      file,
      records: records.length,
      intents: new Set(records.map((record) => String(record.intent || 'unknown'))).size,
      domains: Array.from(new Set(records.map((record) => String(record.domain || 'unknown')))),
    };
  });
  return res.json({ datasets });
});

router.get(
  '/records',
  requireAnyPermissions('patient:read_facility', 'user:manage'),
  async (req, res) => {
  const dir = qaDir();
  const q = String(req.query.q || '').toLowerCase();
  const fileFilter = String(req.query.file || '');
  const files = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((file) => file.endsWith('.jsonl'))
        .filter((file) => !fileFilter || file === fileFilter)
    : [];
  const records = files.flatMap((file) =>
    readJsonl(path.join(dir, file)).map((record) => ({ ...record, file })),
  );
  const filtered = q
    ? records.filter((record) => JSON.stringify(record).toLowerCase().includes(q))
    : records;
  return res.json({ records: filtered.slice(0, 200) });
});

router.post('/imports', requirePermissions('protocol:manage'), async (req, res) => {
  const schema = z.object({
    filename: z
      .string()
      .regex(/^[a-z0-9_-]+\.jsonl$/i)
      .optional(),
    jsonl: z.string().min(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const lines = parsed.data.jsonl.split(/\r?\n/).filter(Boolean);
  const records: Record<string, unknown>[] = [];
  for (const [index, line] of lines.entries()) {
    try {
      const record = JSON.parse(line) as Record<string, unknown>;
      if (!record.question || !record.answer) {
        throw new Error('Each record needs question and answer fields');
      }
      records.push(record);
    } catch (err) {
      return res.status(400).json({
        error: `Line ${index + 1}: ${
          err instanceof Error ? err.message : 'Invalid JSON'
        }`,
      });
    }
  }

  const dir = qaDir();
  fs.mkdirSync(dir, { recursive: true });
  const filename =
    parsed.data.filename ||
    `admin_import_${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}.jsonl`;
  const filePath = path.join(dir, filename);
  if (fs.existsSync(filePath)) {
    return res.status(409).json({ error: 'A dataset with this filename already exists' });
  }

  fs.writeFileSync(
    filePath,
    records.map((record) => JSON.stringify(record)).join('\n') + '\n',
    'utf8',
  );

  await writeAudit({
    userId: req.user!.id,
    action: 'ai_knowledge.import',
    resourceType: 'ai_dataset',
    metadata: { filename, records: records.length },
  });

  return res.status(201).json({ filename, records: records.length });
});

export default router;
