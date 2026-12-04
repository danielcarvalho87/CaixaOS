import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { ApiError, categoriesApi } from '@/lib/api';
import type { Category, TransactionType, Workspace } from '@/types/api';

const COLOR_SWATCHES = [
  '#10B981',
  '#06B6D4',
  '#38BDF8',
  '#2563EB',
  '#8B5CF6',
  '#EC4899',
  '#F43F5E',
  '#F59E0B',
  '#14B8A6',
  '#64748B',
];

interface CategoryWithWorkspace extends Category {
  workspace: Workspace;
}

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const { scope, activeWorkspace, targetWorkspaces, isConsolidated } =
    useWorkspace();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryWithWorkspace | null>(null);
  const [selectedWsId, setSelectedWsId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [color, setColor] = useState('#10B981');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const wsIds = targetWorkspaces.map((w) => w.id);

  const categoriesQuery = useQuery({
    queryKey: ['categories', scope, wsIds],
    enabled: wsIds.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        targetWorkspaces.map(async (ws) => {
          const items = await categoriesApi.list(ws.id);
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

      const payload = { name: name.trim(), type, color };
      if (editing) {
        return categoriesApi.update(wsId, editing.id, payload);
      }
      return categoriesApi.create(wsId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
      setModalOpen(false);
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError ? err.message : 'Erro ao salvar categoria',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (cat: CategoryWithWorkspace) =>
      categoriesApi.remove(cat.workspaceId, cat.id),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['overview-registry-summary'] });
    },
    onError: (err) => {
      setActionError(
        err instanceof ApiError ? err.message : 'Erro ao excluir categoria',
      );
    },
  });

  const categories = categoriesQuery.data ?? [];
  const incomeCategories = categories.filter((c) => c.type === 'INCOME');
  const expenseCategories = categories.filter((c) => c.type !== 'INCOME');

  const openCreateModal = (defaultType: TransactionType = 'EXPENSE') => {
    setEditing(null);
    setSelectedWsId(activeWorkspace?.id ?? targetWorkspaces[0]?.id ?? '');
    setName('');
    setType(defaultType);
    setColor(defaultType === 'INCOME' ? '#10B981' : '#F43F5E');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (cat: CategoryWithWorkspace) => {
    setEditing(cat);
    setSelectedWsId(cat.workspaceId);
    setName(cat.name);
    setType(cat.type);
    setColor(cat.color ?? '#10B981');
    setFormError(null);
    setModalOpen(true);
  };

  const renderGroup = (
    title: string,
    items: CategoryWithWorkspace[],
    groupType: TransactionType,
  ) => (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
        <div className="flex items-center gap-2">
          {groupType === 'INCOME' ? (
            <ArrowDownLeft className="h-4 w-4 text-income" />
          ) : (
            <ArrowUpRight className="h-4 w-4 text-expense" />
          )}
          <CardTitle className="text-base">
            {title}{' '}
            <span className="tabular-nums text-xs font-normal text-muted-foreground">
              ({items.length})
            </span>
          </CardTitle>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => openCreateModal(groupType)}
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            Nenhuma categoria cadastrada.
          </p>
        ) : (
          items.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between rounded-lg border border-border bg-background/50 px-3.5 py-2.5 transition-colors hover:bg-muted/40"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color ?? '#10B981' }}
                />
                <span className="truncate text-sm font-medium">{cat.name}</span>
                {isConsolidated && (
                  <Badge
                    variant={
                      cat.workspace.type === 'BUSINESS' ? 'income' : 'forecast'
                    }
                  >
                    {cat.workspace.type === 'BUSINESS' ? 'PJ' : 'PF'}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => openEditModal(cat)}
                  aria-label="Editar categoria"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 hover:text-expense"
                  onClick={() => {
                    if (
                      window.confirm(`Deseja excluir a categoria "${cat.name}"?`)
                    ) {
                      deleteMutation.mutate(cat);
                    }
                  }}
                  aria-label="Excluir categoria"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Categorias
          </h1>
          <p className="text-sm text-muted-foreground">
            Classifique receitas e despesas com planos de contas separados para PJ e PF.
          </p>
        </div>
        <Button onClick={() => openCreateModal('EXPENSE')}>
          <Plus className="h-4 w-4" />
          Nova Categoria
        </Button>
      </div>

      {actionError && (
        <div className="rounded-lg border border-expense/30 bg-expense/10 px-4 py-3 text-sm text-expense">
          {actionError}
        </div>
      )}

      {categoriesQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando categorias...</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {renderGroup('Entradas', incomeCategories, 'INCOME')}
          {renderGroup('Saídas', expenseCategories, 'EXPENSE')}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Categoria' : 'Nova Categoria'}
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
              <Label htmlFor="cat-ws">Workspace</Label>
              <Select
                id="cat-ws"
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
              <Label htmlFor="cat-name">Nome</Label>
              <Input
                id="cat-name"
                required
                minLength={2}
                placeholder="Ex.: Infraestrutura Cloud"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-type">Tipo</Label>
              <Select
                id="cat-type"
                value={type}
                onChange={(e) => setType(e.target.value as TransactionType)}
              >
                <option value="INCOME">Entrada</option>
                <option value="EXPENSE">Saída</option>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Cor de identificação</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`h-8 w-8 rounded-full border-2 transition-transform cursor-pointer ${
                    color === swatch
                      ? 'scale-110 border-foreground'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Selecionar cor ${swatch}`}
                />
              ))}
            </div>
          </div>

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
