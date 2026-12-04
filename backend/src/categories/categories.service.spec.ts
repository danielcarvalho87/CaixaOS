import { ConflictException } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prismaMock: any;
  let workspacesMock: any;

  beforeEach(() => {
    prismaMock = {
      category: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      transaction: {
        count: jest.fn(),
      },
    };
    workspacesMock = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue({ id: 'ws-1' }),
    };

    service = new CategoriesService(
      prismaMock as unknown as PrismaService,
      workspacesMock as unknown as WorkspacesService,
    );
  });

  it('creates category scoped to workspace with default emerald color', async () => {
    prismaMock.category.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'cat-1', ...data }),
    );

    const created = await service.create('user-1', 'ws-1', {
      name: 'Consultoria',
      type: TransactionType.INCOME,
    });

    expect(created.workspaceId).toBe('ws-1');
    expect(created.color).toBe('#10B981');
  });

  it('blocks deletion when category has linked transactions', async () => {
    prismaMock.category.findFirst.mockResolvedValue({ id: 'cat-1' });
    prismaMock.transaction.count.mockResolvedValue(2);

    await expect(service.remove('user-1', 'ws-1', 'cat-1')).rejects.toThrow(
      ConflictException,
    );
  });
});
