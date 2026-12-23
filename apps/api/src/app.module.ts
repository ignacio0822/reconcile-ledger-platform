import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { BatchesModule } from './batches/batches.module';
import { LedgerEntriesModule } from './ledger-entries/ledger-entries.module';
import { AuditModule } from './audit/audit.module';
import { ReconciliationMatchesModule } from './reconciliation-matches/reconciliation-matches.module';

@Module({
  imports: [AuditModule, BatchesModule, LedgerEntriesModule, ReconciliationMatchesModule],
  controllers: [HealthController],
})
export class AppModule {}
