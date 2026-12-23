import { Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';

export interface CreateLedgerEntryInput {
  batch_id: string;
  external_reference: string;
  entry_date: string;
  amount: number | string;
  currency?: string;
}

@Injectable()
export class LedgerEntriesService {
  constructor(private readonly auditService: AuditService) {}

  private getPool(): Pool {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://reconcile_user:reconcile_password@127.0.0.1:5433/reconcile_ledger';
    return new Pool({ connectionString });
  }

  async createEntry(input: CreateLedgerEntryInput) {
    const pool = this.getPool();
    try {
      const batchCheck = await pool.query(
        'SELECT id FROM import_batches WHERE id = $1',
        [input.batch_id],
      );
      if (batchCheck.rows.length === 0) {
        throw new NotFoundException(`Batch not found: ${input.batch_id}`);
      }

      const currency = (input.currency ?? 'CLP').toUpperCase();
      const id = randomUUID();

      const inserted = await pool.query(
        `INSERT INTO ledger_entries (id, batch_id, external_reference, entry_date, amount, currency)
         VALUES ($1, $2, $3, $4::date, $5::numeric(14,2), $6)
         ON CONFLICT (batch_id, external_reference) DO NOTHING
         RETURNING id, batch_id, external_reference, entry_date, amount, currency, created_at`,
        [id, input.batch_id, input.external_reference, input.entry_date, input.amount, currency],
      );

      if (inserted.rows.length > 0) {
        const entry = inserted.rows[0];
        await this.auditService.record({
          entity_type: 'ledger_entry',
          entity_id: entry.id,
          action: 'ENTRY_CREATED',
          actor: 'ledger-entries-api',
          payload: {
            batch_id: entry.batch_id,
            external_reference: entry.external_reference,
            amount: entry.amount,
            currency: entry.currency,
          },
        });
        return {
          idempotentReplay: false,
          entry,
        };
      }

      const existing = await pool.query(
        `SELECT id, batch_id, external_reference, entry_date, amount, currency, created_at
         FROM ledger_entries
         WHERE batch_id = $1 AND external_reference = $2`,
        [input.batch_id, input.external_reference],
      );

      return {
        idempotentReplay: true,
        entry: existing.rows[0],
      };
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  async listEntries(batchId?: string) {
    const pool = this.getPool();
    try {
      if (batchId) {
        const res = await pool.query(
          `SELECT id, batch_id, external_reference, entry_date, amount, currency, created_at
           FROM ledger_entries
           WHERE batch_id = $1
           ORDER BY entry_date DESC, created_at DESC
           LIMIT 200`,
          [batchId],
        );
        return res.rows;
      }

      const res = await pool.query(
        `SELECT id, batch_id, external_reference, entry_date, amount, currency, created_at
         FROM ledger_entries
         ORDER BY entry_date DESC, created_at DESC
         LIMIT 200`,
      );
      return res.rows;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
