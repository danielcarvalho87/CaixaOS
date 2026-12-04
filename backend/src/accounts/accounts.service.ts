import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async findAll(
    userId: string,
    workspaceId: string,
    includeInactive = true,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    return this.prisma.account.findMany({
      where: {
        workspaceId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async create(userId: string, workspaceId: string, dto: CreateAccountDto) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const isCreditCard = dto.type === AccountType.CREDIT_CARD;

    return this.prisma.account.create({
      data: {
        workspaceId,
        name: dto.name.trim(),
        type: dto.type,
        initialBalance: dto.initialBalance ?? 0,
        creditLimit: isCreditCard ? (dto.creditLimit ?? null) : null,
        closingDay: isCreditCard ? (dto.closingDay ?? null) : null,
        dueDay: isCreditCard ? (dto.dueDay ?? null) : null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(
    userId: string,
    workspaceId: string,
    accountId: string,
    dto: UpdateAccountDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.account.findFirst({
      where: { id: accountId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Conta não encontrada neste workspace');
    }

    const nextType = dto.type ?? existing.type;
    const isCreditCard = nextType === AccountType.CREDIT_CARD;

    return this.prisma.account.update({
      where: { id: accountId },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        type: dto.type,
        initialBalance: dto.initialBalance,
        creditLimit: isCreditCard ? dto.creditLimit : null,
        closingDay: isCreditCard ? dto.closingDay : null,
        dueDay: isCreditCard ? dto.dueDay : null,
        isActive: dto.isActive,
      },
    });
  }

  async remove(userId: string, workspaceId: string, accountId: string) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.account.findFirst({
      where: { id: accountId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Conta não encontrada neste workspace');
    }

    const linkedTransactions = await this.prisma.transaction.count({
      where: { accountId },
    });

    if (linkedTransactions > 0) {
      throw new ConflictException(
        'Esta conta possui lançamentos vinculados. Desative-a em vez de excluir.',
      );
    }

    await this.prisma.account.delete({ where: { id: accountId } });
    return { deleted: true, id: accountId };
  }
}
