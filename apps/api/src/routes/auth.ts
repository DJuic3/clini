import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto, { randomUUID } from 'crypto';
import fs from 'fs';
import multer, { type FileFilterCallback } from 'multer';
import path from 'path';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { isRoleCode } from '@clini_voice_ai/shared';
import { env } from '../config/env';
import { pool, query } from '../config/db';
import { authenticate } from '../middleware/auth';
import {
  createUser,
  findUserById,
  findUserByPhoneOrEmail,
  getUserAvatarPath,
  toAuthUser,
  updateUser,
  updateUserAvatar,
  updateUserPassword,
  updateUserPin,
} from '../services/userService';
import { writeAudit } from '../utils/audit';
import { createNotification } from '../services/notificationService';
import { buildResetUrl, deliverPasswordReset } from '../services/resetDeliveryService';

const router = Router();
const RESET_TOKEN_HOURS = 2;

const avatarsRoot = path.resolve(__dirname, '../../uploads/avatars');
fs.mkdirSync(avatarsRoot, { recursive: true });

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarsRoot),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)
        ? ext
        : '.jpg';
      cb(null, `${randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb: FileFilterCallback) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const imageExts = new Set([
      '.jpg',
      '.jpeg',
      '.png',
      '.webp',
      '.gif',
      '.heic',
      '.heif',
    ]);
    // Flutter/Android often sends application/octet-stream for camera picks.
    if (
      mime.startsWith('image/') ||
      imageExts.has(ext) ||
      mime === 'application/octet-stream' ||
      mime === 'binary/octet-stream' ||
      mime === ''
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('Only image uploads are allowed'));
  },
});

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().optional(),
  pin: z.string().optional(),
});

const registerSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  pin: z.string().min(4).max(6).optional(),
  roleCode: z.string(),
  facilityId: z.number().optional(),
  languagePref: z.enum(['en', 'sn', 'nd']).optional(),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { identifier, password, pin } = parsed.data;
  if (!password && !pin) {
    return res.status(400).json({ error: 'Password or PIN is required' });
  }

  const user = await findUserByPhoneOrEmail(identifier);
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  let valid = false;
  if (password && user.password_hash) {
    valid = await bcrypt.compare(password, user.password_hash);
  } else if (pin && user.pin_hash) {
    valid = await bcrypt.compare(pin, user.pin_hash);
  }

  if (!valid) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const authUser = await toAuthUser(user);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  await writeAudit({
    userId: authUser.id,
    action: 'auth.login',
    resourceType: 'user',
    resourceId: authUser.id,
  });

  return res.json({ token, user: authUser });
});

router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const data = parsed.data;
  if (!isRoleCode(data.roleCode)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  // Public self-registration limited to patient-side roles
  if (!['mother', 'caregiver'].includes(data.roleCode)) {
    return res.status(403).json({
      error: 'Only mother or caregiver can self-register. Staff must be created by admin.',
    });
  }

  if (!data.phone && !data.email) {
    return res.status(400).json({ error: 'Phone or email is required' });
  }

  if (!data.password && !data.pin) {
    return res.status(400).json({ error: 'Password or PIN is required' });
  }

  const existing = await findUserByPhoneOrEmail(data.phone || data.email || '');
  if (existing) {
    return res.status(409).json({ error: 'User already exists' });
  }

  const passwordHash = data.password
    ? await bcrypt.hash(data.password, 10)
    : undefined;
  const pinHash = data.pin ? await bcrypt.hash(data.pin, 10) : undefined;

  const created = await createUser({
    fullName: data.fullName,
    phone: data.phone,
    email: data.email,
    passwordHash,
    pinHash,
    facilityId: data.facilityId,
    roleCode: data.roleCode,
    languagePref: data.languagePref,
  });

  if (!created) {
    return res.status(500).json({ error: 'Failed to create user' });
  }

  const authUser = await toAuthUser(created);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  await writeAudit({
    userId: authUser.id,
    action: 'auth.register',
    resourceType: 'user',
    resourceId: authUser.id,
    metadata: { roleCode: data.roleCode },
  });

  return res.status(201).json({ token, user: authUser });
});

router.get('/me', authenticate, async (req, res) => {
  const current = await findUserById(req.user!.id);
  if (!current) {
    return res.status(401).json({ error: 'User not found' });
  }

  const authUser = await toAuthUser(current);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  return res.json({ user: authUser, token });
});

router.patch('/profile', authenticate, async (req, res) => {
  const schema = z.object({
    fullName: z.string().trim().min(2),
    phone: z.string().trim().optional().nullable(),
    email: z.string().trim().email().optional().nullable(),
    languagePref: z.enum(['en', 'sn', 'nd']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const current = await findUserById(req.user!.id);
  if (!current) {
    return res.status(404).json({ error: 'User not found' });
  }

  const ok = await updateUser({
    userId: current.id,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    email: parsed.data.email,
    facilityId: current.facility_id,
    languagePref: parsed.data.languagePref,
  });

  if (!ok) {
    return res.status(404).json({ error: 'User not found' });
  }

  const updated = await findUserById(current.id);
  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  const authUser = await toAuthUser(updated);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  await writeAudit({
    userId: authUser.id,
    action: 'auth.profile_update',
    resourceType: 'user',
    resourceId: authUser.id,
  });

  return res.json({ token, user: authUser });
});

router.post(
  '/avatar',
  authenticate,
  (req, res, next) => {
    avatarUpload.single('avatar')(req, res, (err: unknown) => {
      if (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Avatar upload failed',
        });
      }
      return next();
    });
  },
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Avatar image is required' });
    }

    const previous = await getUserAvatarPath(req.user!.id);
    const ok = await updateUserAvatar({
      userId: req.user!.id,
      avatarPath: req.file.filename,
    });
    if (!ok) {
      fs.unlink(req.file.path, () => undefined);
      return res.status(404).json({ error: 'User not found' });
    }

    if (previous) {
      const oldPath = path.join(avatarsRoot, path.basename(previous));
      if (oldPath.startsWith(avatarsRoot)) {
        fs.unlink(oldPath, () => undefined);
      }
    }

    const updated = await findUserById(req.user!.id);
    if (!updated) {
      return res.status(404).json({ error: 'User not found' });
    }

    const authUser = await toAuthUser(updated);
    const token = jwt.sign(authUser, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    } as jwt.SignOptions);

    await writeAudit({
      userId: authUser.id,
      action: 'auth.avatar_update',
      resourceType: 'user',
      resourceId: authUser.id,
    });

    return res.json({ token, user: authUser });
  },
);

router.delete('/avatar', authenticate, async (req, res) => {
  const previous = await getUserAvatarPath(req.user!.id);
  await updateUserAvatar({ userId: req.user!.id, avatarPath: null });
  if (previous) {
    const oldPath = path.join(avatarsRoot, path.basename(previous));
    if (oldPath.startsWith(avatarsRoot)) {
      fs.unlink(oldPath, () => undefined);
    }
  }

  const updated = await findUserById(req.user!.id);
  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  const authUser = await toAuthUser(updated);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  return res.json({ token, user: authUser });
});

router.get('/avatar/:userId', authenticate, async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const avatarPath = await getUserAvatarPath(userId);
  if (!avatarPath) {
    return res.status(404).json({ error: 'Avatar not found' });
  }

  const absolute = path.resolve(avatarsRoot, path.basename(avatarPath));
  if (!absolute.startsWith(avatarsRoot) || !fs.existsSync(absolute)) {
    return res.status(404).json({ error: 'Avatar file missing' });
  }

  return res.sendFile(absolute);
});

router.post('/change-password', authenticate, async (req, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  if (parsed.data.newPassword.toLowerCase() === 'password') {
    return res.status(400).json({
      error: 'Choose a new password that is different from the default password.',
    });
  }

  const user = await findUserById(req.user!.id);
  if (!user?.password_hash) {
    return res.status(404).json({ error: 'User password record not found' });
  }

  const valid = await bcrypt.compare(parsed.data.currentPassword, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  await updateUserPassword({
    userId: user.id,
    passwordHash: await bcrypt.hash(parsed.data.newPassword, 10),
    mustChangePassword: false,
  });

  const updated = await findUserById(user.id);
  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  const authUser = await toAuthUser(updated);
  const token = jwt.sign(authUser, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);

  await writeAudit({
    userId: authUser.id,
    action: 'auth.change_password',
    resourceType: 'user',
    resourceId: authUser.id,
  });

  return res.json({ token, user: authUser });
});

router.post('/change-pin', authenticate, async (req, res) => {
  const schema = z.object({
    currentPin: z.string().min(4).max(6),
    newPin: z.string().min(4).max(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await findUserById(req.user!.id);
  if (!user?.pin_hash) {
    return res.status(404).json({ error: 'User PIN record not found' });
  }

  const valid = await bcrypt.compare(parsed.data.currentPin, user.pin_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Current PIN is incorrect' });
  }

  if (parsed.data.currentPin === parsed.data.newPin) {
    return res.status(400).json({ error: 'Choose a PIN different from your current PIN' });
  }

  await updateUserPin({
    userId: user.id,
    pinHash: await bcrypt.hash(parsed.data.newPin, 10),
  });

  await writeAudit({
    userId: user.id,
    action: 'auth.change_pin',
    resourceType: 'user',
    resourceId: user.id,
  });

  return res.json({ success: true });
});

router.post('/forgot-password', async (req, res) => {
  const schema = z.object({ identifier: z.string().min(3) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await findUserByPhoneOrEmail(parsed.data.identifier);
  if (!user) {
    return res.json({ success: true });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))`,
    [user.id, tokenHash, RESET_TOKEN_HOURS],
  );
  const resetUrl = buildResetUrl(token);
  const delivery = await deliverPasswordReset({ user, resetUrl });
  await pool.query(
    `UPDATE password_reset_tokens
     SET delivery_channel = ?, delivery_status = ?,
         delivered_at = IF(? = 'delivered', NOW(), delivered_at),
         delivery_error = ?
     WHERE token_hash = ?`,
    [delivery.channel, delivery.status, delivery.status, delivery.error || null, tokenHash],
  );

  await writeAudit({
    userId: user.id,
    action: 'auth.password_reset_requested',
    resourceType: 'user',
    resourceId: user.id,
  });

  await createNotification({
    type: 'password_reset',
    title: 'Password reset requested',
    message: `${user.full_name} requested a password reset.`,
    resourceType: 'user',
    resourceId: user.id,
    severity: 'warning',
  });

  return res.json({
    success: true,
    resetToken: delivery.status === 'local_only' ? token : undefined,
    resetUrl: delivery.status === 'local_only' ? resetUrl : undefined,
    deliveryStatus: delivery.status,
    expiresInHours: RESET_TOKEN_HOURS,
  });
});

router.post('/reset-password', async (req, res) => {
  const schema = z.object({
    token: z.string().min(20),
    newPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  if (parsed.data.newPassword.toLowerCase() === 'password') {
    return res.status(400).json({ error: 'Choose a password that is not the default.' });
  }

  const rows = await query<Array<{ id: number; user_id: number }>>(
    `SELECT id, user_id
     FROM password_reset_tokens
     WHERE token_hash = :tokenHash
       AND used_at IS NULL
       AND expires_at > NOW()
     LIMIT 1`,
    { tokenHash: hashToken(parsed.data.token) },
  );

  const reset = rows[0];
  if (!reset) {
    return res.status(400).json({ error: 'Reset link is invalid or expired.' });
  }

  await updateUserPassword({
    userId: reset.user_id,
    passwordHash: await bcrypt.hash(parsed.data.newPassword, 10),
    mustChangePassword: false,
  });
  await pool.query(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?`, [
    reset.id,
  ]);

  await writeAudit({
    userId: reset.user_id,
    action: 'auth.password_reset_completed',
    resourceType: 'user',
    resourceId: reset.user_id,
  });

  return res.json({ success: true });
});

export default router;
