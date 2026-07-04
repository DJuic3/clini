import { env } from '../config/env';

export interface ResetDeliveryInput {
  resetUrl: string;
  user: {
    id: number;
    full_name: string;
    email: string | null;
    phone: string | null;
  };
  requestedByUserId?: number | null;
}

export interface ResetDeliveryResult {
  channel: 'webhook' | 'local';
  status: 'delivered' | 'local_only' | 'failed';
  error?: string;
}

export async function deliverPasswordReset(
  input: ResetDeliveryInput,
): Promise<ResetDeliveryResult> {
  if (!env.resetDeliveryWebhookUrl) {
    return { channel: 'local', status: 'local_only' };
  }

  try {
    const response = await fetch(env.resetDeliveryWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'password_reset',
        resetUrl: input.resetUrl,
        userId: input.user.id,
        fullName: input.user.full_name,
        email: input.user.email,
        phone: input.user.phone,
        requestedByUserId: input.requestedByUserId || null,
      }),
    });

    if (!response.ok) {
      return {
        channel: 'webhook',
        status: 'failed',
        error: `Webhook returned ${response.status}`,
      };
    }

    return { channel: 'webhook', status: 'delivered' };
  } catch (err) {
    return {
      channel: 'webhook',
      status: 'failed',
      error: err instanceof Error ? err.message : 'Delivery failed',
    };
  }
}

export function buildResetUrl(token: string) {
  return `${env.webAdminUrl.replace(/\/$/, '')}/reset-password?token=${token}`;
}
