import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { TransactionStatus, TransactionType } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/jwt-payload';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { PayTransactionDto } from './dto/pay-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { TransactionsService } from './transactions.service';

@Controller('workspaces/:wsId/transactions')
@UseGuards(JwtAuthGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Query('month') month?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('accountId') accountId?: string,
    @Query('projectId') projectId?: string,
    @Query('search') search?: string,
  ) {
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new BadRequestException('Parâmetro month deve estar em YYYY-MM');
    }

    if (
      status &&
      !Object.values(TransactionStatus).includes(status as TransactionStatus)
    ) {
      throw new BadRequestException('Status de lançamento inválido');
    }

    if (
      type &&
      !Object.values(TransactionType).includes(type as TransactionType)
    ) {
      throw new BadRequestException('Tipo de lançamento inválido');
    }

    return this.transactionsService.findAll(user.userId, wsId, {
      month,
      status: status as TransactionStatus | undefined,
      type: type as TransactionType | undefined,
      accountId,
      projectId,
      search,
    });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Body() dto: CreateTransactionDto,
  ) {
    return this.transactionsService.create(user.userId, wsId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Body() dto: UpdateTransactionDto,
  ) {
    return this.transactionsService.update(user.userId, wsId, id, dto);
  }

  @Patch(':id/pay')
  pay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Body() dto: PayTransactionDto,
  ) {
    return this.transactionsService.pay(user.userId, wsId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Query('deletePair') deletePair?: string,
  ) {
    return this.transactionsService.remove(
      user.userId,
      wsId,
      id,
      deletePair === 'true',
    );
  }
}
