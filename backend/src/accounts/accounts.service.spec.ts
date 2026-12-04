import { ConflictException, NotFoundException } from '@nestjs/common';
import { AccountType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AccountsService } from './accounts.service';

describe('AccountsService', () => {
  let service: AccountsService;
  let prismaMock: any;
  let workspacesMock: any;

  beforeEach(() => {
    prismaMock = {
      account: {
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

    service = new AccountsService(
      prismaMock as unknown as PrismaService,
      workspacesMock as unknown as WorkspacesService,
    );
  });

  it('stores account balances strictly in integer cents and clears card fields for checking accounts', async () => {
    prismaMock.account.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'acc-1', ...data }),
    );

    const created = await service.create('user-1', 'ws-1', {
      name: 'Conta PJ Inter',
      type: AccountType.CHECKING,
      initialBalance: 150000,
      creditLimit: 500000,
      closingDay: 10,
      dueDay: 17,
    });

    expect(workspacesMock.assertWorkspaceAccess).toHaveBeenCalledWith(
      'user-1',
      'ws-1',
    );
    expect(created.initialBalance).toBe(150000);
    expect(created.creditLimit).toBeNull();
    expect(created.closingDay).toBeNull();
  });

  it('prevents deleting accounts with linked transactions', async () => {
    prismaMock.account.findFirst.mockResolvedValue({ id: 'acc-1' });
    prismaMock.transaction.count.mockResolvedValue(3);

    await expect(service.remove('user-1', 'ws-1', 'acc-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws NotFoundException when account does not belong to workspace', async () => {
    prismaMock.account.findFirst.mockResolvedValue(null);

    await expect(service.remove('user-1', 'ws-1', 'acc-other')).rejects.toThrow(
      NotFoundException,
    );
  });
});
