import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { accountsApi, ApiError, transfersApi } from '@/lib/api';
import { getTodayIsoDate } from '@/lib/dates';
import type { PaymentMethod } from '@/types/api';

interface ProLaboreModalProps {
  open: boolean;
  onClose: () => void;
  defaultMonth: string;
}

export function ProLaboreModal({
  open,
  onClose,
  defaultMonth,
}: ProLaboreModalProps) {
  const queryClient = useQueryClient();
  const { businessWorkspace, personalWorkspace } = useWorkspace();

  const [businessAccountId, setBusinessAccountId] = useState('');
  const [personalAccountId, setPersonalAccountId] = useState('');
  const [amountCents, setAmountCents] = useState(0);
  const [description, setDescription] = useState(
    'Pró-labore / Retirada de Sócio',
  );
  const [competenceMonth, setCompetenceMonth] = useState(defaultMonth);
  const [dueDate, setDueDate] = useState(getTodayIsoDate());
  const [status, setStatus] = useState<'PAID' | 'PENDING'>('PAID');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pjAccountsQuery = useQuery({
    queryKey: ['accounts', businessWorkspace?.id],
    enabled: open && Boolean(businessWorkspace?.id),
    queryFn: () => accountsApi.list(businessWorkspace!.id),
  });

  const pfAccountsQuery = useQuery({
    queryKey: ['accounts', personalWorkspace?.id],
    enabled: open && Boolean(personalWorkspace?.id),
    queryFn: () => accountsApi.list(personalWorkspace!.id),
  });

  const pjAccounts = (pjAccountsQuery.data ?? []).filter((a) => a.isActive);
  const pfAccounts = (pfAccountsQuery.data ?? []).filter((a) => a.isActive);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAmountCents(0);
    setDescription('Pró-labore / Retirada de Sócio');
    setCompetenceMonth(defaultMonth);
    const today = getTodayIsoDate();
    setDueDate(today.startsWith(defaultMonth) ? today : `${defaultMonth}-05`);
    setStatus('PAID');
    setPaymentMethod('PIX');
    setNotes('');
  }, [open, defaultMonth]);

  useEffect(() => {
    if (!open) return;
    if (pjAccounts.length > 0 && !pjAccounts.some((a) => a.id === businessAccountId)) {
      setBusinessAccountId(pjAccounts[0].id);
    }
    if (pfAccounts.length > 0 && !pfAccounts.some((a) => a.id === personalAccountId)) {
      setPersonalAccountId(pfAccounts[0].id);
    }
  }, [open, pjAccounts, pfAccounts, businessAccountId, personalAccountId]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!businessAccountId || !personalAccountId) {
        throw new Error('Selecione uma conta PJ e uma conta PF');
      }
      if (amountCents < 1) {
        throw new Error('Informe um valor maior que R$ 0,00');
      }
      return transfersApi.createProLabore({
        businessAccountId,
        personalAccountId,
        amountCents,
        competenceMonth,
        dueDate,
        paidAt: status === 'PAID' ? `${dueDate}T12:00:00.000Z` : undefined,
        status,
        description: description.trim() || undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['overview-cashflow'] });
      onClose();
    },
    onError: (err) => {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Erro ao registrar pró-labore',
      );
    },
  });

  const missingAccounts =
    (!pjAccountsQuery.isLoading && pjAccounts.length === 0) ||
    (!pfAccountsQuery.isLoading && pfAccounts.length === 0);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Ponte Pró-labore (PJ → PF)"
      description="Cria 1 saída na Empresa (PJ) e 1 entrada no Pessoal (PF) vinculadas pelo mesmo par, sem dupla contagem no Consolidado."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          mutation.mutate();
        }}
        className="space-y-4"
      >
        {missingAccounts && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            É necessário ter ao menos 1 conta ativa em <strong>Empresa (PJ)</strong> e 1 conta ativa em{' '}
            <strong>Pessoal (PF)</strong>.{' '}
            <Link to="/accounts" onClick={onClose} className="font-semibold underline">
              Ir para Contas & Cartões
            </Link>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pl-pj-acc">Conta de origem (Empresa PJ)</Label>
            <Select
              id="pl-pj-acc"
              required
              value={businessAccountId}
              onChange={(e) => setBusinessAccountId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {pjAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pl-pf-acc">Conta de destino (Pessoal PF)</Label>
            <Select
              id="pl-pf-acc"
              required
              value={personalAccountId}
              onChange={(e) => setPersonalAccountId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {pfAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pl-amount">Valor da retirada</Label>
            <CurrencyInput
              id="pl-amount"
              valueCents={amountCents}
              onChangeCents={setAmountCents}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pl-method">Forma</Label>
            <Select
              id="pl-method"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod)
              }
            >
              <option value="PIX">PIX</option>
              <option value="TED">TED / Transferência</option>
              <option value="CASH">Dinheiro</option>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pl-desc">Descrição</Label>
          <Input
            id="pl-desc"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="pl-comp">Competência</Label>
            <Input
              id="pl-comp"
              type="month"
              required
              value={competenceMonth}
              onChange={(e) => setCompetenceMonth(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pl-date">Data</Label>
            <Input
              id="pl-date"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pl-status">Situação</Label>
            <Select
              id="pl-status"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'PAID' | 'PENDING')
              }
            >
              <option value="PAID">Transferido (Pago)</option>
              <option value="PENDING">Agendado (Pendente)</option>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pl-notes">Observações</Label>
          <Input
            id="pl-notes"
            placeholder="Opcional (ex.: Pró-labore 1ª quinzena)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-expense/30 bg-expense/10 px-3 py-2 text-xs text-expense">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={mutation.isPending || missingAccounts}
          >
            <ArrowRightLeft className="h-4 w-4" />
            {mutation.isPending ? 'Registrando...' : 'Transferir Pró-labore'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
