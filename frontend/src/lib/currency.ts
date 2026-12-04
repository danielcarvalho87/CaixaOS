const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Converte centavos inteiros (regra inegociável do CaixaOS) para BRL formatado.
 */
export function formatCentsToBRL(cents: number): string {
  return brlFormatter.format(cents / 100);
}

/**
 * Formata centavos inteiros para exibição em campo de texto (ex.: 150000 -> "1.500,00").
 */
export function formatCentsForInput(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const integerPart = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimalPart = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${integerPart},${decimalPart}`;
}

/**
 * Converte texto digitado pelo usuário diretamente para centavos inteiros
 * sem usar multiplicação em ponto flutuante.
 */
export function parseBRLDigitsToCents(raw: string, allowNegative = false): number {
  const trimmed = raw.trim();
  const isNegative = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (Number.isNaN(parsed)) return 0;
  return isNegative ? -parsed : parsed;
}
