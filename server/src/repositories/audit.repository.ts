import { execute } from "../config/db.js";
import { logger } from "../utils/logger.js";

/** Best-effort audit trail. A failure here never breaks the main request. */
export async function writeAudit(entry: {
  adminId: number | null;
  action: string;
  entityType?: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
  ip?: string;
}) {
  try {
    await execute(
      `INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.adminId,
        entry.action,
        entry.entityType ?? null,
        entry.entityId != null ? String(entry.entityId) : null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip?.slice(0, 45) ?? null,
      ],
    );
  } catch (err) {
    logger.warn("Could not write audit log", { action: entry.action, err: err as Error });
  }
}
