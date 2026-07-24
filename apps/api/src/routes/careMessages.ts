import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../middleware/auth';
import {
  getConversationById,
  getMessageById,
  getOrCreateConversation,
  listAllConversations,
  listConversationsForUser,
  listLinkedCaregiversForMother,
  listLinkedMothersForCaregiver,
  listMessages,
  sendMessage,
  usersAreLinked,
} from '../services/careMessageService';
import {
  createNotification,
  markNotificationsForResource,
} from '../services/notificationService';
import { writeAudit } from '../utils/audit';

const router = Router();

router.use(authenticate);
router.use(requirePermissions('message:use'));

const uploadsRoot = path.resolve(__dirname, '../../uploads/care-voice');
fs.mkdirSync(uploadsRoot, { recursive: true });

const voiceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadsRoot);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.m4a';
      const safeExt = ['.m4a', '.aac', '.mp3', '.wav', '.webm', '.ogg', '.caf'].includes(ext)
        ? ext
        : '.m4a';
      cb(null, `${randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.mimetype.startsWith('audio/') ||
      file.mimetype === 'application/octet-stream'
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('Only audio files are allowed'));
  },
});

function isMother(req: { user?: { roles: string[] } }) {
  return req.user!.roles.includes('mother');
}

function isCaregiver(req: { user?: { roles: string[] } }) {
  return req.user!.roles.includes('caregiver');
}

function canManageUsers(req: { user?: { permissions: string[] } }) {
  return req.user!.permissions.includes('user:manage');
}

function formatDurationLabel(durationMs: number | null | undefined) {
  if (!durationMs || durationMs <= 0) return 'Voice note';
  const totalSec = Math.round(durationMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, '0');
  return `Voice note (${mins}:${secs})`;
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

  if (isCaregiver(req) || canManageUsers(req)) {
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

router.get('/admin/conversations', requirePermissions('user:manage'), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  const facilityRaw = req.query.facilityId;
  let facilityId: number | null = null;
  if (typeof facilityRaw === 'string' && facilityRaw.trim()) {
    const parsedFacility = Number(facilityRaw);
    if (Number.isFinite(parsedFacility) && parsedFacility > 0) {
      facilityId = parsedFacility;
    }
  } else if (!req.user!.permissions.includes('patient:read_all')) {
    facilityId = req.user!.facilityId;
  }

  const rows = await listAllConversations({ q, facilityId });
  return res.json({
    conversations: rows.map((row) => ({
      id: row.id,
      motherUserId: row.mother_user_id,
      caregiverUserId: row.caregiver_user_id,
      motherName: row.mother_name,
      motherPhone: row.mother_phone,
      motherEmail: row.mother_email,
      caregiverName: row.caregiver_name,
      caregiverPhone: row.caregiver_phone,
      caregiverEmail: row.caregiver_email,
      facilityId: row.facility_id,
      facilityName: row.facility_name,
      lastMessageAt: row.last_message_at,
      lastBody: row.last_body,
      messageCount: row.message_count,
    })),
  });
});

router.get('/conversations', async (req, res) => {
  const rows = await listConversationsForUser(req.user!.id);
  return res.json({
    conversations: rows.map((row) => ({
      id: row.id,
      partnerUserId:
        row.mother_user_id === req.user!.id
          ? row.caregiver_user_id
          : row.mother_user_id,
      partnerName: row.partner_name,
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

  const partnerUserId = parsed.data.partnerUserId;
  let motherUserId: number;
  let caregiverUserId: number;

  if (isMother(req)) {
    motherUserId = req.user!.id;
    caregiverUserId = partnerUserId;
  } else if (isCaregiver(req)) {
    motherUserId = partnerUserId;
    caregiverUserId = req.user!.id;
  } else {
    return res.status(403).json({ error: 'Only mothers and caregivers can start care chats' });
  }

  const linked = await usersAreLinked(motherUserId, caregiverUserId);
  if (!linked) {
    return res.status(403).json({ error: 'Users are not linked for care messaging' });
  }

  const conversationId = await getOrCreateConversation(motherUserId, caregiverUserId);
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
    canManageUsers(req);
  if (!allowed) {
    return res.status(403).json({ error: 'Not allowed to view this conversation' });
  }

  const afterId = req.query.afterId ? Number(req.query.afterId) : undefined;
  const messages = await listMessages(conversationId, afterId);

  await markNotificationsForResource(
    req.user!.id,
    'care_conversation',
    conversationId,
  );

  return res.json({
    conversation: {
      id: conversation.id,
      motherUserId: conversation.mother_user_id,
      caregiverUserId: conversation.caregiver_user_id,
      motherName: conversation.mother_name,
      caregiverName: conversation.caregiver_name,
    },
    messages: messages.map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      senderUserId: m.sender_user_id,
      senderName: m.sender_name,
      sentByUserId: m.sent_by_user_id,
      sentByName: m.sent_by_name,
      body: m.body,
      messageType: m.message_type || 'text',
      mediaMime: m.media_mime,
      durationMs: m.duration_ms,
      hasMedia: Boolean(m.media_path),
      createdAt: m.created_at,
      mine: m.sender_user_id === req.user!.id,
      onBehalfOfMother:
        m.sent_by_user_id != null &&
        m.sender_user_id === conversation.mother_user_id,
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

  const isParticipant =
    conversation.mother_user_id === req.user!.id ||
    conversation.caregiver_user_id === req.user!.id;
  const asClinic = canManageUsers(req) && !isParticipant;

  if (!isParticipant && !canManageUsers(req)) {
    return res.status(403).json({ error: 'Not allowed to send in this conversation' });
  }

  const senderUserId = req.user!.id;

  const messageId = await sendMessage({
    conversationId,
    senderUserId,
    sentByUserId: null,
    body: parsed.data.body,
    messageType: 'text',
  });

  const notifyIds = asClinic
    ? [conversation.mother_user_id, conversation.caregiver_user_id]
    : [
        senderUserId === conversation.mother_user_id
          ? conversation.caregiver_user_id
          : conversation.mother_user_id,
      ];

  for (const userId of notifyIds) {
    await createNotification({
      userId,
      type: 'care_message',
      title: asClinic ? 'New care message from clinic' : 'New care message',
      message: parsed.data.body.slice(0, 140),
      resourceType: 'care_conversation',
      resourceId: conversationId,
      severity: 'info',
    });
  }

  if (asClinic) {
    await writeAudit({
      userId: req.user!.id,
      action: 'care_chat.send_as_clinic',
      resourceType: 'care_conversation',
      resourceId: conversationId,
      metadata: {
        messageId,
        motherUserId: conversation.mother_user_id,
        caregiverUserId: conversation.caregiver_user_id,
      },
    });
  }

  return res.status(201).json({ messageId, asClinic });
});

router.post(
  '/conversations/:id/voice',
  (req, res, next) => {
    voiceUpload.single('audio')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Upload failed' });
      }
      return next();
    });
  },
  async (req, res) => {
    const conversationId = Number(req.params.id);
    const conversation = await getConversationById(conversationId);
    if (!conversation) {
      if (req.file?.path) fs.unlink(req.file.path, () => undefined);
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const isParticipant =
      conversation.mother_user_id === req.user!.id ||
      conversation.caregiver_user_id === req.user!.id;
    const asClinic = canManageUsers(req) && !isParticipant;

    if (!isParticipant && !canManageUsers(req)) {
      if (req.file?.path) fs.unlink(req.file.path, () => undefined);
      return res.status(403).json({ error: 'Not allowed to send in this conversation' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const durationRaw = Number(req.body?.durationMs);
    const durationMs =
      Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.min(Math.round(durationRaw), 10 * 60 * 1000)
        : null;

    const relativePath = path.basename(req.file.path);
    const body = formatDurationLabel(durationMs);

    const messageId = await sendMessage({
      conversationId,
      senderUserId: req.user!.id,
      sentByUserId: null,
      body,
      messageType: 'voice',
      mediaPath: relativePath,
      mediaMime: req.file.mimetype || 'audio/mp4',
      durationMs,
    });

    const notifyIds = asClinic
      ? [conversation.mother_user_id, conversation.caregiver_user_id]
      : [
          req.user!.id === conversation.mother_user_id
            ? conversation.caregiver_user_id
            : conversation.mother_user_id,
        ];

    for (const userId of notifyIds) {
      await createNotification({
        userId,
        type: 'care_message',
        title: asClinic ? 'New voice note from clinic' : 'New voice note',
        message: body,
        resourceType: 'care_conversation',
        resourceId: conversationId,
        severity: 'info',
      });
    }

    return res.status(201).json({
      messageId,
      messageType: 'voice',
      durationMs,
      asClinic,
    });
  },
);

router.get('/messages/:messageId/media', async (req, res) => {
  const messageId = Number(req.params.messageId);
  const message = await getMessageById(messageId);
  if (!message || !message.media_path) {
    return res.status(404).json({ error: 'Media not found' });
  }

  const allowed =
    message.mother_user_id === req.user!.id ||
    message.caregiver_user_id === req.user!.id ||
    canManageUsers(req);
  if (!allowed) {
    return res.status(403).json({ error: 'Not allowed to access this media' });
  }

  const absolute = path.join(uploadsRoot, path.basename(message.media_path));
  if (!absolute.startsWith(uploadsRoot) || !fs.existsSync(absolute)) {
    return res.status(404).json({ error: 'Media file missing' });
  }

  res.setHeader('Content-Type', message.media_mime || 'audio/mp4');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.sendFile(absolute);
});

export default router;
