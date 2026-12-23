import { Controller, Get, InternalServerErrorException } from '@nestjs/common';
import { Pool } from 'pg';

@Controller('health')
export class HealthController {
  @Get()
  async check() {
    const connectionString =
      process.env.DATABASE_URL ??
      'postgresql://reconcile_user:reconcile_password@127.0.0.1:5432/reconcile_ledger';
    const pool = new Pool({ connectionString });

    try {
      const result = await pool.query('SELECT NOW() AS server_time');
      return {
        status: 'ok',
        service: 'reconcile-api',
        dbTime: result.rows[0]?.server_time,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('HEALTH_DB_ERROR:', err);
      throw new InternalServerErrorException(message);
    } finally {
      await pool.end().catch(() => undefined);
    }
  }
}
