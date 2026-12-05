import {
  AccountType,
  TransactionStatus,
  TransactionType,
  WorkspaceType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService (Relatórios)', () => {
  let service: DashboardService;
  let prismaMock: any;
  let workspacesMock: any;
  let transactionsMock: any;

  beforeEach(() => {
    prismaMock = {
      account: { findMany: jest.fn() },
      transaction: {
        groupBy: jest.fn(),
        findMany: jest.fn(),
      },
      recurringContract: { findMany: jest.fn().mockResolvedValue([]) },
      project: { count: jest.fn().mockResolvedValue(2) },
    };

    workspacesMock = {
      findAllByUser: jest.fn().mockResolvedValue([
        { id: 'ws-pj', type: WorkspaceType.BUSINESS, name: 'Empresa (PJ)' },
        { id: 'ws-pf', type: WorkspaceType.PERSONAL, name: 'Pessoal (PF)' },
      ]),
      assertWorkspaceAccess: jest.fn().mockResolvedValue({
        id: 'ws-pj',
        type: WorkspaceType.BUSINESS,
        name: 'Empresa (PJ)',
      }),
    };

    transactionsMock = {
      syncOverdueForWorkspace: jest.fn().mockResolvedValue(undefined),
    };

    service = new DashboardService(
      prismaMock as unknown as PrismaService,
      workspacesMock as unknown as WorkspacesService,
      transactionsMock as unknown as TransactionsService,
    );
  });

  it('neutralizes pro-labore pairs in CONSOLIDATED mode while keeping exact account balances', async () => {
    prismaMock.account.findMany.mockResolvedValue([
      {
        id: 'acc-pj',
        workspaceId: 'ws-pj',
        name: 'Inter PJ',
        type: AccountType.CHECKING,
        initialBalance: 1000000,
        creditLimit: null,
      },
      {
        id: 'acc-pf',
        workspaceId: 'ws-pf',
        name: 'Nubank PF',
        type: AccountType.CHECKING,
        initialBalance: 200000,
        creditLimit: null,
      },
    ]);

    prismaMock.transaction.groupBy.mockResolvedValue([
      {
        accountId: 'acc-pj',
        type: TransactionType.INCOME,
        _sum: { amountCents: 1500000 },
      },
      {
        accountId: 'acc-pj',
        type: TransactionType.EXPENSE,
        _sum: { amountCents: 600000 },
      },
      {
        accountId: 'acc-pf',
        type: TransactionType.INCOME,
        _sum: { amountCents: 500000 },
      },
      {
        accountId: 'acc-pf',
        type: TransactionType.EXPENSE,
        _sum: { amountCents: 150000 },
      },
    ]);

    prismaMock.transaction.findMany
      .mockResolvedValueOnce([
        // Client revenue (PJ)
        {
          accountId: 'acc-pj',
          type: TransactionType.INCOME,
          status: TransactionStatus.PAID,
          amountCents: 1500000,
          competenceMonth: '2026-12',
          transferPairId: null,
          category: { id: 'c1', name: 'Mensalidades', color: '#10B981' },
        },
        // Pro-labore EXPENSE leg (PJ) - MUST be excluded from consolidated totals
        {
          accountId: 'acc-pj',
          type: TransactionType.EXPENSE,
          status: TransactionStatus.PAID,
          amountCents: 500000,
          competenceMonth: '2026-12',
          transferPairId: 'pair-1',
          category: { id: 'c2', name: 'Pró-labore', color: '#F59E0B' },
        },
        // Pro-labore INCOME leg (PF) - MUST be excluded from consolidated totals
        {
          accountId: 'acc-pf',
          type: TransactionType.INCOME,
          status: TransactionStatus.PAID,
          amountCents: 500000,
          competenceMonth: '2026-12',
          transferPairId: 'pair-1',
          category: { id: 'c3', name: 'Pró-labore', color: '#10B981' },
        },
        // Software expense (PJ)
        {
          accountId: 'acc-pj',
          type: TransactionType.EXPENSE,
          status: TransactionStatus.PAID,
          amountCents: 100000,
          competenceMonth: '2026-12',
          transferPairId: null,
          category: { id: 'c4', name: 'Software', color: '#8B5CF6' },
        },
        // Living expense (PF)
        {
          accountId: 'acc-pf',
          type: TransactionType.EXPENSE,
          status: TransactionStatus.PAID,
          amountCents: 150000,
          competenceMonth: '2026-12',
          transferPairId: null,
          category: { id: 'c5', name: 'Moradia', color: '#F43F5E' },
        },
      ])
      .mockResolvedValueOnce([]);

    const summary = await service.getSummary(
      'user-1',
      'CONSOLIDATED',
      '2026-12',
      6,
    );

    expect(summary.scope).toBe('CONSOLIDATED');
    expect(summary.kpis.incomePaidCents).toBe(1500000);
    expect(summary.kpis.expensePaidCents).toBe(250000);
    expect(summary.kpis.netPaidCents).toBe(1250000);
    expect(summary.kpis.neutralizedProLaboreCents).toBe(500000);
    // Total current balance: PJ (1000000 + 1500000 - 600000 = 1900000) + PF (200000 + 500000 - 150000 = 550000)
    expect(summary.kpis.currentBalanceCents).toBe(2450000);
    expect(summary.expensesByCategory).toHaveLength(2);
    expect(summary.expensesByCategory[0].name).toBe('Moradia');
    expect(summary.expensesByCategory[0].percentage).toBe(60);
    expect(summary.cashflowSeries).toHaveLength(6);
    expect(summary.projection30_60_90).toHaveLength(3);
  });
});
