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
      const clauses: string[] = [];
      const params: string[] = [];

      if (entityType && entityType.trim()) {
        params.push(entityType.trim());
        clauses.push(`entity_type = $${params.length}`);
      }

      if (entityId && entityId.trim()) {
        params.push(entityId.trim());
        clauses.push(`entity_id = $${params.length}::uuid`);
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const res = await pool.query(
        `SELECT id, entity_type, entity_id, action, actor, payload, created_at
         FROM audit_logs
         ${whereSql}
         ORDER BY id DESC
         LIMIT 200`,
        params,
      );
      return res.rows;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
