import { BadRequestException, Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CreateLedgerEntryInput, LedgerEntriesService } from './ledger-entries.service';

@Controller('ledger-entries')
export class LedgerEntriesController {
  constructor(private readonly ledgerEntriesService: LedgerEntriesService) {}

  @Post()
  async create(@Body() body: CreateLedgerEntryInput) {
    if (!body?.batch_id || !body?.external_reference || !body?.entry_date || body?.amount === undefined) {
      throw new BadRequestException(
        'batch_id, external_reference, entry_date, and amount are required',
      );
    }
    return this.ledgerEntriesService.createEntry(body);
  }

  @Get()
  async findAll(@Query('batch_id') batchId?: string) {
    return this.ledgerEntriesService.listEntries(batchId);
  }
}
