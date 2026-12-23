import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { BatchesService, CreateBatchInput } from './batches.service';

@Controller('batches')
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Post()
  async create(@Body() body: CreateBatchInput) {
    if (!body?.source_name || !body?.idempotency_key) {
      throw new BadRequestException('source_name and idempotency_key are required');
    }
    return this.batchesService.createBatch(body);
  }

  @Get()
  async findAll() {
    return this.batchesService.listBatches();
  }
}
