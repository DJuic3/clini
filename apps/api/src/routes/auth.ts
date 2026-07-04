import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { isRoleCode } from '@clini_voice_ai/shared';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import {
  createUser,
  findUserByPhoneOrEmail,
  toAuthUser,
} from '../services/userService';
import { writeAudit } from '../utils/audit';

const router = Router();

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
  return res.json({ user: req.user });
});

export default router;
