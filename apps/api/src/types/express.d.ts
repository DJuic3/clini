import type { AuthUser } from '@clini_voice_ai/shared';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
