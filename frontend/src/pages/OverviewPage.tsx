import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Layers,
  Pencil,
  Tags,
  User as UserIcon,
  Users,
  Wallet,
} from 'lucide-react';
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
  workspacesApi,
} from '@/lib/api';
import { formatCentsToBRL } from '@/lib/currency';

export function OverviewPage() {
  const { refreshWorkspaces } = useAuth();
  const { scope, activeWorkspace, targetWorkspaces } = useWorkspace();
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const summaryQuery = useQuery({
    queryKey: ['overview-registry-summary', scope, wsIds],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const [accountsLists, categoriesLists, contactsLists] = await Promise.all([
        Promise.all(wsIds.map((id) => accountsApi.list(id))),
        Promise.all(wsIds.map((id) => categoriesApi.list(id))),
        Promise.all(wsIds.map((id) => contactsApi.list(id))),
      ]);

      const accounts = accountsLists.flat();
      const categories = categoriesLists.flat();
      const contacts = contactsLists.flat();

      const totalInitialBalanceCents = accounts
        .filter((acc) => acc.isActive && acc.type !== 'CREDIT_CARD')
        .reduce((sum, acc) => sum + acc.initialBalance, 0);

      const totalCreditLimitCents = accounts
        .filter((acc) => acc.isActive && acc.type === 'CREDIT_CARD')
        .reduce((sum, acc) => sum + (acc.creditLimit ?? 0), 0);

      return {
        accountsCount: accounts.length,
        activeCardsCount: accounts.filter(
          (a) => a.isActive && a.type === 'CREDIT_CARD',
        ).length,
        categoriesCount: categories.length,
        contactsCount: contacts.length,
        totalInitialBalanceCents,
        totalCreditLimitCents,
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
            Base de cadastros ativa na Fase 1. Gráficos e projeções de caixa chegam nas Fases 2 a 4.
          </p>
        </div>

        <Badge variant={scope === 'BUSINESS' ? 'income' : scope === 'PERSONAL' ? 'forecast' : 'warning'}>
          {scope === 'BUSINESS'
            ? 'Isolamento PJ ativo'
            : scope === 'PERSONAL'
              ? 'Isolamento PF ativo'
              : 'Agregação PJ + PF'}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Saldo Inicial em Contas
            </CardTitle>
            <Wallet className="h-4 w-4 text-income" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-income">
              {formatCentsToBRL(summaryQuery.data?.totalInitialBalanceCents ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summaryQuery.data?.accountsCount ?? 0} conta(s) cadastrada(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Limite em Cartões
            </CardTitle>
            <CreditCard className="h-4 w-4 text-forecast" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold text-forecast">
              {formatCentsToBRL(summaryQuery.data?.totalCreditLimitCents ?? 0)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summaryQuery.data?.activeCardsCount ?? 0} cartão(ões) ativo(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Categorias
            </CardTitle>
            <Tags className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold">
              {summaryQuery.data?.categoriesCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Entradas e saídas classificadas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Contatos
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <p className="tabular-nums text-2xl font-bold">
              {summaryQuery.data?.contactsCount ?? 0}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Clientes, fornecedores e freelancers
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            to: '/accounts',
            title: 'Contas & Cartões',
            desc: 'Cadastre contas bancárias, caixa, investimentos e cartões com limite, fechamento e vencimento.',
            icon: CreditCard,
          },
          {
            to: '/categories',
            title: 'Categorias',
            desc: 'Organize entradas e saídas com cores semânticas separadas entre Empresa (PJ) e Pessoal (PF).',
            icon: Tags,
          },
          {
            to: '/contacts',
            title: 'Contatos',
            desc: 'Centralize clientes, fornecedores e freelancers com CPF/CNPJ e chave PIX para faturamento.',
            icon: Users,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.to} to={item.to} className="group block">
              <Card className="h-full transition-colors group-hover:border-primary/50">
                <CardContent className="flex h-full flex-col justify-between gap-4 p-6">
                  <div className="space-y-3">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h2 className="font-display text-base font-semibold">
                      {item.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                    Gerenciar
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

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
