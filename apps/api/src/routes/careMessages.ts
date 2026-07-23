import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getConversationById,
  getOrCreateConversation,
  listConversationsForUser,
  listLinkedCaregiversForMother,
  listLinkedMothersForCaregiver,
  listMessages,
  sendMessage,
  usersAreLinked,
} from '../services/careMessageService';
import { createNotification } from '../services/notificationService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);
router.use(requirePermissions('message:use'));

function isMother(req: { user?: { roles: string[] } }) {
  return req.user!.roles.includes('mother');
}

function isCaregiver(req: { user?: { roles: string[] } }) {
  return req.user!.roles.includes('caregiver');
}

router.get('/partners', async (req, res) => {
  if (isMother(req)) {
    const partners = await listLinkedCaregiversForMother(req.user!.id);
    return res.json({
      partners: partners.map((p) => ({
        id: p.id,
        fullName: p.full_name,
        phone: p.phone,
        email: p.email,
        relationship: p.relationship,
        role: 'caregiver',
      })),
    });
  }

  if (isCaregiver(req) || req.user!.permissions.includes('user:manage')) {
    const partners = await listLinkedMothersForCaregiver(req.user!.id);
    return res.json({
      partners: partners.map((p) => ({
        id: p.id,
        fullName: p.full_name,
        phone: p.phone,
        email: p.email,
        relationship: p.relationship,
        role: 'mother',
      })),
    });
  }

  return res.json({ partners: [] });
});

router.get('/conversations', async (req, res) => {
  const rows = await listConversationsForUser(req.user!.id, isMother(req));
  return res.json({
    conversations: rows.map((row) => ({
      id: row.id,
      motherUserId: row.mother_user_id,
      caregiverUserId: row.caregiver_user_id,
      partnerName: row.partner_name,
      partnerPhone: row.partner_phone,
      lastMessageAt: row.last_message_at,
      lastBody: row.last_body,
    })),
  });
});

router.post('/conversations', async (req, res) => {
  const schema = z.object({
    partnerUserId: z.number().int().positive(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  let motherUserId: number;
  let caregiverUserId: number;

  if (isMother(req)) {
    motherUserId = req.user!.id;
    caregiverUserId = parsed.data.partnerUserId;
  } else if (isCaregiver(req)) {
    motherUserId = parsed.data.partnerUserId;
    caregiverUserId = req.user!.id;
  } else {
    return res.status(403).json({ error: 'Only mothers and caregivers can start chat' });
  }

  const linked = await usersAreLinked(motherUserId, caregiverUserId);
  if (!linked && !req.user!.permissions.includes('user:manage')) {
    return res.status(403).json({ error: 'You can only chat with linked care partners' });
  }

  const conversationId = await getOrCreateConversation(motherUserId, caregiverUserId);
  await writeAudit({
    userId: req.user!.id,
    action: 'care_chat.open',
    resourceType: 'care_conversation',
    resourceId: conversationId,
    metadata: { motherUserId, caregiverUserId },
  });

  return res.status(201).json({ conversationId });
});

router.get('/conversations/:id/messages', async (req, res) => {
  const conversationId = Number(req.params.id);
  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  const allowed =
    conversation.mother_user_id === req.user!.id ||
    conversation.caregiver_user_id === req.user!.id ||
    req.user!.permissions.includes('user:manage');
  if (!allowed) {
    return res.status(403).json({ error: 'Not allowed to view this conversation' });
  }

  const afterId = req.query.afterId ? Number(req.query.afterId) : undefined;
  const messages = await listMessages(conversationId, afterId);
  return res.json({
    messages: messages.map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      senderUserId: m.sender_user_id,
      senderName: m.sender_name,
      body: m.body,
      createdAt: m.created_at,
      mine: m.sender_user_id === req.user!.id,
    })),
  });
});

router.post('/conversations/:id/messages', async (req, res) => {
  const conversationId = Number(req.params.id);
  const schema = z.object({
    body: z.string().trim().min(1).max(4000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  const allowed =
    conversation.mother_user_id === req.user!.id ||
    conversation.caregiver_user_id === req.user!.id;
  if (!allowed) {
    return res.status(403).json({ error: 'Not allowed to send in this conversation' });
  }

  const messageId = await sendMessage({
    conversationId,
    senderUserId: req.user!.id,
    body: parsed.data.body,
  });

  const recipientId =
    conversation.mother_user_id === req.user!.id
      ? conversation.caregiver_user_id
      : conversation.mother_user_id;

  await createNotification({
    userId: recipientId,
    type: 'care_message',
    title: 'New care message',
    message: parsed.data.body.slice(0, 140),
    resourceType: 'care_conversation',
    resourceId: conversationId,
    severity: 'info',
  });

  return res.status(201).json({ messageId });
});

export default router;
