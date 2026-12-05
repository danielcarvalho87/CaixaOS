import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  Check,
  CreditCard,
  Layers,
  Pencil,
  Plus,
  Tags,
  User as UserIcon,
  Users,
  Wallet,
} from 'lucide-react';
import { ProLaboreModal } from '@/components/transactions/ProLaboreModal';
import { TransactionFormModal } from '@/components/transactions/TransactionFormModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  accountsApi,
  ApiError,
  categoriesApi,
  contactsApi,
  transactionsApi,
  workspacesApi,
} from '@/lib/api';
import { formatCentsToBRL } from '@/lib/currency';
import {
  formatDateBR,
  formatMonthLabel,
  getCurrentMonthYYYYMM,
} from '@/lib/dates';

export function OverviewPage() {
  const { refreshWorkspaces } = useAuth();
  const { scope, activeWorkspace, targetWorkspaces, isConsolidated } =
    useWorkspace();
  const currentMonth = getCurrentMonthYYYYMM();

  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [newTxOpen, setNewTxOpen] = useState(false);
  const [proLaboreOpen, setProLaboreOpen] = useState(false);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const cashflowQuery = useQuery({
    queryKey: ['overview-cashflow', scope, wsIds, currentMonth],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const lists = await Promise.all(
        wsIds.map((id) => transactionsApi.list(id, { month: currentMonth })),
      );
      return lists.flat();
    },
  });

  const registryQuery = useQuery({
    queryKey: ['overview-registry-summary', scope, wsIds],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const [accountsLists, categoriesLists, contactsLists] = await Promise.all([
        Promise.all(wsIds.map((id) => accountsApi.list(id))),
        Promise.all(wsIds.map((id) => categoriesApi.list(id))),
        Promise.all(wsIds.map((id) => contactsApi.list(id))),
      ]);
      return {
        accountsCount: accountsLists.flat().length,
        categoriesCount: categoriesLists.flat().length,
        contactsCount: contactsLists.flat().length,
      };
    },
  });

  const renameMutation = useMutation({
    mutationFn: (name: string) => {
      if (!activeWorkspace) throw new Error('Selecione um workspace');
      return workspacesApi.rename(activeWorkspace.id, name);
    },
    onSuccess: async () => {
      await refreshWorkspaces();
      setRenameOpen(false);
    },
    onError: (err) => {
      setRenameError(
        err instanceof ApiError ? err.message : 'Erro ao renomear workspace',
      );
    },
  });

  const kpis = useMemo(() => {
    const txs = cashflowQuery.data ?? [];
    let incomePaid = 0;
    let incomePlanned = 0;
    let expensePaid = 0;
    let expensePlanned = 0;
    let overdueCents = 0;
    let overdueCount = 0;

    for (const tx of txs) {
      if (tx.status === 'CANCELED') continue;
      if (tx.status === 'OVERDUE') {
        overdueCount += 1;
        overdueCents += tx.amountCents;
      }
      if (isConsolidated && tx.transferPairId) continue;

      if (tx.type === 'INCOME') {
        incomePlanned += tx.amountCents;
        if (tx.status === 'PAID') incomePaid += tx.amountCents;
      } else if (tx.type === 'EXPENSE') {
        expensePlanned += tx.amountCents;
        if (tx.status === 'PAID') expensePaid += tx.amountCents;
      }
    }

    const pendingOrOverdue = txs
      .filter((t) => t.status === 'OVERDUE' || t.status === 'PENDING')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5);

    return {
      incomePaid,
      incomePlanned,
      expensePaid,
      expensePlanned,
      netPaid: incomePaid - expensePaid,
      netPlanned: incomePlanned - expensePlanned,
      overdueCents,
      overdueCount,
      pendingOrOverdue,
    };
  }, [cashflowQuery.data, isConsolidated]);

  const title =
    scope === 'CONSOLIDATED'
      ? 'Visão Consolidada (PJ + PF)'
      : activeWorkspace?.name ?? 'Visão Geral';

  const ScopeIcon =
    scope === 'BUSINESS'
      ? Building2
      : scope === 'PERSONAL'
        ? UserIcon
        : Layers;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ScopeIcon className="h-5 w-5 text-primary" />
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {title}
            </h1>
            {activeWorkspace && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Renomear workspace"
                onClick={() => {
                  setNewName(activeWorkspace.name);
                  setRenameError(null);
                  setRenameOpen(true);
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Resumo financeiro de <strong>{formatMonthLabel(currentMonth)}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setProLaboreOpen(true)}>
            <ArrowRightLeft className="h-4 w-4 text-warning" />
            Pró-labore (PJ → PF)
          </Button>
          <Button onClick={() => setNewTxOpen(true)}>
            <Plus className="h-4 w-4" />
            Novo Lançamento
          </Button>
        </div>
      </div>

      {/* KPIs do Mês Atual */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Entradas ({formatMonthLabel(currentMonth)})
            </CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-income" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-income">
              {formatCentsToBRL(kpis.incomePaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Previsto: {formatCentsToBRL(kpis.incomePlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saídas ({formatMonthLabel(currentMonth)})
            </CardTitle>
            <ArrowUpRight className="h-4 w-4 text-expense" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-expense">
              {formatCentsToBRL(kpis.expensePaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Previsto: {formatCentsToBRL(kpis.expensePlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saldo do Mês
            </CardTitle>
            <Wallet className="h-4 w-4 text-forecast" />
          </CardHeader>
          <CardContent>
            <p
              className={`tabular-nums text-2xl font-bold ${
                kpis.netPaid < 0 ? 'text-expense' : 'text-income'
              }`}
            >
              {formatCentsToBRL(kpis.netPaid)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              Projetado: {formatCentsToBRL(kpis.netPlanned)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Vencidos / Em Atraso
            </CardTitle>
            <AlertTriangle
              className={`h-4 w-4 ${
                kpis.overdueCount > 0 ? 'text-expense' : 'text-muted-foreground'
              }`}
            />
          </CardHeader>
          <CardContent>
            <p
              className={`tabular-nums text-2xl font-bold ${
                kpis.overdueCount > 0 ? 'text-expense' : 'text-foreground'
              }`}
            >
              {formatCentsToBRL(kpis.overdueCents)}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted-foreground">
              {kpis.overdueCount} lançamento(s) atrasado(s)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Próximos Vencimentos + Atalhos de Cadastro */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
            <CardTitle className="text-base">
              Próximos Vencimentos & Pendências
            </CardTitle>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Ver fluxo completo
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {kpis.pendingOrOverdue.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Nenhuma pendência aberta em {formatMonthLabel(currentMonth)}.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {kpis.pendingOrOverdue.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {tx.description}
                        </span>
                        <Badge
                          variant={
                            tx.status === 'OVERDUE' ? 'expense' : 'forecast'
                          }
                        >
                          {tx.status === 'OVERDUE' ? 'Atrasado' : 'Previsto'}
                        </Badge>
                      </div>
                      <p className="tabular-nums mt-0.5 text-xs text-muted-foreground">
                        Vence em {formatDateBR(tx.dueDate)} · {tx.account.name}
                      </p>
                    </div>
                    <span
                      className={`tabular-nums shrink-0 text-sm font-semibold ${
                        tx.type === 'INCOME' ? 'text-income' : 'text-expense'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}{' '}
                      {formatCentsToBRL(tx.amountCents)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Atalhos & Cadastros</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              {
                to: '/accounts',
                label: 'Contas & Cartões',
                count: registryQuery.data?.accountsCount ?? 0,
                icon: CreditCard,
              },
              {
                to: '/categories',
                label: 'Categorias',
                count: registryQuery.data?.categoriesCount ?? 0,
                icon: Tags,
              },
              {
                to: '/contacts',
                label: 'Contatos',
                count: registryQuery.data?.contactsCount ?? 0,
                icon: Users,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-3.5 py-2.5 text-sm transition-colors hover:border-primary/50"
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <Icon className="h-4 w-4 text-primary" />
                    {item.label}
                  </span>
                  <span className="tabular-nums text-xs text-muted-foreground">
                    {item.count}
                  </span>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <TransactionFormModal
        open={newTxOpen}
        onClose={() => setNewTxOpen(false)}
        defaultMonth={currentMonth}
      />

      <ProLaboreModal
        open={proLaboreOpen}
        onClose={() => setProLaboreOpen(false)}
        defaultMonth={currentMonth}
      />

      <Dialog
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Renomear workspace"
        description="Atualize o nome exibido para este workspace mantendo o isolamento PJ/PF."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setRenameError(null);
            renameMutation.mutate(newName);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="ws-name">Nome do workspace</Label>
            <Input
              id="ws-name"
              required
              minLength={2}
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          {renameError && (
            <p className="text-xs text-expense">{renameError}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRenameOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={renameMutation.isPending}>
              <Check className="h-4 w-4" />
              Salvar
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
