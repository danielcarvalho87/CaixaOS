import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  addMonthsToCompetence,
  addMonthsUtc,
  getTodayUtcDate,
  parseIsoDateToUtcMidnight,
  splitCentsIntoInstallments,
} from './date-utils';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { PayTransactionDto } from './dto/pay-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

export interface TransactionFilters {
  month?: string;
  status?: TransactionStatus;
  type?: TransactionType;
  accountId?: string;
  projectId?: string;
  search?: string;
}

const TRANSACTION_INCLUDE = {
  account: { select: { id: true, name: true, type: true } },
  category: { select: { id: true, name: true, color: true, type: true } },
  contact: { select: { id: true, name: true, role: true } },
  project: { select: { id: true, code: true, title: true } },
} as const;

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async syncOverdueForWorkspace(workspaceId: string, now: Date = new Date()) {
    const todayUtc = getTodayUtcDate(now);
    await this.prisma.transaction.updateMany({
      where: {
        workspaceId,
        status: TransactionStatus.PENDING,
        dueDate: { lt: todayUtc },
      },
      data: {
        status: TransactionStatus.OVERDUE,
      },
    });
  }

  async findAll(
    userId: string,
    workspaceId: string,
    filters: TransactionFilters = {},
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);
    await this.syncOverdueForWorkspace(workspaceId);

    const search = filters.search?.trim();

    return this.prisma.transaction.findMany({
      where: {
        workspaceId,
        ...(filters.month ? { competenceMonth: filters.month } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.accountId ? { accountId: filters.accountId } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(search
          ? {
              OR: [
                { description: { contains: search } },
                { notes: { contains: search } },
                { contact: { name: { contains: search } } },
              ],
            }
          : {}),
      },
      include: TRANSACTION_INCLUDE,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(
    userId: string,
    workspaceId: string,
    dto: CreateTransactionDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);
    await this.assertRelatedEntities(workspaceId, {
      accountId: dto.accountId,
      categoryId: dto.categoryId,
      contactId: dto.contactId,
      projectId: dto.projectId,
    });

    const baseDueDate = parseIsoDateToUtcMidnight(dto.dueDate);
    const todayUtc = getTodayUtcDate();
    const totalInstallments = dto.installmentTotal ?? 1;

    if (totalInstallments <= 1) {
      const resolvedStatus = this.resolveStatus(
        dto.status ?? TransactionStatus.PENDING,
        baseDueDate,
        todayUtc,
      );
      const resolvedPaidAt =
        resolvedStatus === TransactionStatus.PAID
          ? dto.paidAt
            ? new Date(dto.paidAt)
            : new Date()
          : null;

      return this.prisma.transaction.create({
        data: {
          workspaceId,
          accountId: dto.accountId,
          categoryId: dto.categoryId ?? null,
          contactId: dto.contactId ?? null,
          projectId: dto.projectId ?? null,
          type: dto.type,
          description: dto.description.trim(),
          amountCents: dto.amountCents,
          competenceMonth: dto.competenceMonth,
          dueDate: baseDueDate,
          paidAt: resolvedPaidAt,
          status: resolvedStatus,
          paymentMethod: dto.paymentMethod ?? null,
          nfIssued: dto.nfIssued ?? false,
          installmentNumber: null,
          installmentTotal: null,
          notes: dto.notes?.trim() ?? null,
        },
        include: TRANSACTION_INCLUDE,
      });
    }

    const mode = dto.installmentMode ?? 'DIVIDE_TOTAL';
    const installmentAmounts =
      mode === 'REPEAT_VALUE'
        ? Array.from({ length: totalInstallments }, () => dto.amountCents)
        : splitCentsIntoInstallments(dto.amountCents, totalInstallments);

    if (installmentAmounts.some((cents) => cents < 1)) {
      throw new BadRequestException(
        'Valor total insuficiente para dividir no número de parcelas informado.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const created: Prisma.TransactionGetPayload<{
        include: typeof TRANSACTION_INCLUDE;
      }>[] = [];
      for (let idx = 0; idx < totalInstallments; idx++) {
        const installmentNumber = idx + 1;
        const parcelDueDate = addMonthsUtc(baseDueDate, idx);
        const parcelCompetence = addMonthsToCompetence(
          dto.competenceMonth,
          idx,
        );
        const requestedStatus =
          idx === 0
            ? (dto.status ?? TransactionStatus.PENDING)
            : TransactionStatus.PENDING;
        const parcelStatus = this.resolveStatus(
          requestedStatus,
          parcelDueDate,
          todayUtc,
        );
        const parcelPaidAt =
          parcelStatus === TransactionStatus.PAID
            ? dto.paidAt
              ? new Date(dto.paidAt)
              : new Date()
            : null;

        const record = await tx.transaction.create({
          data: {
            workspaceId,
            accountId: dto.accountId,
            categoryId: dto.categoryId ?? null,
            contactId: dto.contactId ?? null,
            projectId: dto.projectId ?? null,
            type: dto.type,
            description: dto.description.trim(),
            amountCents: installmentAmounts[idx],
            competenceMonth: parcelCompetence,
            dueDate: parcelDueDate,
            paidAt: parcelPaidAt,
            status: parcelStatus,
            paymentMethod: dto.paymentMethod ?? null,
            nfIssued: idx === 0 ? (dto.nfIssued ?? false) : false,
            installmentNumber,
            installmentTotal: totalInstallments,
            notes: dto.notes?.trim() ?? null,
          },
          include: TRANSACTION_INCLUDE,
        });
        created.push(record);
      }

      return created;
    });
  }

  async update(
    userId: string,
    workspaceId: string,
    transactionId: string,
    dto: UpdateTransactionDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Lançamento não encontrado neste workspace');
    }

    await this.assertRelatedEntities(workspaceId, {
      accountId: dto.accountId,
      categoryId: dto.categoryId ?? undefined,
      contactId: dto.contactId ?? undefined,
      projectId: dto.projectId ?? undefined,
    });

    const nextDueDate = dto.dueDate
      ? parseIsoDateToUtcMidnight(dto.dueDate)
      : existing.dueDate;
    const todayUtc = getTodayUtcDate();

    const baseStatus = dto.status ?? existing.status;
    let nextStatus = baseStatus;
    if (
      baseStatus === TransactionStatus.PENDING ||
      baseStatus === TransactionStatus.OVERDUE
    ) {
      nextStatus =
        nextDueDate < todayUtc
          ? TransactionStatus.OVERDUE
          : TransactionStatus.PENDING;
    }

    let nextPaidAt: Date | null | undefined = undefined;
    if (nextStatus === TransactionStatus.PAID) {
      if (dto.paidAt !== undefined) {
        nextPaidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
      } else if (!existing.paidAt) {
        nextPaidAt = new Date();
      }
    } else if (
      dto.status !== undefined &&
      dto.status !== TransactionStatus.PAID
    ) {
      nextPaidAt = null;
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: {
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        contactId: dto.contactId,
        projectId: dto.projectId,
        type: dto.type,
        description:
          dto.description !== undefined ? dto.description.trim() : undefined,
        amountCents: dto.amountCents,
        competenceMonth: dto.competenceMonth,
        dueDate: dto.dueDate ? nextDueDate : undefined,
        paidAt: nextPaidAt,
        status: nextStatus,
        paymentMethod: dto.paymentMethod,
        nfIssued: dto.nfIssued,
        notes: dto.notes !== undefined ? dto.notes?.trim() ?? null : undefined,
      },
      include: TRANSACTION_INCLUDE,
    });
  }

  async pay(
    userId: string,
    workspaceId: string,
    transactionId: string,
    dto: PayTransactionDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Lançamento não encontrado neste workspace');
    }

    if (existing.status === TransactionStatus.CANCELED) {
      throw new BadRequestException(
        'Não é possível dar baixa em um lançamento cancelado.',
      );
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: {
        status: TransactionStatus.PAID,
        paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
        amountCents: dto.amountCents ?? existing.amountCents,
        paymentMethod: dto.paymentMethod ?? existing.paymentMethod,
        nfIssued: dto.nfIssued ?? existing.nfIssued,
      },
      include: TRANSACTION_INCLUDE,
    });
  }

  async remove(
    userId: string,
    workspaceId: string,
    transactionId: string,
    deletePair = false,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.transaction.findFirst({
      where: { id: transactionId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Lançamento não encontrado neste workspace');
    }

    if (deletePair && existing.transferPairId) {
      const userWorkspaces = await this.workspacesService.findAllByUser(userId);
      const userWsIds = userWorkspaces.map((w) => w.id);

      const result = await this.prisma.transaction.deleteMany({
        where: {
          transferPairId: existing.transferPairId,
          workspaceId: { in: userWsIds },
        },
      });

      return { deleted: true, count: result.count, id: transactionId };
    }

    await this.prisma.transaction.delete({ where: { id: transactionId } });
    return { deleted: true, count: 1, id: transactionId };
  }

  private resolveStatus(
    requested: TransactionStatus,
    dueDate: Date,
    todayUtc: Date,
  ): TransactionStatus {
    if (requested === TransactionStatus.PENDING && dueDate < todayUtc) {
      return TransactionStatus.OVERDUE;
    }
    return requested;
  }

  private async assertRelatedEntities(
    workspaceId: string,
    refs: {
      accountId?: string;
      categoryId?: string;
      contactId?: string;
      projectId?: string;
    },
  ) {
    if (refs.accountId) {
      const account = await this.prisma.account.findFirst({
        where: { id: refs.accountId, workspaceId },
      });
      if (!account) {
        throw new BadRequestException('Conta não pertence a este workspace');
      }
    }

    if (refs.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: refs.categoryId, workspaceId },
      });
      if (!category) {
        throw new BadRequestException('Categoria não pertence a este workspace');
      }
    }

    if (refs.contactId) {
      const contact = await this.prisma.contact.findFirst({
        where: { id: refs.contactId, workspaceId },
      });
      if (!contact) {
        throw new BadRequestException('Contato não pertence a este workspace');
      }
    }

    if (refs.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: refs.projectId, workspaceId },
      });
      if (!project) {
        throw new BadRequestException('Projeto não pertence a este workspace');
      }
    }
  }
}
