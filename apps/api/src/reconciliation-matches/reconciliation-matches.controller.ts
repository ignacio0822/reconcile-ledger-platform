import { Controller, Get, Query } from '@nestjs/common';
import { ReconciliationMatchesService } from './reconciliation-matches.service';

@Controller('reconciliation-matches')
export class ReconciliationMatchesController {
  constructor(private readonly matchesService: ReconciliationMatchesService) {}

  @Get()
  async findAll(
    @Query('batch_id') batchId?: string,
    @Query('match_status') matchStatus?: string,
  ) {
    return this.matchesService.listMatches(batchId, matchStatus);
  }
}
