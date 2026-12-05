import { BadRequestException } from '@nestjs/common';
import { TransactionStatus, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  addMonthsToCompetence,
  addMonthsUtc,
  parseIsoDateToUtcMidnight,
  splitCentsIntoInstallments,
} from './date-utils';
import { TransactionsService } from './transactions.service';

describe('TransactionsService & date-utils', () => {
  let service: TransactionsService;
  let prismaMock: any;
  let workspacesMock: any;

  beforeEach(() => {
    prismaMock = {
      account: { findFirst: jest.fn().mockResolvedValue({ id: 'acc-1' }) },
      category: { findFirst: jest.fn().mockResolvedValue({ id: 'cat-1' }) },
      contact: { findFirst: jest.fn().mockResolvedValue({ id: 'ct-1' }) },
      project: { findFirst: jest.fn().mockResolvedValue(null) },
      transaction: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    workspacesMock = {
      assertWorkspaceAccess: jest.fn().mockResolvedValue({ id: 'ws-pj' }),
      findAllByUser: jest.fn().mockResolvedValue([{ id: 'ws-pj' }, { id: 'ws-pf' }]),
    };

    service = new TransactionsService(
      prismaMock as unknown as PrismaService,
      workspacesMock as unknown as WorkspacesService,
    );
  });

  it('splits integer cents without losing a single centavo', () => {
    const parts = splitCentsIntoInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it('clamps month-end dates safely when advancing installments (Jan 31 -> Feb 28)', () => {
    const jan31 = parseIsoDateToUtcMidnight('2026-01-31');
    const feb = addMonthsUtc(jan31, 1);
    const mar = addMonthsUtc(jan31, 2);

    expect(feb.toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(mar.toISOString().slice(0, 10)).toBe('2026-03-31');
    expect(addMonthsToCompetence('2026-11', 2)).toBe('2027-01');
  });

  it('generates N installments atomically with exact integer division', async () => {
    const createdRecords: any[] = [];
    prismaMock.$transaction.mockImplementation(async (fn: any) => {
      const tx = {
        transaction: {
          create: jest.fn().mockImplementation(({ data }: any) => {
            const rec = { id: `tx-${createdRecords.length + 1}`, ...data };
            createdRecords.push(rec);
            return Promise.resolve(rec);
          }),
        },
      };
      return fn(tx);
    });

    const result = await service.create('user-1', 'ws-pj', {
      accountId: 'acc-1',
      type: TransactionType.EXPENSE,
      description: 'Notebook Trabalho',
      amountCents: 10000,
      competenceMonth: '2026-12',
      dueDate: '2026-12-31',
      installmentTotal: 3,
      installmentMode: 'DIVIDE_TOTAL',
    });

    expect(Array.isArray(result)).toBe(true);
    expect(createdRecords).toHaveLength(3);
    expect(createdRecords.map((r) => r.amountCents)).toEqual([3334, 3333, 3333]);
    expect(createdRecords.map((r) => r.competenceMonth)).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(createdRecords.map((r) => r.installmentNumber)).toEqual([1, 2, 3]);
    expect(createdRecords[2].dueDate.toISOString().slice(0, 10)).toBe(
      '2027-02-28',
    );
  });

  it('syncs overdue pending transactions before listing', async () => {
    await service.findAll('user-1', 'ws-pj', { month: '2026-12' });

    expect(prismaMock.transaction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          workspaceId: 'ws-pj',
          status: TransactionStatus.PENDING,
        }),
        data: { status: TransactionStatus.OVERDUE },
      }),
    );
  });

  it('performs quick pay (PENDING -> PAID) updating paidAt and final amount', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      workspaceId: 'ws-pj',
      status: TransactionStatus.OVERDUE,
      amountCents: 50000,
      paymentMethod: 'BOLETO',
      nfIssued: false,
    });
    prismaMock.transaction.update.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'tx-1', ...data }),
    );

    const paid = await service.pay('user-1', 'ws-pj', 'tx-1', {
      amountCents: 51500,
      paidAt: '2026-12-04T15:00:00.000Z',
      nfIssued: true,
    });

    expect(paid.status).toBe(TransactionStatus.PAID);
    expect(paid.amountCents).toBe(51500);
    expect(paid.nfIssued).toBe(true);
    expect(paid.paidAt).toBeInstanceOf(Date);
  });

  it('rejects account from another workspace', async () => {
    prismaMock.account.findFirst.mockResolvedValue(null);

    await expect(
      service.create('user-1', 'ws-pj', {
        accountId: 'acc-from-pf',
        type: TransactionType.EXPENSE,
        description: 'Teste',
        amountCents: 1000,
        competenceMonth: '2026-12',
        dueDate: '2026-12-10',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
