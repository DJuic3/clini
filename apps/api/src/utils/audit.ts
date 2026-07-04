import { query } from '../config/db';

export async function writeAudit(input: {
  userId?: number;
  action: string;
  resourceType?: string;
  resourceId?: number;
  metadata?: Record<string, unknown>;
}) {
  await query(
    `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, metadata_json)
     VALUES (:userId, :action, :resourceType, :resourceId, :metadata)`,
    {
      userId: input.userId || null,
      action: input.action,
      resourceType: input.resourceType || null,
      resourceId: input.resourceId || null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    },
  );
}
