import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ProLaboreModal } from '@/components/transactions/ProLaboreModal';
import { QuickPayModal } from '@/components/transactions/QuickPayModal';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { accountsApi, ApiError, transactionsApi } from '@/lib/api';
import { formatCentsToBRL } from '@/lib/currency';
import {
  formatDateBR,
  formatMonthLabel,
  getCurrentMonthYYYYMM,
  shiftMonthYYYYMM,
} from '@/lib/dates';
import type {
  Transaction,
  TransactionStatus,
  TransactionType,
  Workspace,
} from '@/types/api';

interface TransactionWithWorkspace extends Transaction {
  workspace: Workspace;
}

const STATUS_LABELS: Record<TransactionStatus, string> = {
  PAID: 'Pago',
  PENDING: 'Previsto',
  OVERDUE: 'Atrasado',
  CANCELED: 'Cancelado',
};

const STATUS_VARIANTS: Record<
  TransactionStatus,
  'income' | 'forecast' | 'expense' | 'muted'
> = {
  PAID: 'income',
  PENDING: 'forecast',
  OVERDUE: 'expense',
  CANCELED: 'muted',
};

export function TransactionsPage() {
  const queryClient = useQueryClient();
  const { scope, activeWorkspace, targetWorkspaces, isConsolidated } =
    useWorkspace();

  const [month, setMonth] = useState(getCurrentMonthYYYYMM());
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | 'ALL'>(
    'ALL',
  );
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'ALL'>('ALL');
  const [accountFilter, setAccountFilter] = useState('');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [quickPayTx, setQuickPayTx] = useState<Transaction | null>(null);
  const [proLaboreOpen, setProLaboreOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const accountsQuery = useQuery({
    queryKey: ['accounts-filter', activeWorkspace?.id],
    enabled: Boolean(activeWorkspace?.id),
    queryFn: () => accountsApi.list(activeWorkspace!.id),
  });

  const transactionsQuery = useQuery({
    queryKey: [
      'transactions',
      scope,
      wsIds,
      month,
      statusFilter,
      typeFilter,
      accountFilter,
      search,
    ],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const lists = await Promise.all(
        targetWorkspaces.map(async (ws) => {
          const items = await transactionsApi.list(ws.id, {
            month,
            status: statusFilter === 'ALL' ? undefined : statusFilter,
            type: typeFilter === 'ALL' ? undefined : typeFilter,
            accountId:
              !isConsolidated && accountFilter ? accountFilter : undefined,
            search: search || undefined,
          });
          return items.map((tx) => ({ ...tx, workspace: ws }));
        }),
      );

      return lists
        .flat()
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({
      tx,
      deletePair,
    }: {
      tx: TransactionWithWorkspace;
      deletePair: boolean;
    }) => transactionsApi.remove(tx.workspaceId, tx.id, deletePair),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['overview-cashflow'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.message : 'Erro ao excluir lançamento',
      );
    },
  });

  const transactions = transactionsQuery.data ?? [];

  const summary = useMemo(() => {
    let incomePaid = 0;
    let incomePlanned = 0;
    let expensePaid = 0;
    let expensePlanned = 0;
    let overdueCount = 0;
    let overdueCents = 0;
    const neutralizedPairs = new Set<string>();

    for (const tx of transactions) {
      if (tx.status === 'CANCELED') continue;

      if (tx.status === 'OVERDUE') {
        overdueCount += 1;
        overdueCents += tx.amountCents;
      }

      // Regra de Negócio 4: Na visão Consolidado, lançamentos com transferPairId
      // são excluídos da soma de receitas/despesas globais para evitar dupla contagem.
      if (isConsolidated && tx.transferPairId) {
        neutralizedPairs.add(tx.transferPairId);
        continue;
      }

      if (tx.type === 'INCOME') {
        incomePlanned += tx.amountCents;
        if (tx.status === 'PAID') incomePaid += tx.amountCents;
      } else if (tx.type === 'EXPENSE') {
        expensePlanned += tx.amountCents;
        if (tx.status === 'PAID') expensePaid += tx.amountCents;
      }
    }

    return {
      incomePaid,
      incomePlanned,
      expensePaid,
      expensePlanned,
      netPaid: incomePaid - expensePaid,
      netPlanned: incomePlanned - expensePlanned,
      overdueCount,
      overdueCents,
      neutralizedPairsCount: neutralizedPairs.size,
    };
  }, [transactions, isConsolidated]);

  const handleDelete = (tx: TransactionWithWorkspace) => {
    if (tx.transferPairId) {
      const removeBoth = window.confirm(
        `Este lançamento faz parte de um Pró-labore (PJ → PF).\n\nClique em OK para excluir AMBAS as pontas (saída PJ e entrada PF), ou Cancelar para desistir.`,
      );
      if (removeBoth) {
        deleteMutation.mutate({ tx, deletePair: true });
      }
      return;
    }

    if (window.confirm(`Deseja excluir o lançamento "${tx.description}"?`)) {
      deleteMutation.mutate({ tx, deletePair: false });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Ações */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Fluxo de Caixa
          </h1>
          <p className="text-sm text-muted-foreground">
            Lançamentos por competência, vencimento e pagamento com parcelamento e baixa rápida.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setProLaboreOpen(true)}
          >
            <ArrowRightLeft className="h-4 w-4 text-warning" />
            Pró-labore (PJ → PF)
          </Button>
          <Button
            onClick={() => {
              setEditingTx(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Novo Lançamento
          </Button>
        </div>
      </div>

      {/* Navegador de Mês */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMonth((m) => shiftMonthYYYYMM(m, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-40 text-center font-display text-base font-semibold">
            {formatMonthLabel(month)}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMonth((m) => shiftMonthYYYYMM(m, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {month !== getCurrentMonthYYYYMM() && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMonth(getCurrentMonthYYYYMM())}
            >
              Mês atual
            </Button>
          )}
        </div>

        {isConsolidated && summary.neutralizedPairsCount > 0 && (
          <Badge variant="warning">
            {summary.neutralizedPairsCount} pró-labore(s) excluído(s) da soma consolidada
          </Badge>
        )}
      </div>

      {/* Cards KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Entradas (Realizado)
            </CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-income" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-income">
              {formatCentsToBRL(summary.incomePaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Previsto no mês: {formatCentsToBRL(summary.incomePlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saídas (Realizado)
            </CardTitle>
            <ArrowUpRight className="h-4 w-4 text-expense" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-expense">
              {formatCentsToBRL(summary.expensePaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Previsto no mês: {formatCentsToBRL(summary.expensePlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Resultado do Mês
            </CardTitle>
            <Wallet className="h-4 w-4 text-forecast" />
          </CardHeader>
          <CardContent>
            <p
              className={`tabular-nums text-2xl font-bold ${
                summary.netPaid < 0 ? 'text-expense' : 'text-income'
              }`}
            >
              {formatCentsToBRL(summary.netPaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Projetado: {formatCentsToBRL(summary.netPlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Em Atraso
            </CardTitle>
            <AlertTriangle
              className={`h-4 w-4 ${
                summary.overdueCount > 0
                  ? 'text-expense'
                  : 'text-muted-foreground'
              }`}
            />
          </CardHeader>
          <CardContent>
            <p
              className={`tabular-nums text-2xl font-bold ${
                summary.overdueCount > 0 ? 'text-expense' : 'text-foreground'
              }`}
            >
              {formatCentsToBRL(summary.overdueCents)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              {summary.overdueCount} lançamento(s) vencido(s)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'PENDING', 'OVERDUE', 'PAID', 'CANCELED'] as const).map(
            (st) => (
              <Button
                key={st}
                variant={statusFilter === st ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter(st)}
              >
                {st === 'ALL' ? 'Todos' : STATUS_LABELS[st]}
              </Button>
            ),
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filtrar por tipo"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as TransactionType | 'ALL')
            }
            className="w-36"
          >
            <option value="ALL">Todos tipos</option>
            <option value="INCOME">Entradas</option>
            <option value="EXPENSE">Saídas</option>
          </Select>

          {!isConsolidated && (
            <Select
              aria-label="Filtrar por conta"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="w-44"
            >
              <option value="">Todas contas</option>
              {(accountsQuery.data ?? []).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </Select>
          )}

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar descrição ou contato..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-expense/30 bg-expense/10 px-4 py-3 text-sm text-expense">
          {actionError}
        </div>
      )}

      {/* Tabela de Lançamentos */}
      <Card>
        <CardContent className="p-0">
          {transactionsQuery.isLoading ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              Carregando lançamentos...
            </p>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-10 text-center">
              <Wallet className="h-8 w-8 text-muted-foreground" />
              <p className="font-medium">
                Nenhum lançamento encontrado em {formatMonthLabel(month)}
              </p>
              <p className="text-xs text-muted-foreground">
                Registre uma entrada, saída parcelada ou transferência de Pró-labore para começar.
              </p>
              <Button
                size="sm"
                onClick={() => {
                  setEditingTx(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Novo Lançamento
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Vencimento</th>
                    <th className="px-4 py-3">Descrição</th>
                    <th className="px-4 py-3">Categoria / Conta</th>
                    <th className="px-4 py-3">Situação</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.map((tx) => {
                    const isIncome = tx.type === 'INCOME';
                    const canQuickPay =
                      tx.status === 'PENDING' || tx.status === 'OVERDUE';

                    return (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-muted/25"
                      >
                        <td className="whitespace-nowrap px-4 py-3.5 align-top">
                          <p className="tabular-nums font-medium">
                            {formatDateBR(tx.dueDate)}
                          </p>
                          {tx.paidAt && (
                            <p className="tabular-nums text-[11px] text-income">
                              Pago {formatDateBR(tx.paidAt)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-foreground">
                              {tx.description}
                            </span>
                            {tx.installmentNumber && tx.installmentTotal && (
                              <Badge variant="muted" className="tabular-nums">
                                {tx.installmentNumber}/{tx.installmentTotal}
                              </Badge>
                            )}
                            {tx.transferPairId && (
                              <Badge variant="warning">Pró-labore</Badge>
                            )}
                            {tx.nfIssued && (
                              <Badge variant="income" title="Nota Fiscal emitida">
                                <FileCheck2 className="h-3 w-3" />
                                NF
                              </Badge>
                            )}
                            {isConsolidated && (
                              <Badge
                                variant={
                                  tx.workspace.type === 'BUSINESS'
                                    ? 'income'
                                    : 'forecast'
                                }
                              >
                                {tx.workspace.type === 'BUSINESS' ? 'PJ' : 'PF'}
                              </Badge>
                            )}
                          </div>
                          {(tx.contact || tx.paymentMethod) && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {[tx.contact?.name, tx.paymentMethod]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex items-center gap-2">
                            {tx.category && (
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    tx.category.color ?? '#10B981',
                                }}
                              />
                            )}
                            <span className="text-xs font-medium">
                              {tx.category?.name ?? 'Sem categoria'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {tx.account.name}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 align-top">
                          <Badge variant={STATUS_VARIANTS[tx.status]}>
                            {STATUS_LABELS[tx.status]}
                          </Badge>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                          <span
                            className={`tabular-nums font-semibold ${
                              tx.status === 'CANCELED'
                                ? 'text-muted-foreground line-through'
                                : isIncome
                                  ? 'text-income'
                                  : 'text-expense'
                            }`}
                          >
                            {isIncome ? '+' : '-'}{' '}
                            {formatCentsToBRL(tx.amountCents)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                          <div className="inline-flex items-center gap-1">
                            {canQuickPay && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-income hover:bg-income/15 hover:text-income"
                                title="Baixa rápida (marcar como pago)"
                                onClick={() => setQuickPayTx(tx)}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Editar lançamento"
                              onClick={() => {
                                setEditingTx(tx);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-expense"
                              title="Excluir lançamento"
                              onClick={() => handleDelete(tx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <TransactionFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTx(null);
        }}
        defaultMonth={month}
        editing={editingTx}
      />

      <QuickPayModal
        transaction={quickPayTx}
        onClose={() => setQuickPayTx(null)}
      />

      <ProLaboreModal
        open={proLaboreOpen}
        onClose={() => setProLaboreOpen(false)}
        defaultMonth={month}
      />
    </div>
  );
}
