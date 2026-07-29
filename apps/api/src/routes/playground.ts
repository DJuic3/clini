import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { writeAudit } from '../utils/audit';
import { searchPlayground } from '../services/playgroundService';

const router = Router();
router.use(authenticate);

const searchSchema = z.object({
  query: z.string().trim().min(2).max(400),
});

router.post('/search', async (req, res) => {
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  try {
    const result = await searchPlayground(parsed.data.query);
    await writeAudit({
      userId: req.user!.id,
      action: 'playground.search',
      resourceType: 'playground',
      metadata: {
        query: result.query.slice(0, 200),
        provider: result.provider,
        sourceCount: result.sources.length,
      },
    });
    return res.json(result);
  } catch (err) {
    console.error('Playground search error:', err);
    return res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Could not search the internet right now. Please try again.',
    });
  }
});

export default router;
