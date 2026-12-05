export function parseIsoDateToUtcMidnight(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    throw new Error(`Data inválida (esperado YYYY-MM-DD): ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Data de calendário inválida: ${isoDate}`);
  }
  return date;
}

export function getTodayUtcDate(reference: Date = new Date()): Date {
  return new Date(
    Date.UTC(
      reference.getFullYear(),
      reference.getMonth(),
      reference.getDate(),
    ),
  );
}

export function addMonthsUtc(baseDate: Date, monthsToAdd: number): Date {
  const startYear = baseDate.getUTCFullYear();
  const startMonth = baseDate.getUTCMonth();
  const startDay = baseDate.getUTCDate();

  const totalMonths = startYear * 12 + startMonth + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0),
  ).getUTCDate();

  const clampedDay = Math.min(startDay, lastDayOfTargetMonth);
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
}

export function addMonthsToCompetence(
  competenceMonth: string,
  monthsToAdd: number,
): string {
  const match = /^(\d{4})-(\d{2})$/.exec(competenceMonth.trim());
  if (!match) {
    throw new Error(`Competência inválida (esperado YYYY-MM): ${competenceMonth}`);
  }
  const startYear = Number(match[1]);
  const startMonth = Number(match[2]) - 1;
  const totalMonths = startYear * 12 + startMonth + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
}

/**
 * Divide um valor inteiro em centavos em N parcelas sem aritmética de ponto flutuante.
 * Eventual resto de centavos é alocado na 1ª parcela para preservar soma exata.
 */
export function splitCentsIntoInstallments(
  totalCents: number,
  installments: number,
): number[] {
  const base = Math.floor(totalCents / installments);
  const remainder = totalCents % installments;
  return Array.from({ length: installments }, (_, idx) =>
    idx === 0 ? base + remainder : base,
  );
}
