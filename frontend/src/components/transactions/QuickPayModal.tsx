import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ApiError, transactionsApi } from '@/lib/api';
import { getTodayIsoDate } from '@/lib/dates';
import type { PaymentMethod, Transaction } from '@/types/api';

interface QuickPayModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export function QuickPayModal({ transaction, onClose }: QuickPayModalProps) {
  const queryClient = useQueryClient();
  const [paidDate, setPaidDate] = useState(getTodayIsoDate());
  const [amountCents, setAmountCents] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('PIX');
  const [nfIssued, setNfIssued] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transaction) return;
    setPaidDate(getTodayIsoDate());
    setAmountCents(transaction.amountCents);
    setPaymentMethod(transaction.paymentMethod ?? 'PIX');
    setNfIssued(transaction.nfIssued);
    setError(null);
  }, [transaction]);

  const payMutation = useMutation({
    mutationFn: () => {
      if (!transaction) throw new Error('Lançamento inválido');
      return transactionsApi.pay(transaction.workspaceId, transaction.id, {
        paidAt: `${paidDate}T12:00:00.000Z`,
        amountCents,
        paymentMethod: paymentMethod || undefined,
        nfIssued,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['overview-cashflow'] });
      onClose();
    },
    onError: (err) => {
      setError(
        err instanceof ApiError ? err.message : 'Erro ao registrar baixa',
      );
    },
  });

  return (
    <Dialog
      open={Boolean(transaction)}
      onClose={onClose}
      title="Baixa Rápida"
      description={
        transaction
          ? `Confirmar liquidação de "${transaction.description}".`
          : undefined
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          payMutation.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="qp-date">Data do pagamento</Label>
            <Input
              id="qp-date"
              type="date"
              required
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qp-amount">Valor efetivo</Label>
            <CurrencyInput
              id="qp-amount"
              valueCents={amountCents}
              onChangeCents={setAmountCents}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="qp-method">Forma de pagamento</Label>
          <Select
            id="qp-method"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as PaymentMethod | '')
            }
          >
            <option value="">Não informado</option>
            <option value="PIX">PIX</option>
            <option value="BOLETO">Boleto</option>
            <option value="CARD">Cartão</option>
            <option value="TED">TED / Transferência</option>
            <option value="CASH">Dinheiro</option>
          </Select>
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={nfIssued}
            onChange={(e) => setNfIssued(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Nota Fiscal emitida (NF)
        </label>

        {error && <p className="text-xs text-expense">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={payMutation.isPending}>
            <CheckCircle2 className="h-4 w-4" />
            {payMutation.isPending ? 'Confirmando...' : 'Confirmar baixa'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
