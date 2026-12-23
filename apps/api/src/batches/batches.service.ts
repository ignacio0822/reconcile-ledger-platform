import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';

export interface CreateBatchInput {
  source_name: string;
  idempotency_key: string;
}

@Injectable()
export class BatchesService {
  constructor(private readonly auditService: AuditService) {}

  private getPool(): Pool {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://reconcile_user:reconcile_password@127.0.0.1:5433/reconcile_ledger';
    return new Pool({ connectionString });
  }

  async createBatch(input: CreateBatchInput) {
    const pool = this.getPool();
    try {
      const id = randomUUID();
      const inserted = await pool.query(
        `INSERT INTO import_batches (id, source_name, idempotency_key, status)
         VALUES ($1, $2, $3, 'PENDING')
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id, source_name, idempotency_key, status, created_at`,
        [id, input.source_name, input.idempotency_key],
      );

      if (inserted.rows.length > 0) {
        const batch = inserted.rows[0];
        await this.auditService.record({
          entity_type: 'import_batch',
          entity_id: batch.id,
          action: 'BATCH_CREATED',
          actor: 'batches-api',
          payload: {
            source_name: batch.source_name,
            idempotency_key: batch.idempotency_key,
            status: batch.status,
          },
        });
        return {
          idempotentReplay: false,
          batch,
        };
      }

      const existing = await pool.query(
        `SELECT id, source_name, idempotency_key, status, created_at
         FROM import_batches
         WHERE idempotency_key = $1`,
        [input.idempotency_key],
      );

      return {
        idempotentReplay: true,
        batch: existing.rows[0],
      };
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  async listBatches() {
    const pool = this.getPool();
    try {
      const res = await pool.query(
        `SELECT id, source_name, idempotency_key, status, created_at
         FROM import_batches
         ORDER BY created_at DESC
         LIMIT 50`,
      );
      return res.rows;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
