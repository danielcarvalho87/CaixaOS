import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import {
  accountsApi,
  ApiError,
  categoriesApi,
  contactsApi,
  transactionsApi,
} from '@/lib/api';
import { formatCentsToBRL } from '@/lib/currency';
import { extractIsoDate, getTodayIsoDate } from '@/lib/dates';
import type {
  InstallmentMode,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '@/types/api';

const PAYMENT_METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'PIX', label: 'PIX' },
  { value: 'BOLETO', label: 'Boleto' },
  { value: 'CARD', label: 'Cartão' },
  { value: 'TED', label: 'TED / Transferência' },
  { value: 'CASH', label: 'Dinheiro' },
];

interface TransactionFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultMonth: string;
  editing?: Transaction | null;
}

export function TransactionFormModal({
  open,
  onClose,
  defaultMonth,
  editing,
}: TransactionFormModalProps) {
  const queryClient = useQueryClient();
  const { activeWorkspace, targetWorkspaces, isConsolidated } = useWorkspace();

  const [selectedWsId, setSelectedWsId] = useState('');
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [description, setDescription] = useState('');
  const [amountCents, setAmountCents] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [contactId, setContactId] = useState('');
  const [competenceMonth, setCompetenceMonth] = useState(defaultMonth);
  const [dueDate, setDueDate] = useState(getTodayIsoDate());
  const [status, setStatus] = useState<TransactionStatus>('PENDING');
  const [paidAtDate, setPaidAtDate] = useState(getTodayIsoDate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('PIX');
  const [nfIssued, setNfIssued] = useState(false);
  const [installmentTotal, setInstallmentTotal] = useState(1);
  const [installmentMode, setInstallmentMode] =
    useState<InstallmentMode>('DIVIDE_TOTAL');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (editing) {
      setSelectedWsId(editing.workspaceId);
      setType(editing.type === 'TRANSFER' ? 'EXPENSE' : editing.type);
      setDescription(editing.description);
      setAmountCents(editing.amountCents);
      setAccountId(editing.accountId);
      setCategoryId(editing.categoryId ?? '');
      setContactId(editing.contactId ?? '');
      setCompetenceMonth(editing.competenceMonth);
      setDueDate(extractIsoDate(editing.dueDate));
      setStatus(editing.status === 'OVERDUE' ? 'PENDING' : editing.status);
      setPaidAtDate(extractIsoDate(editing.paidAt) || getTodayIsoDate());
      setPaymentMethod(editing.paymentMethod ?? '');
      setNfIssued(editing.nfIssued);
      setInstallmentTotal(1);
      setNotes(editing.notes ?? '');
    } else {
      const wsId = activeWorkspace?.id ?? targetWorkspaces[0]?.id ?? '';
      setSelectedWsId(wsId);
      setType('EXPENSE');
      setDescription('');
      setAmountCents(0);
      setAccountId('');
      setCategoryId('');
      setContactId('');
      setCompetenceMonth(defaultMonth);
      const today = getTodayIsoDate();
      setDueDate(
        today.startsWith(defaultMonth) ? today : `${defaultMonth}-10`,
      );
      setStatus('PENDING');
      setPaidAtDate(today);
      setPaymentMethod('PIX');
      setNfIssued(false);
      setInstallmentTotal(1);
      setInstallmentMode('DIVIDE_TOTAL');
      setNotes('');
    }
  }, [open, editing, activeWorkspace, targetWorkspaces, defaultMonth]);

  const activeWsObj = useMemo(
    () => targetWorkspaces.find((w) => w.id === selectedWsId) ?? null,
    [targetWorkspaces, selectedWsId],
  );

  const accountsQuery = useQuery({
    queryKey: ['accounts', selectedWsId],
    enabled: open && Boolean(selectedWsId),
    queryFn: () => accountsApi.list(selectedWsId),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', selectedWsId],
    enabled: open && Boolean(selectedWsId),
    queryFn: () => categoriesApi.list(selectedWsId),
  });

  const contactsQuery = useQuery({
    queryKey: ['contacts', selectedWsId],
    enabled: open && Boolean(selectedWsId),
    queryFn: () => contactsApi.list(selectedWsId),
  });

  const activeAccounts = useMemo(
    () => (accountsQuery.data ?? []).filter((a) => a.isActive || a.id === accountId),
    [accountsQuery.data, accountId],
  );

  useEffect(() => {
    if (!open || editing) return;
    if (
      activeAccounts.length > 0 &&
      !activeAccounts.some((a) => a.id === accountId)
    ) {
      setAccountId(activeAccounts[0].id);
    }
  }, [open, editing, activeAccounts, accountId]);

  const filteredCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => c.type === type),
    [categoriesQuery.data, type],
  );

  const installmentPreview = useMemo(() => {
    if (editing || installmentTotal <= 1 || amountCents <= 0) return null;
    if (installmentMode === 'REPEAT_VALUE') {
      return {
        first: amountCents,
        rest: amountCents,
        total: amountCents * installmentTotal,
      };
    }
    const base = Math.floor(amountCents / installmentTotal);
    const remainder = amountCents % installmentTotal;
    return {
      first: base + remainder,
      rest: base,
      total: amountCents,
    };
  }, [editing, installmentTotal, installmentMode, amountCents]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedWsId) throw new Error('Selecione um workspace');
      if (!accountId) throw new Error('Selecione uma conta ou cartão');
      if (amountCents < 1) throw new Error('Informe um valor maior que R$ 0,00');

      const paidAtIso =
        status === 'PAID' && paidAtDate
          ? `${paidAtDate}T12:00:00.000Z`
          : undefined;

      if (editing) {
        return transactionsApi.update(selectedWsId, editing.id, {
          accountId,
          categoryId: categoryId || null,
          contactId: contactId || null,
          type,
          description: description.trim(),
          amountCents,
          competenceMonth,
          dueDate,
          status,
          paidAt: status === 'PAID' ? (paidAtIso ?? new Date().toISOString()) : null,
          paymentMethod: paymentMethod || null,
          nfIssued,
          notes: notes.trim() || null,
        });
      }

      return transactionsApi.create(selectedWsId, {
        accountId,
        categoryId: categoryId || undefined,
        contactId: contactId || undefined,
        type,
        description: description.trim(),
        amountCents,
        competenceMonth,
        dueDate,
        status,
        paidAt: paidAtIso,
        paymentMethod: paymentMethod || undefined,
        nfIssued,
        installmentTotal: installmentTotal > 1 ? installmentTotal : undefined,
        installmentMode: installmentTotal > 1 ? installmentMode : undefined,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['overview-cashflow'] });
      onClose();
    },
    onError: (err) => {
      setFormError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Erro ao salvar lançamento',
      );
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Lançamento' : 'Novo Lançamento'}
      description="Preencha competência, vencimento e pagamento para manter fluxo realizado e projetado precisos."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setFormError(null);
          saveMutation.mutate();
        }}
        className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
      >
        {/* Seletor de Tipo: Entrada vs Saída */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setType('INCOME');
              setCategoryId('');
            }}
            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              type === 'INCOME'
                ? 'border-income bg-income/15 text-income'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" />
            Entrada (Receita)
          </button>
          <button
            type="button"
            onClick={() => {
              setType('EXPENSE');
              setCategoryId('');
            }}
            className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              type === 'EXPENSE'
                ? 'border-expense bg-expense/15 text-expense'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            Saída (Despesa)
          </button>
        </div>

        {isConsolidated && !editing && (
          <div className="space-y-1.5">
            <Label htmlFor="tx-ws">Workspace</Label>
            <Select
              id="tx-ws"
              value={selectedWsId}
              onChange={(e) => {
                setSelectedWsId(e.target.value);
                setAccountId('');
                setCategoryId('');
                setContactId('');
              }}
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
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tx-desc">Descrição</Label>
            <Input
              id="tx-desc"
              required
              minLength={2}
              placeholder="Ex.: Mensalidade Cliente X, Aluguel, AWS..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">
              {installmentTotal > 1 && installmentMode === 'DIVIDE_TOTAL'
                ? 'Valor total'
                : installmentTotal > 1
                  ? 'Valor de cada parcela'
                  : 'Valor'}
            </Label>
            <CurrencyInput
              id="tx-amount"
              valueCents={amountCents}
              onChangeCents={setAmountCents}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-account">Conta / Cartão</Label>
            {activeAccounts.length === 0 && !accountsQuery.isLoading ? (
              <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                Nenhuma conta cadastrada.{' '}
                <Link
                  to="/accounts"
                  onClick={onClose}
                  className="font-semibold underline"
                >
                  Criar conta
                </Link>
              </div>
            ) : (
              <Select
                id="tx-account"
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">Selecione...</option>
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tx-category">Categoria</Label>
            <Select
              id="tx-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Sem categoria</option>
              {filteredCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-contact">Contato (Cliente / Fornecedor)</Label>
            <Select
              id="tx-contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
            >
              <option value="">Nenhum</option>
              {(contactsQuery.data ?? []).map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Três Datas do CaixaOS */}
        <div className="grid gap-3 rounded-lg border border-border bg-background/50 p-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="tx-comp">Competência</Label>
            <Input
              id="tx-comp"
              type="month"
              required
              value={competenceMonth}
              onChange={(e) => setCompetenceMonth(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-due">Vencimento</Label>
            <Input
              id="tx-due"
              type="date"
              required
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                if (!editing && e.target.value.length >= 7) {
                  setCompetenceMonth(e.target.value.slice(0, 7));
                }
              }}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-status">Situação</Label>
            <Select
              id="tx-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TransactionStatus)}
            >
              <option value="PENDING">Pendente / Previsto</option>
              <option value="PAID">Pago / Recebido</option>
              <option value="CANCELED">Cancelado</option>
            </Select>
          </div>

          {status === 'PAID' && (
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="tx-paid-at">Data efetiva do pagamento</Label>
              <Input
                id="tx-paid-at"
                type="date"
                value={paidAtDate}
                onChange={(e) => setPaidAtDate(e.target.value)}
                className="tabular-nums"
              />
            </div>
          )}
        </div>

        {/* Parcelamento automático (apenas na criação) */}
        {!editing && (
          <div className="space-y-3 rounded-lg border border-border bg-background/50 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Layers className="h-3.5 w-3.5 text-forecast" />
              Parcelamento automático
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tx-inst">Número de parcelas</Label>
                <Input
                  id="tx-inst"
                  type="number"
                  min={1}
                  max={60}
                  value={installmentTotal}
                  onChange={(e) =>
                    setInstallmentTotal(
                      Math.max(1, Math.min(60, Number(e.target.value) || 1)),
                    )
                  }
                  className="tabular-nums"
                />
              </div>

              {installmentTotal > 1 && (
                <div className="space-y-1.5">
                  <Label htmlFor="tx-inst-mode">Cálculo do valor</Label>
                  <Select
                    id="tx-inst-mode"
                    value={installmentMode}
                    onChange={(e) =>
                      setInstallmentMode(e.target.value as InstallmentMode)
                    }
                  >
                    <option value="DIVIDE_TOTAL">Dividir valor total</option>
                    <option value="REPEAT_VALUE">Repetir em cada parcela</option>
                  </Select>
                </div>
              )}
            </div>

            {installmentPreview && (
              <p className="tabular-nums text-xs text-forecast">
                Serão gerados <strong>{installmentTotal} lançamentos</strong> mensais
                {installmentPreview.first !== installmentPreview.rest
                  ? ` (1ª parcela de ${formatCentsToBRL(installmentPreview.first)} e demais de ${formatCentsToBRL(installmentPreview.rest)})`
                  : ` de ${formatCentsToBRL(installmentPreview.first)}`}
                {' · Total: '}
                <strong>{formatCentsToBRL(installmentPreview.total)}</strong>
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tx-method">Forma de pagamento</Label>
            <Select
              id="tx-method"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod | '')
              }
            >
              <option value="">Não informado</option>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          {activeWsObj?.type !== 'PERSONAL' && (
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={nfIssued}
                  onChange={(e) => setNfIssued(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Nota Fiscal emitida (NF)
              </label>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tx-notes">Observações</Label>
          <textarea
            id="tx-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalhes adicionais, número da NF ou referência..."
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          />
        </div>

        {formError && (
          <div className="rounded-lg border border-expense/30 bg-expense/10 px-3 py-2 text-xs text-expense">
            {formError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={saveMutation.isPending || activeAccounts.length === 0}
          >
            {saveMutation.isPending
              ? 'Salvando...'
              : editing
                ? 'Salvar alterações'
                : installmentTotal > 1
                  ? `Gerar ${installmentTotal} parcelas`
                  : 'Registrar lançamento'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
