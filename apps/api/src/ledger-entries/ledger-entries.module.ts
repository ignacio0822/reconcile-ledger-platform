import { Module } from '@nestjs/common';
import { LedgerEntriesController } from './ledger-entries.controller';
import { LedgerEntriesService } from './ledger-entries.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [LedgerEntriesController],
  providers: [LedgerEntriesService],
})
export class LedgerEntriesModule {}
