import { Input } from './input';
import { formatCentsForInput, parseBRLDigitsToCents } from '@/lib/currency';
import { cn } from '@/lib/utils';

interface CurrencyInputProps {
  id?: string;
  valueCents: number;
  onChangeCents: (cents: number) => void;
  allowNegative?: boolean;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function CurrencyInput({
  id,
  valueCents,
  onChangeCents,
  allowNegative = false,
  placeholder = '0,00',
  className,
  disabled,
}: CurrencyInputProps) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs font-medium text-muted-foreground">
        R$
      </span>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        placeholder={placeholder}
        className={cn('tabular-nums pl-9 text-right font-medium', className)}
        value={formatCentsForInput(valueCents)}
        onChange={(event) => {
          onChangeCents(parseBRLDigitsToCents(event.target.value, allowNegative));
        }}
      />
    </div>
  );
}
