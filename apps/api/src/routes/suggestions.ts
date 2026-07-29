import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireAnyPermissions } from '../middleware/auth';
import { writeAudit } from '../utils/audit';
import {
  createSuggestion,
  listMySuggestions,
  listSuggestions,
  serializeSuggestion,
  updateSuggestionStatus,
} from '../services/suggestionService';

const router = Router();
router.use(authenticate);

const categorySchema = z.enum([
  'improvement',
  'bug',
  'feature',
  'content',
  'other',
]);

const statusSchema = z.enum([
  'new',
  'reviewed',
  'planned',
  'done',
  'dismissed',
]);

const createSchema = z.object({
  category: categorySchema.default('improvement'),
  message: z.string().trim().min(5).max(2000),
});

const updateSchema = z.object({
  status: statusSchema,
  adminNote: z.string().trim().max(2000).nullable().optional(),
});

/** Mobile: submit a suggestion. */
router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const suggestionId = await createSuggestion({
    userId: req.user!.id,
    category: parsed.data.category,
    message: parsed.data.message,
  });

  await writeAudit({
    userId: req.user!.id,
    action: 'suggestion.create',
    resourceType: 'app_suggestion',
    resourceId: suggestionId,
    metadata: { category: parsed.data.category },
  });

  return res.status(201).json({ suggestionId });
});

/** Mobile: list own suggestions. */
router.get('/mine', async (req, res) => {
  const rows = await listMySuggestions(req.user!.id);
  return res.json({ suggestions: rows.map(serializeSuggestion) });
});

/** Admin: list all suggestions. */
router.get(
  '/',
  requireAnyPermissions('pilot:read', 'user:manage'),
  async (req, res) => {
    const rows = await listSuggestions({
      status: String(req.query.status || 'all'),
      category: String(req.query.category || 'all'),
    });
    return res.json({ suggestions: rows.map(serializeSuggestion) });
  },
);

/** Admin: update status / note. */
router.patch(
  '/:id',
  requireAnyPermissions('pilot:read', 'user:manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid suggestion id' });
    }

    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const ok = await updateSuggestionStatus({
      id,
      status: parsed.data.status,
      adminNote: parsed.data.adminNote,
    });
    if (!ok) return res.status(404).json({ error: 'Suggestion not found' });

    await writeAudit({
      userId: req.user!.id,
      action: 'suggestion.update',
      resourceType: 'app_suggestion',
      resourceId: id,
      metadata: {
        status: parsed.data.status,
      },
    });

    return res.json({ ok: true });
  },
);

export default router;
