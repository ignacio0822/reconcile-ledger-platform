import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ReconciliationMatchesService } from './reconciliation-matches.service';

@Controller('reconciliation-matches')
export class ReconciliationMatchesController {
  constructor(private readonly service: ReconciliationMatchesService) {}

  @Get()
  list(
    @Query('batchId') batchId?: string,
    @Query('matchStatus') matchStatus?: string,
  ) {
    return this.service.listMatches(batchId, matchStatus);
  }

  @Patch(':id/resolve')
  resolve(
    @Param('id') id: string,
    @Body() body: { resolution_notes?: string; resolved_by?: string },
  ) {
    return this.service.resolveMatch(id, body);
  }
}
