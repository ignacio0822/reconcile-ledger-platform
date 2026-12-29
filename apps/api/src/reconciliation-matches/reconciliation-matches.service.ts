import { Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class ReconciliationMatchesService {
  private getPool(): Pool {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://reconcile_user:reconcile_password@127.0.0.1:5433/reconcile_ledger';
    return new Pool({ connectionString });
  }

  async listMatches(batchId?: string, matchStatus?: string) {
    const pool = this.getPool();
    try {
      const clauses: string[] = [];
      const params: string[] = [];

      if (batchId) {
        params.push(batchId);
        clauses.push(`rm.batch_id = $${params.length}::uuid`);
      }

      if (matchStatus) {
        params.push(matchStatus.toUpperCase());
        clauses.push(`rm.match_status = $${params.length}`);
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const sql = `
        SELECT
          rm.id,
          rm.batch_id,
          rm.ledger_entry_id,
          le.external_reference,
          le.amount,
          le.currency,
          rm.match_status,
          rm.discrepancy_amount,
          rm.resolution_notes,
          rm.updated_at
        FROM reconciliation_matches rm
        INNER JOIN ledger_entries le ON le.id = rm.ledger_entry_id
        ${whereSql}
        ORDER BY rm.updated_at DESC
        LIMIT 200
      `;

      const res = await pool.query(sql, params);
      return res.rows;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }

  async resolveMatch(
    id: string,
    body: { resolution_notes?: string; resolved_by?: string },
  ) {
    const pool = this.getPool();
    const actor = body?.resolved_by?.trim() || 'manual-review-ui';
    const notes =
      body?.resolution_notes?.trim() || 'Resuelto manualmente desde workbench.';

    try {
      const updatedRes = await pool.query(
        `
        UPDATE reconciliation_matches
        SET
          match_status = 'RESOLVED',
          discrepancy_amount = 0,
          resolution_notes = $2,
          updated_at = NOW()
        WHERE id = $1::uuid
        RETURNING id, batch_id, ledger_entry_id, match_status, discrepancy_amount, resolution_notes, updated_at
        `,
        [id, notes],
      );

      if (updatedRes.rowCount === 0) {
        throw new NotFoundException(`Conciliación ${id} no encontrada`);
      }

      const row = updatedRes.rows[0];

      await pool.query(
        `
        INSERT INTO audit_logs (entity_type, entity_id, action, actor)
        VALUES ('reconciliation_match', $1, 'MATCH_RESOLVED', $2)
        `,
        [id, actor],
      );

      const detailRes = await pool.query(
        `
        SELECT
          rm.id,
          rm.batch_id,
          rm.ledger_entry_id,
          le.external_reference,
          le.amount,
          le.currency,
          rm.match_status,
          rm.discrepancy_amount,
          rm.resolution_notes,
          rm.updated_at
        FROM reconciliation_matches rm
        INNER JOIN ledger_entries le ON le.id = rm.ledger_entry_id
        WHERE rm.id = $1::uuid
        `,
        [row.id],
      );

      return detailRes.rows[0] ?? row;
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
