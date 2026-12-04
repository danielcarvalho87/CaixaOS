import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async findAll(
    userId: string,
    workspaceId: string,
    type?: TransactionType,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    return this.prisma.category.findMany({
      where: {
        workspaceId,
        ...(type ? { type } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, workspaceId: string, dto: CreateCategoryDto) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    return this.prisma.category.create({
      data: {
        workspaceId,
        name: dto.name.trim(),
        type: dto.type,
        color: dto.color ?? '#10B981',
        icon: dto.icon?.trim() || null,
      },
    });
  }

  async update(
    userId: string,
    workspaceId: string,
    categoryId: string,
    dto: UpdateCategoryDto,
  ) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.category.findFirst({
      where: { id: categoryId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Categoria não encontrada neste workspace');
    }

    return this.prisma.category.update({
      where: { id: categoryId },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        type: dto.type,
        color: dto.color,
        icon: dto.icon !== undefined ? dto.icon.trim() || null : undefined,
      },
    });
  }

  async remove(userId: string, workspaceId: string, categoryId: string) {
    await this.workspacesService.assertWorkspaceAccess(userId, workspaceId);

    const existing = await this.prisma.category.findFirst({
      where: { id: categoryId, workspaceId },
    });

    if (!existing) {
      throw new NotFoundException('Categoria não encontrada neste workspace');
    }

    const linkedTransactions = await this.prisma.transaction.count({
      where: { categoryId },
    });

    if (linkedTransactions > 0) {
      throw new ConflictException(
        'Esta categoria possui lançamentos vinculados e não pode ser excluída.',
      );
    }

    await this.prisma.category.delete({ where: { id: categoryId } });
    return { deleted: true, id: categoryId };
  }
}
