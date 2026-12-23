import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';

export interface RecordAuditInput {
  entity_type: string;
  entity_id: string;
  action: string;
  actor?: string;
  payload?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private getPool(): Pool {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://reconcile_user:reconcile_password@127.0.0.1:5433/reconcile_ledger';
    return new Pool({ connectionString });
  }

  async record(input: RecordAuditInput) {
    const pool = this.getPool();
    try {
      const actor = input.actor ?? 'reconcile-api';
      const payload = JSON.stringify(input.payload ?? {});
      const res = await pool.query(
        `INSERT INTO audit_logs (entity_type, entity_id, action, actor, payload)
         VALUES ($1, $2::uuid, $3, $4, $5::jsonb)
         RETURNING id, entity_type, entity_id, action, actor, payload, created_at`,
        [input.entity_type, input.entity_id, input.action, actor, payload],
      );
      return res.rows[0];
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  async listLogs(entityType?: string, entityId?: string) {
    const pool = this.getPool();
    try {
      if (entityType && entityId) {
        const res = await pool.query(
          `SELECT id, entity_type, entity_id, action, actor, payload, created_at
           FROM audit_logs
           WHERE entity_type = $1 AND entity_id = $2::uuid
           ORDER BY id DESC
           LIMIT 200`,
          [entityType, entityId],
        );
        return res.rows;
      }

      if (entityType) {
        const res = await pool.query(
          `SELECT id, entity_type, entity_id, action, actor, payload, created_at
           FROM audit_logs
           WHERE entity_type = $1
           ORDER BY id DESC
           LIMIT 200`,
          [entityType],
        );
        return res.rows;
      }

      const res = await pool.query(
        `SELECT id, entity_type, entity_id, action, actor, payload, created_at
         FROM audit_logs
         ORDER BY id DESC
         LIMIT 200`,
      );
      return res.rows;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
