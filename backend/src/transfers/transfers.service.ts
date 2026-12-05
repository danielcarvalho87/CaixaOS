import { BadRequestException, Injectable } from '@nestjs/common';
import {
  TransactionStatus,
  TransactionType,
  WorkspaceType,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  getTodayUtcDate,
  parseIsoDateToUtcMidnight,
} from '../transactions/date-utils';
import { CreateProLaboreDto } from './dto/create-pro-labore.dto';

@Injectable()
export class TransfersService {
  constructor(private readonly prisma: PrismaService) {}

  async createProLabore(userId: string, dto: CreateProLaboreDto) {
    const workspaces = await this.prisma.workspace.findMany({
      where: { userId },
    });

    const businessWs = workspaces.find(
      (ws) => ws.type === WorkspaceType.BUSINESS,
    );
    const personalWs = workspaces.find(
      (ws) => ws.type === WorkspaceType.PERSONAL,
    );

    if (!businessWs || !personalWs) {
      throw new BadRequestException(
        'Workspaces Empresa (PJ) e Pessoal (PF) são obrigatórios para transferir pró-labore.',
      );
    }

    const [businessAccount, personalAccount] = await Promise.all([
      this.prisma.account.findFirst({
        where: { id: dto.businessAccountId, workspaceId: businessWs.id },
      }),
      this.prisma.account.findFirst({
        where: { id: dto.personalAccountId, workspaceId: personalWs.id },
      }),
    ]);

    if (!businessAccount) {
      throw new BadRequestException(
        'Conta de origem não pertence ao workspace Empresa (PJ).',
      );
    }

    if (!personalAccount) {
      throw new BadRequestException(
        'Conta de destino não pertence ao workspace Pessoal (PF).',
      );
    }

    const businessCategoryId = await this.resolveCategoryId(
      businessWs.id,
      TransactionType.EXPENSE,
      dto.businessCategoryId,
    );
    const personalCategoryId = await this.resolveCategoryId(
      personalWs.id,
      TransactionType.INCOME,
      dto.personalCategoryId,
    );

    const dueDate = parseIsoDateToUtcMidnight(dto.dueDate);
    const todayUtc = getTodayUtcDate();
    const requestedStatus = dto.status ?? TransactionStatus.PAID;
    const resolvedStatus =
      requestedStatus === TransactionStatus.PENDING && dueDate < todayUtc
        ? TransactionStatus.OVERDUE
        : requestedStatus;
    const resolvedPaidAt =
      resolvedStatus === TransactionStatus.PAID
        ? dto.paidAt
          ? new Date(dto.paidAt)
          : new Date()
        : null;

    const description =
      dto.description?.trim() || 'Pró-labore / Retirada de Sócio';
    const transferPairId = randomUUID();

    return this.prisma.$transaction(async (tx) => {
      const businessTransaction = await tx.transaction.create({
        data: {
          workspaceId: businessWs.id,
          accountId: businessAccount.id,
          categoryId: businessCategoryId,
          transferPairId,
          type: TransactionType.EXPENSE,
          description,
          amountCents: dto.amountCents,
          competenceMonth: dto.competenceMonth,
          dueDate,
          paidAt: resolvedPaidAt,
          status: resolvedStatus,
          paymentMethod: dto.paymentMethod ?? 'PIX',
          notes: dto.notes?.trim() ?? null,
        },
        include: {
          account: { select: { id: true, name: true, type: true } },
          category: { select: { id: true, name: true, color: true, type: true } },
        },
      });

      const personalTransaction = await tx.transaction.create({
        data: {
          workspaceId: personalWs.id,
          accountId: personalAccount.id,
          categoryId: personalCategoryId,
          transferPairId,
          type: TransactionType.INCOME,
          description,
          amountCents: dto.amountCents,
          competenceMonth: dto.competenceMonth,
          dueDate,
          paidAt: resolvedPaidAt,
          status: resolvedStatus,
          paymentMethod: dto.paymentMethod ?? 'PIX',
          notes: dto.notes?.trim() ?? null,
        },
        include: {
          account: { select: { id: true, name: true, type: true } },
          category: { select: { id: true, name: true, color: true, type: true } },
        },
      });

      return {
        transferPairId,
        businessTransaction,
        personalTransaction,
      };
    });
  }

  private async resolveCategoryId(
    workspaceId: string,
    type: TransactionType,
    explicitCategoryId?: string,
  ): Promise<string | null> {
    if (explicitCategoryId) {
      const found = await this.prisma.category.findFirst({
        where: { id: explicitCategoryId, workspaceId },
      });
      if (!found) {
        throw new BadRequestException(
          'Categoria informada não pertence ao workspace correspondente.',
        );
      }
      return found.id;
    }

    const fallback = await this.prisma.category.findFirst({
      where: {
        workspaceId,
        type,
        name: { contains: 'Pró-labore' },
      },
    });
    return fallback?.id ?? null;
  }
}
