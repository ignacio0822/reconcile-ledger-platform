import { Module } from '@nestjs/common';
import { ReconciliationMatchesController } from './reconciliation-matches.controller';
import { ReconciliationMatchesService } from './reconciliation-matches.service';

@Module({
  controllers: [ReconciliationMatchesController],
  providers: [ReconciliationMatchesService],
})
export class ReconciliationMatchesModule {}
