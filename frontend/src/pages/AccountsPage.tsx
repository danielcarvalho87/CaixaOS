import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  Building2,
  CreditCard,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { accountsApi, ApiError } from '@/lib/api';
import { formatCentsToBRL } from '@/lib/currency';
import type { Account, AccountType, Workspace } from '@/types/api';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: 'Conta Corrente',
  SAVINGS: 'Poupança',
  CASH: 'Caixa / Dinheiro',
  INVESTMENT: 'Investimento',
  CREDIT_CARD: 'Cartão de Crédito',
};

const ACCOUNT_TYPE_ICONS: Record<
  AccountType,
  React.ComponentType<{ className?: string }>
> = {
  CHECKING: Landmark,
  SAVINGS: PiggyBank,
  CASH: Banknote,
  INVESTMENT: TrendingUp,
  CREDIT_CARD: CreditCard,
};

interface AccountWithWorkspace extends Account {
  workspace: Workspace;
}

export function AccountsPage() {
  const queryClient = useQueryClient();
  const { scope, activeWorkspace, targetWorkspaces, isConsolidated } =
    useWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountWithWorkspace | null>(null);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('CHECKING');
  const [initialBalance, setInitialBalance] = useState(0);
  const [creditLimit, setCreditLimit] = useState(0);
  const [closingDay, setClosingDay] = useState('10');
  const [dueDay, setDueDay] = useState('17');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const accountsQuery = useQuery({
    queryKey: ['accounts', scope, wsIds],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        targetWorkspaces.map(async (ws) => {
          const items = await accountsApi.list(ws.id);
          return items.map((item) => ({ ...item, workspace: ws }));
        }),
      );
      return results.flat();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const wsId = editing?.workspaceId ?? selectedWsId;
      if (!wsId) throw new Error('Workspace inválido');

      const isCard = type === 'CREDIT_CARD';
      const payload = {
        name: name.trim(),
        type,
        initialBalance,
        ...(isCard
          ? {
              creditLimit,
              closingDay: closingDay ? Number(closingDay) : undefined,
              dueDay: dueDay ? Number(dueDay) : undefined,
            }
          : {}),
        isActive,
      };

      if (editing) {
        return accountsApi.update(wsId, editing.id, payload);
      }
      return accountsApi.create(wsId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError ? err.message : 'Erro ao salvar conta',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (account: AccountWithWorkspace) =>
      accountsApi.remove(account.workspaceId, account.id),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.message : 'Erro ao excluir conta',
      );
    },
  });

  const accounts = accountsQuery.data ?? [];
  const { bankAccounts, creditCards, totalInitialCents, totalLimitCents } =
    useMemo(() => {
      const banks = accounts.filter((a) => a.type !== 'CREDIT_CARD');
      const cards = accounts.filter((a) => a.type === 'CREDIT_CARD');
      return {
        bankAccounts: banks,
        creditCards: cards,
        totalInitialCents: banks
          .filter((a) => a.isActive)
          .reduce((acc, item) => acc + item.initialBalance, 0),
        totalLimitCents: cards
          .filter((a) => a.isActive)
          .reduce((acc, item) => acc + (item.creditLimit ?? 0), 0),
      };
    }, [accounts]);

  const openCreateModal = () => {
    setEditing(null);
    setSelectedWsId(activeWorkspace?.id ?? targetWorkspaces[0]?.id ?? '');
    setName('');
    setType('CHECKING');
    setInitialBalance(0);
    setCreditLimit(0);
    setClosingDay('10');
    setDueDay('17');
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (account: AccountWithWorkspace) => {
    setEditing(account);
    setSelectedWsId(account.workspaceId);
    setName(account.name);
    setType(account.type);
    setInitialBalance(account.initialBalance);
    setCreditLimit(account.creditLimit ?? 0);
    setClosingDay(account.closingDay ? String(account.closingDay) : '');
    setDueDay(account.dueDay ? String(account.dueDay) : '');
    setIsActive(account.isActive);
    setFormError(null);
    setModalOpen(true);
  };

  const renderAccountCard = (account: AccountWithWorkspace) => {
    const Icon = ACCOUNT_TYPE_ICONS[account.type];
    const isCard = account.type === 'CREDIT_CARD';

    return (
      <Card
        key={account.id}
        className={!account.isActive ? 'opacity-60' : undefined}
      >
        <CardContent className="flex flex-col justify-between gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold leading-tight">{account.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {ACCOUNT_TYPE_LABELS[account.type]}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => openEditModal(account)}
                aria-label="Editar conta"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 hover:text-expense"
                onClick={() => {
                  if (
                    window.confirm(
                      `Deseja excluir a conta "${account.name}"?`,
                    )
                  ) {
                    deleteMutation.mutate(account);
                  }
                }}
                aria-label="Excluir conta"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isConsolidated && (
              <Badge
                variant={
                  account.workspace.type === 'BUSINESS' ? 'income' : 'forecast'
                }
              >
                {account.workspace.type === 'BUSINESS' ? 'PJ' : 'PF'}
              </Badge>
            )}
            <Badge variant={account.isActive ? 'income' : 'muted'}>
              {account.isActive ? 'Ativa' : 'Inativa'}
            </Badge>
            {isCard && account.closingDay && (
              <Badge variant="muted" className="tabular-nums">
                Fecha dia {account.closingDay}
              </Badge>
            )}
            {isCard && account.dueDay && (
              <Badge variant="warning" className="tabular-nums">
                Vence dia {account.dueDay}
              </Badge>
            )}
          </div>

          <div className="border-t border-border pt-3">
            {isCard ? (
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted-foreground">
                  Limite do cartão
                </span>
                <span className="tabular-nums text-lg font-bold text-forecast">
                  {formatCentsToBRL(account.creditLimit ?? 0)}
                </span>
              </div>
            ) : (
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted-foreground">
                  Saldo inicial
                </span>
                <span
                  className={`tabular-nums text-lg font-bold ${
                    account.initialBalance < 0 ? 'text-expense' : 'text-income'
                  }`}
                >
                  {formatCentsToBRL(account.initialBalance)}
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Contas & Cartões
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie contas bancárias, reservas e cartões de crédito isolados por workspace.
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          Nova Conta / Cartão
        </Button>
      </div>

      {actionError && (
        <div className="rounded-lg border border-expense/30 bg-expense/10 px-4 py-3 text-sm text-expense">
          {actionError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saldo Inicial Consolidado (Contas Ativas)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-income">
              {formatCentsToBRL(totalInitialCents)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Limite Total (Cartões Ativos)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-forecast">
              {formatCentsToBRL(totalLimitCents)}
            </p>
          </CardContent>
        </Card>
      </div>

      {accountsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando contas...</p>
      ) : accounts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Building2 className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">Nenhuma conta cadastrada neste escopo</p>
            <p className="text-xs text-muted-foreground">
              Adicione sua conta bancária PJ/PF ou cartão de crédito para começar.
            </p>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Cadastrar primeira conta
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {bankAccounts.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Contas Bancárias, Caixa & Investimentos ({bankAccounts.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {bankAccounts.map(renderAccountCard)}
              </div>
            </section>
          )}

          {creditCards.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Cartões de Crédito ({creditCards.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {creditCards.map(renderAccountCard)}
              </div>
            </section>
          )}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Conta / Cartão' : 'Nova Conta / Cartão'}
        description="Valores são armazenados em centavos inteiros para precisão financeira absoluta."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {isConsolidated && !editing && (
            <div className="space-y-1.5">
              <Label htmlFor="acc-ws">Workspace</Label>
              <Select
                id="acc-ws"
                value={selectedWsId}
                onChange={(e) => setSelectedWsId(e.target.value)}
              >
                {targetWorkspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.type === 'BUSINESS' ? 'PJ' : 'PF'})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-name">Nome</Label>
              <Input
                id="acc-name"
                required
                minLength={2}
                placeholder="Ex.: Inter PJ, Nubank Ultravioleta"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-type">Tipo</Label>
              <Select
                id="acc-type"
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {type === 'CREDIT_CARD' ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="acc-limit">Limite do cartão</Label>
                <CurrencyInput
                  id="acc-limit"
                  valueCents={creditLimit}
                  onChangeCents={setCreditLimit}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-closing">Dia de fechamento</Label>
                <Input
                  id="acc-closing"
                  type="number"
                  min={1}
                  max={31}
                  value={closingDay}
                  onChange={(e) => setClosingDay(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-due">Dia de vencimento</Label>
                <Input
                  id="acc-due"
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="acc-balance">Saldo inicial</Label>
              <CurrencyInput
                id="acc-balance"
                valueCents={initialBalance}
                onChangeCents={setInitialBalance}
                allowNegative
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Conta ativa para novos lançamentos
          </label>

          {formError && <p className="text-xs text-expense">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
