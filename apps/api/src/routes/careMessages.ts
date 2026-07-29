import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import multer, { type FileFilterCallback } from 'multer';
import { Router, type Request, type Response, type NextFunction } from 'express';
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

const uploadsRoot = path.resolve(__dirname, '../../uploads/care-media');
const legacyVoiceRoot = path.resolve(__dirname, '../../uploads/care-voice');
fs.mkdirSync(uploadsRoot, { recursive: true });
fs.mkdirSync(legacyVoiceRoot, { recursive: true });

type UploadedRequest = Request & { file?: Express.Multer.File };
type CareMediaType = 'voice' | 'image' | 'file';

const ALLOWED_AUDIO_EXT = ['.m4a', '.aac', '.mp3', '.wav', '.webm', '.ogg', '.caf'];
const ALLOWED_IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic'];
const ALLOWED_FILE_EXT = [
  ...ALLOWED_AUDIO_EXT,
  ...ALLOWED_IMAGE_EXT,
  '.pdf',
  '.doc',
  '.docx',
  '.txt',
  '.csv',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
];

function detectMediaType(mime: string, originalName: string): CareMediaType {
  if (mime.startsWith('audio/')) return 'voice';
  if (mime.startsWith('image/')) return 'image';
  const ext = path.extname(originalName || '').toLowerCase();
  if (ALLOWED_AUDIO_EXT.includes(ext)) return 'voice';
  if (ALLOWED_IMAGE_EXT.includes(ext)) return 'image';
  return 'file';
}

function safeUploadExt(originalName: string, mime: string, mediaType: CareMediaType) {
  const ext = path.extname(originalName || '').toLowerCase();
  if (ALLOWED_FILE_EXT.includes(ext)) return ext;
  if (mediaType === 'voice') return '.m4a';
  if (mediaType === 'image') {
    if (mime.includes('png')) return '.png';
    if (mime.includes('webp')) return '.webp';
    if (mime.includes('gif')) return '.gif';
    return '.jpg';
  }
  return '.bin';
}

const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (
      _req: Request,
      _file: Express.Multer.File,
      cb: (error: Error | null, destination: string) => void,
    ) => {
      cb(null, uploadsRoot);
    },
    filename: (
      _req: Request,
      file: Express.Multer.File,
      cb: (error: Error | null, filename: string) => void,
    ) => {
      const mediaType = detectMediaType(file.mimetype || '', file.originalname || '');
      const ext = safeUploadExt(file.originalname || '', file.mimetype || '', mediaType);
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    cb: FileFilterCallback,
  ) => {
    const mime = file.mimetype || '';
    const ext = path.extname(file.originalname || '').toLowerCase();
    const ok =
      mime.startsWith('audio/') ||
      mime.startsWith('image/') ||
      mime === 'application/pdf' ||
      mime === 'application/octet-stream' ||
      mime.startsWith('text/') ||
      mime.includes('officedocument') ||
      mime.includes('msword') ||
      mime.includes('excel') ||
      mime.includes('powerpoint') ||
      mime === 'application/zip' ||
      ALLOWED_FILE_EXT.includes(ext);
    if (ok) {
      cb(null, true);
      return;
    }
    cb(new Error('Unsupported attachment type'));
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

function mediaPreviewBody(input: {
  mediaType: CareMediaType;
  originalName: string;
  durationMs: number | null;
  caption?: string | null;
}) {
  const caption = input.caption?.trim();
  if (caption) return caption.slice(0, 4000);
  if (input.mediaType === 'voice') return formatDurationLabel(input.durationMs);
  if (input.mediaType === 'image') return 'Photo';
  return input.originalName?.trim() || 'Attachment';
}

async function assertCanSend(
  req: Request,
  conversationId: number,
): Promise<
  | {
      ok: true;
      conversation: NonNullable<Awaited<ReturnType<typeof getConversationById>>>;
      asClinic: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    return { ok: false, status: 404, error: 'Conversation not found' };
  }
  const isParticipant =
    conversation.mother_user_id === req.user!.id ||
    conversation.caregiver_user_id === req.user!.id;
  const asClinic = canManageUsers(req) && !isParticipant;
  if (!isParticipant && !canManageUsers(req)) {
    return { ok: false, status: 403, error: 'Not allowed to send in this conversation' };
  }
  return { ok: true, conversation, asClinic };
}

async function notifyCareMessage(input: {
  conversation: NonNullable<Awaited<ReturnType<typeof getConversationById>>>;
  senderUserId: number;
  asClinic: boolean;
  title: string;
  message: string;
  conversationId: number;
}) {
  const notifyIds = input.asClinic
    ? [input.conversation.mother_user_id, input.conversation.caregiver_user_id]
    : [
        input.senderUserId === input.conversation.mother_user_id
          ? input.conversation.caregiver_user_id
          : input.conversation.mother_user_id,
      ];
  for (const userId of notifyIds) {
    await createNotification({
      userId,
      type: 'care_message',
      title: input.title,
      message: input.message.slice(0, 140),
      resourceType: 'care_conversation',
      resourceId: input.conversationId,
      severity: 'info',
    });
  }
}

router.get('/partners', async (req, res) => {
  const mapPartner = (
    p: Awaited<ReturnType<typeof listLinkedCaregiversForMother>>[number],
    role: string,
  ) => ({
    id: p.id,
    fullName: p.full_name,
    phone: p.phone,
    email: p.email,
    relationship: p.relationship,
    role,
    facilityName: p.facility_name,
    wardName: p.caregiver_ward_names || p.ward_name,
    languagePref: p.language_pref,
    isActive: Boolean(p.is_active),
  });

  if (isMother(req)) {
    const partners = await listLinkedCaregiversForMother(req.user!.id);
    return res.json({
      partners: partners.map((p) => mapPartner(p, 'caregiver')),
    });
  }

  if (isCaregiver(req) || canManageUsers(req)) {
    const partners = await listLinkedMothersForCaregiver(req.user!.id);
    return res.json({
      partners: partners.map((p) => mapPartner(p, 'mother')),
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
  try {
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

    const viewerIsMother = conversation.mother_user_id === req.user!.id;
    const partnerWard = viewerIsMother
      ? conversation.caregiver_ward_names || conversation.caregiver_ward_name
      : conversation.mother_ward_name;

    return res.json({
      conversation: {
        id: conversation.id,
        motherUserId: conversation.mother_user_id,
        caregiverUserId: conversation.caregiver_user_id,
        motherName: conversation.mother_name,
        motherPhone: conversation.mother_phone,
        motherEmail: conversation.mother_email,
        motherFacilityName: conversation.mother_facility_name,
        motherWardName: conversation.mother_ward_name,
        motherLanguagePref: conversation.mother_language_pref,
        motherIsActive: Boolean(conversation.mother_is_active),
        caregiverName: conversation.caregiver_name,
        caregiverPhone: conversation.caregiver_phone,
        caregiverEmail: conversation.caregiver_email,
        caregiverFacilityName: conversation.caregiver_facility_name,
        caregiverWardName:
          conversation.caregiver_ward_names || conversation.caregiver_ward_name,
        caregiverLanguagePref: conversation.caregiver_language_pref,
        caregiverIsActive: Boolean(conversation.caregiver_is_active),
        partnerUserId: viewerIsMother
          ? conversation.caregiver_user_id
          : conversation.mother_user_id,
        partnerName: viewerIsMother
          ? conversation.caregiver_name
          : conversation.mother_name,
        partnerPhone: viewerIsMother
          ? conversation.caregiver_phone
          : conversation.mother_phone,
        partnerEmail: viewerIsMother
          ? conversation.caregiver_email
          : conversation.mother_email,
        partnerRole: viewerIsMother ? 'caregiver' : 'mother',
        partnerFacilityName: viewerIsMother
          ? conversation.caregiver_facility_name
          : conversation.mother_facility_name,
        partnerWardName: partnerWard,
        partnerLanguagePref: viewerIsMother
          ? conversation.caregiver_language_pref
          : conversation.mother_language_pref,
        partnerIsActive: viewerIsMother
          ? Boolean(conversation.caregiver_is_active)
          : Boolean(conversation.mother_is_active),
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
        mediaName: m.media_name,
        durationMs: m.duration_ms,
        hasMedia: Boolean(m.media_path),
        createdAt: m.created_at,
        mine: m.sender_user_id === req.user!.id,
        onBehalfOfMother:
          m.sent_by_user_id != null &&
          m.sender_user_id === conversation.mother_user_id,
      })),
    });
  } catch (err) {
    console.error('care messages list failed', err);
    return res.status(500).json({ error: 'Failed to load messages' });
  }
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
  '/conversations/:id/media',
  (req: Request, res: Response, next: NextFunction) => {
    mediaUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        return res.status(400).json({ error: message });
      }
      return next();
    });
  },
  async (req: UploadedRequest, res: Response) => {
    const conversationId = Number(req.params.id);
    const access = await assertCanSend(req, conversationId);
    if (!access.ok) {
      if (req.file?.path) fs.unlink(req.file.path, () => undefined);
      return res.status(access.status).json({ error: access.error });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'File is required' });
    }

    const mediaType = detectMediaType(
      req.file.mimetype || '',
      req.file.originalname || '',
    );
    const durationRaw = Number(req.body?.durationMs);
    const durationMs =
      mediaType === 'voice' && Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.min(Math.round(durationRaw), 10 * 60 * 1000)
        : null;
    const originalName = (req.file.originalname || 'attachment').slice(0, 240);
    const caption =
      typeof req.body?.caption === 'string' ? req.body.caption : null;
    const body = mediaPreviewBody({
      mediaType,
      originalName,
      durationMs,
      caption,
    });

    const messageId = await sendMessage({
      conversationId,
      senderUserId: req.user!.id,
      sentByUserId: null,
      body,
      messageType: mediaType,
      mediaPath: path.basename(req.file.path),
      mediaMime: req.file.mimetype || 'application/octet-stream',
      mediaName: originalName,
      durationMs,
    });

    const title =
      mediaType === 'voice'
        ? access.asClinic
          ? 'New voice note from clinic'
          : 'New voice note'
        : mediaType === 'image'
          ? access.asClinic
            ? 'New photo from clinic'
            : 'New photo'
          : access.asClinic
            ? 'New attachment from clinic'
            : 'New attachment';

    await notifyCareMessage({
      conversation: access.conversation,
      senderUserId: req.user!.id,
      asClinic: access.asClinic,
      title,
      message: body,
      conversationId,
    });

    if (access.asClinic) {
      await writeAudit({
        userId: req.user!.id,
        action: 'care_chat.send_media_as_clinic',
        resourceType: 'care_conversation',
        resourceId: conversationId,
        metadata: { messageId, mediaType, mediaName: originalName },
      });
    }

    return res.status(201).json({
      messageId,
      messageType: mediaType,
      durationMs,
      mediaName: originalName,
      asClinic: access.asClinic,
    });
  },
);

/** @deprecated Prefer POST /conversations/:id/media */
router.post(
  '/conversations/:id/voice',
  (req: Request, res: Response, next: NextFunction) => {
    mediaUpload.single('audio')(req, res, (err: unknown) => {
      if (err) {
        // Also accept field name "file"
        return mediaUpload.single('file')(req, res, (err2: unknown) => {
          if (err2) {
            const message =
              err2 instanceof Error ? err2.message : 'Upload failed';
            return res.status(400).json({ error: message });
          }
          return next();
        });
      }
      return next();
    });
  },
  async (req: UploadedRequest, res: Response) => {
    // Reuse media handler logic by rewriting field semantics.
    if (req.file && !req.file.mimetype.startsWith('audio/')) {
      req.file.mimetype = req.file.mimetype || 'audio/mp4';
    }
    const conversationId = Number(req.params.id);
    const access = await assertCanSend(req, conversationId);
    if (!access.ok) {
      if (req.file?.path) fs.unlink(req.file.path, () => undefined);
      return res.status(access.status).json({ error: access.error });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    const durationRaw = Number(req.body?.durationMs);
    const durationMs =
      Number.isFinite(durationRaw) && durationRaw > 0
        ? Math.min(Math.round(durationRaw), 10 * 60 * 1000)
        : null;
    const body = formatDurationLabel(durationMs);
    const messageId = await sendMessage({
      conversationId,
      senderUserId: req.user!.id,
      sentByUserId: null,
      body,
      messageType: 'voice',
      mediaPath: path.basename(req.file.path),
      mediaMime: req.file.mimetype || 'audio/mp4',
      mediaName: req.file.originalname || 'voice-note.m4a',
      durationMs,
    });

    await notifyCareMessage({
      conversation: access.conversation,
      senderUserId: req.user!.id,
      asClinic: access.asClinic,
      title: access.asClinic ? 'New voice note from clinic' : 'New voice note',
      message: body,
      conversationId,
    });

    return res.status(201).json({
      messageId,
      messageType: 'voice',
      durationMs,
      asClinic: access.asClinic,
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

  const fileName = path.basename(message.media_path);
  const candidates = [
    path.join(uploadsRoot, fileName),
    path.join(legacyVoiceRoot, fileName),
  ];
  const absolute = candidates.find((candidate) => fs.existsSync(candidate));
  if (!absolute || (!absolute.startsWith(uploadsRoot) && !absolute.startsWith(legacyVoiceRoot))) {
    return res.status(404).json({ error: 'Media file missing' });
  }

  res.setHeader('Content-Type', message.media_mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (message.media_name) {
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${message.media_name.replace(/"/g, '')}"`,
    );
  }
  return res.sendFile(absolute);
});

export default router;
