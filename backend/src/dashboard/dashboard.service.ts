import { Injectable } from '@nestjs/common';
import {
  AccountType,
  ContractStatus,
  ProjectStage,
  TransactionStatus,
  TransactionType,
  Workspace,
  WorkspaceType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  addMonthsToCompetence,
  getTodayUtcDate,
} from '../transactions/date-utils';
import { TransactionsService } from '../transactions/transactions.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface CategorySummaryItem {
  categoryId: string | null;
  name: string;
  color: string;
  paidCents: number;
  plannedCents: number;
  percentage: number;
}

export interface MonthlyCashflowPoint {
  month: string;
  incomePaidCents: number;
  incomePlannedCents: number;
  expensePaidCents: number;
  expensePlannedCents: number;
  netPaidCents: number;
  netPlannedCents: number;
}

export interface HorizonProjection {
  days: 30 | 60 | 90;
  expectedIncomeCents: number;
  expectedExpenseCents: number;
  projectedNetCents: number;
  projectedEndBalanceCents: number;
}

export interface AccountBalanceItem {
  id: string;
  name: string;
  type: AccountType;
  workspaceId: string;
  workspaceType: WorkspaceType;
  initialBalanceCents: number;
  paidIncomeCents: number;
  paidExpenseCents: number;
  currentBalanceCents: number;
  creditLimitCents: number | null;
  openInvoiceCents: number;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspacesService: WorkspacesService,
    private readonly transactionsService: TransactionsService,
  ) {}

  async getSummary(
    userId: string,
    workspaceIdParam?: string,
    monthParam?: string,
    monthsCount: 6 | 12 = 6,
  ) {
    const isConsolidated =
      !workspaceIdParam || workspaceIdParam === 'CONSOLIDATED';

    let targetWorkspaces: Workspace[];
    if (isConsolidated) {
      targetWorkspaces = await this.workspacesService.findAllByUser(userId);
    } else {
      const ws = await this.workspacesService.assertWorkspaceAccess(
        userId,
        workspaceIdParam,
      );
      targetWorkspaces = [ws];
    }

    const wsIds = targetWorkspaces.map((w) => w.id);
    const wsTypeById = new Map<string, WorkspaceType>(
      targetWorkspaces.map((w) => [w.id, w.type]),
    );

    const now = new Date();
    const referenceMonth =
      monthParam ??
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    await Promise.all(
      wsIds.map((id) => this.transactionsService.syncOverdueForWorkspace(id, now)),
    );

    const monthsBefore = monthsCount === 12 ? 8 : 3;
    const windowMonths = Array.from({ length: monthsCount }, (_, idx) =>
      addMonthsToCompetence(referenceMonth, idx - monthsBefore),
    );

    const todayUtc = getTodayUtcDate(now);
    const maxProjectionDate = new Date(todayUtc.getTime() + 90 * 86_400_000);

    const businessWorkspace = targetWorkspaces.find(
      (w) => w.type === WorkspaceType.BUSINESS,
    );

    const [
      accounts,
      paidByAccount,
      windowTransactions,
      openProjectionTransactions,
      activeContracts,
      activeProjectsCount,
    ] = await Promise.all([
      this.prisma.account.findMany({
        where: { workspaceId: { in: wsIds }, isActive: true },
        orderBy: [{ type: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        where: {
          workspaceId: { in: wsIds },
          status: TransactionStatus.PAID,
        },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.findMany({
        where: {
          workspaceId: { in: wsIds },
          competenceMonth: { in: windowMonths },
          status: { not: TransactionStatus.CANCELED },
        },
        include: {
          category: { select: { id: true, name: true, color: true } },
        },
      }),
      this.prisma.transaction.findMany({
        where: {
          workspaceId: { in: wsIds },
          status: { in: [TransactionStatus.PENDING, TransactionStatus.OVERDUE] },
          dueDate: { lte: maxProjectionDate },
        },
        select: {
          type: true,
          amountCents: true,
          dueDate: true,
          transferPairId: true,
        },
      }),
      businessWorkspace
        ? this.prisma.recurringContract.findMany({
            where: {
              workspaceId: businessWorkspace.id,
              status: { in: [ContractStatus.ACTIVE, ContractStatus.RENEWING] },
            },
            select: { monthlyValueCents: true },
          })
        : Promise.resolve([] as { monthlyValueCents: number }[]),
      businessWorkspace
        ? this.prisma.project.count({
            where: {
              workspaceId: businessWorkspace.id,
              stage: {
                notIn: [ProjectStage.DELIVERED, ProjectStage.CANCELED],
              },
            },
          })
        : Promise.resolve(0),
    ]);

    // 1. Account balances (real bank position + credit card invoice for referenceMonth)
    const paidMap = new Map<string, { income: number; expense: number }>();
    for (const row of paidByAccount) {
      const current = paidMap.get(row.accountId) ?? { income: 0, expense: 0 };
      const sum = row._sum.amountCents ?? 0;
      if (row.type === TransactionType.INCOME) current.income += sum;
      if (row.type === TransactionType.EXPENSE) current.expense += sum;
      paidMap.set(row.accountId, current);
    }

    const cardInvoiceByAccount = new Map<string, number>();
    for (const tx of windowTransactions) {
      if (
        tx.competenceMonth === referenceMonth &&
        tx.type === TransactionType.EXPENSE
      ) {
        cardInvoiceByAccount.set(
          tx.accountId,
          (cardInvoiceByAccount.get(tx.accountId) ?? 0) + tx.amountCents,
        );
      }
    }

    const accountBalances: AccountBalanceItem[] = accounts.map((acc) => {
      const totals = paidMap.get(acc.id) ?? { income: 0, expense: 0 };
      const currentBalanceCents =
        acc.initialBalance + totals.income - totals.expense;
      return {
        id: acc.id,
        name: acc.name,
        type: acc.type,
        workspaceId: acc.workspaceId,
        workspaceType: wsTypeById.get(acc.workspaceId) ?? WorkspaceType.BUSINESS,
        initialBalanceCents: acc.initialBalance,
        paidIncomeCents: totals.income,
        paidExpenseCents: totals.expense,
        currentBalanceCents,
        creditLimitCents: acc.creditLimit,
        openInvoiceCents:
          acc.type === AccountType.CREDIT_CARD
            ? (cardInvoiceByAccount.get(acc.id) ?? 0)
            : 0,
      };
    });

    const currentBalanceCents = accountBalances
      .filter((a) => a.type !== AccountType.CREDIT_CARD)
      .reduce((sum, acc) => sum + acc.currentBalanceCents, 0);

    // 2. Monthly cashflow series (realized vs. planned)
    const seriesByMonth = new Map<string, MonthlyCashflowPoint>();
    for (const m of windowMonths) {
      seriesByMonth.set(m, {
        month: m,
        incomePaidCents: 0,
        incomePlannedCents: 0,
        expensePaidCents: 0,
        expensePlannedCents: 0,
        netPaidCents: 0,
        netPlannedCents: 0,
      });
    }

    let overdueCount = 0;
    let overdueCents = 0;
    let neutralizedProLaboreCents = 0;

    const expenseCatMap = new Map<
      string,
      {
        categoryId: string | null;
        name: string;
        color: string;
        paidCents: number;
        plannedCents: number;
      }
    >();
    const incomeCatMap = new Map<
      string,
      {
        categoryId: string | null;
        name: string;
        color: string;
        paidCents: number;
        plannedCents: number;
      }
    >();

    for (const tx of windowTransactions) {
      const isRefMonth = tx.competenceMonth === referenceMonth;

      if (isRefMonth && tx.status === TransactionStatus.OVERDUE) {
        overdueCount += 1;
        overdueCents += tx.amountCents;
      }

      // Regra de Negócio 4: Neutralizar pares de Pró-labore na visão Consolidado
      if (isConsolidated && tx.transferPairId) {
        if (isRefMonth && tx.type === TransactionType.EXPENSE) {
          neutralizedProLaboreCents += tx.amountCents;
        }
        continue;
      }

      const point = seriesByMonth.get(tx.competenceMonth);
      if (point) {
        if (tx.type === TransactionType.INCOME) {
          point.incomePlannedCents += tx.amountCents;
          if (tx.status === TransactionStatus.PAID) {
            point.incomePaidCents += tx.amountCents;
          }
        } else if (tx.type === TransactionType.EXPENSE) {
          point.expensePlannedCents += tx.amountCents;
          if (tx.status === TransactionStatus.PAID) {
            point.expensePaidCents += tx.amountCents;
          }
        }
      }

      if (isRefMonth) {
        const targetMap =
          tx.type === TransactionType.INCOME
            ? incomeCatMap
            : tx.type === TransactionType.EXPENSE
              ? expenseCatMap
              : null;

        if (targetMap) {
          const key = tx.category?.id ?? 'uncategorized';
          const entry = targetMap.get(key) ?? {
            categoryId: tx.category?.id ?? null,
            name: tx.category?.name ?? 'Sem categoria',
            color: tx.category?.color ?? '#64748B',
            paidCents: 0,
            plannedCents: 0,
          };
          entry.plannedCents += tx.amountCents;
          if (tx.status === TransactionStatus.PAID) {
            entry.paidCents += tx.amountCents;
          }
          targetMap.set(key, entry);
        }
      }
    }

    const cashflowSeries = windowMonths.map((m) => {
      const p = seriesByMonth.get(m)!;
      p.netPaidCents = p.incomePaidCents - p.expensePaidCents;
      p.netPlannedCents = p.incomePlannedCents - p.expensePlannedCents;
      return p;
    });

    const refPoint = seriesByMonth.get(referenceMonth)!;

    const finalizeCategories = (
      map: Map<
        string,
        {
          categoryId: string | null;
          name: string;
          color: string;
          paidCents: number;
          plannedCents: number;
        }
      >,
    ): CategorySummaryItem[] => {
      const items = Array.from(map.values()).sort(
        (a, b) => b.plannedCents - a.plannedCents,
      );
      const totalPlanned = items.reduce((s, i) => s + i.plannedCents, 0);
      return items.map((item) => ({
        ...item,
        percentage:
          totalPlanned > 0
            ? Math.round((item.plannedCents * 1000) / totalPlanned) / 10
            : 0,
      }));
    };

    // 3. 30 / 60 / 90 day cashflow projection
    const horizons: (30 | 60 | 90)[] = [30, 60, 90];
    const projection30_60_90: HorizonProjection[] = horizons.map((days) => {
      const cutoff = new Date(todayUtc.getTime() + days * 86_400_000);
      let expectedIncomeCents = 0;
      let expectedExpenseCents = 0;

      for (const tx of openProjectionTransactions) {
        if (isConsolidated && tx.transferPairId) continue;
        if (tx.dueDate <= cutoff) {
          if (tx.type === TransactionType.INCOME) {
            expectedIncomeCents += tx.amountCents;
          } else if (tx.type === TransactionType.EXPENSE) {
            expectedExpenseCents += tx.amountCents;
          }
        }
      }

      const projectedNetCents = expectedIncomeCents - expectedExpenseCents;
      return {
        days,
        expectedIncomeCents,
        expectedExpenseCents,
        projectedNetCents,
        projectedEndBalanceCents: currentBalanceCents + projectedNetCents,
      };
    });

    const mrrCents = activeContracts.reduce(
      (sum, c) => sum + c.monthlyValueCents,
      0,
    );

    return {
      scope: isConsolidated
        ? 'CONSOLIDATED'
        : targetWorkspaces[0].type,
      month: referenceMonth,
      kpis: {
        incomePaidCents: refPoint.incomePaidCents,
        incomePlannedCents: refPoint.incomePlannedCents,
        expensePaidCents: refPoint.expensePaidCents,
        expensePlannedCents: refPoint.expensePlannedCents,
        netPaidCents: refPoint.netPaidCents,
        netPlannedCents: refPoint.netPlannedCents,
        overdueCount,
        overdueCents,
        currentBalanceCents,
        mrrCents,
        arrCents: mrrCents * 12,
        activeProjectsCount,
        neutralizedProLaboreCents,
      },
      cashflowSeries,
      projection30_60_90,
      expensesByCategory: finalizeCategories(expenseCatMap),
      incomesByCategory: finalizeCategories(incomeCatMap),
      accountBalances,
    };
  }
}
