import { BadRequestException } from '@nestjs/common';
import {
  TransactionStatus,
  TransactionType,
  WorkspaceType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransfersService } from './transfers.service';

describe('TransfersService (Ponte PJ -> PF)', () => {
  let service: TransfersService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      workspace: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'ws-pj', type: WorkspaceType.BUSINESS },
          { id: 'ws-pf', type: WorkspaceType.PERSONAL },
        ]),
      },
      account: {
        findFirst: jest
          .fn()
          .mockImplementation(({ where }: any) => {
            if (where.id === 'acc-pj' && where.workspaceId === 'ws-pj') {
              return Promise.resolve({ id: 'acc-pj', workspaceId: 'ws-pj' });
            }
            if (where.id === 'acc-pf' && where.workspaceId === 'ws-pf') {
              return Promise.resolve({ id: 'acc-pf', workspaceId: 'ws-pf' });
            }
            return Promise.resolve(null);
          }),
      },
      category: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'cat-prolabore' }),
      },
      $transaction: jest.fn(),
    };

    service = new TransfersService(prismaMock as unknown as PrismaService);
  });

  it('creates paired EXPENSE (BUSINESS) and INCOME (PERSONAL) with same transferPairId in one transaction', async () => {
    const created: any[] = [];
    prismaMock.$transaction.mockImplementation(async (fn: any) => {
      const tx = {
        transaction: {
          create: jest.fn().mockImplementation(({ data }: any) => {
            const rec = { id: `tx-${created.length + 1}`, ...data };
            created.push(rec);
            return Promise.resolve(rec);
          }),
        },
      };
      return fn(tx);
    });

    const result = await service.createProLabore('user-1', {
      businessAccountId: 'acc-pj',
      personalAccountId: 'acc-pf',
      amountCents: 600000,
      competenceMonth: '2026-12',
      dueDate: '2026-12-05',
      status: TransactionStatus.PAID,
    });

    expect(result.transferPairId).toBeDefined();
    expect(result.businessTransaction.workspaceId).toBe('ws-pj');
    expect(result.businessTransaction.type).toBe(TransactionType.EXPENSE);
    expect(result.businessTransaction.transferPairId).toBe(result.transferPairId);
    expect(result.personalTransaction.workspaceId).toBe('ws-pf');
    expect(result.personalTransaction.type).toBe(TransactionType.INCOME);
    expect(result.personalTransaction.transferPairId).toBe(result.transferPairId);
    expect(result.businessTransaction.amountCents).toBe(600000);
    expect(result.personalTransaction.amountCents).toBe(600000);
  });

  it('rejects pro-labore when origin account is not from BUSINESS workspace', async () => {
    await expect(
      service.createProLabore('user-1', {
        businessAccountId: 'acc-pf',
        personalAccountId: 'acc-pf',
        amountCents: 100000,
        competenceMonth: '2026-12',
        dueDate: '2026-12-05',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
