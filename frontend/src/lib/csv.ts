import type { DashboardSummaryResponse } from '@/types/api';
import { formatCentsForInput } from './currency';

function escapeCsvCell(value: string): string {
  if (/[;"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportReportSummaryToCsv(
  summary: DashboardSummaryResponse,
  scopeLabel: string,
) {
  const lines: string[] = [];

  lines.push(`CaixaOS - Relatorio Financeiro (${scopeLabel});Competencia: ${summary.month}`);
  lines.push('');
  lines.push('DRE MENSAL POR COMPETENCIA');
  lines.push(
    [
      'Competencia',
      'Entradas Realizadas (R$)',
      'Entradas Previstas (R$)',
      'Saidas Realizadas (R$)',
      'Saidas Previstas (R$)',
      'Resultado Realizado (R$)',
      'Resultado Projetado (R$)',
      'Margem Realizada (%)',
    ].join(';'),
  );

  for (const row of summary.cashflowSeries) {
    const margin =
      row.incomePaidCents > 0
        ? ((row.netPaidCents / row.incomePaidCents) * 100).toFixed(1).replace('.', ',')
        : '0,0';
    lines.push(
      [
        row.month,
        formatCentsForInput(row.incomePaidCents),
        formatCentsForInput(row.incomePlannedCents),
        formatCentsForInput(row.expensePaidCents),
        formatCentsForInput(row.expensePlannedCents),
        formatCentsForInput(row.netPaidCents),
        formatCentsForInput(row.netPlannedCents),
        `${margin}%`,
      ]
        .map(escapeCsvCell)
        .join(';'),
    );
  }

  lines.push('');
  lines.push(`DESPESAS POR CATEGORIA (${summary.month})`);
  lines.push('Categoria;Realizado (R$);Previsto (R$);Participacao (%)');
  for (const cat of summary.expensesByCategory) {
    lines.push(
      [
        cat.name,
        formatCentsForInput(cat.paidCents),
        formatCentsForInput(cat.plannedCents),
        `${cat.percentage.toFixed(1).replace('.', ',')}%`,
      ]
        .map(escapeCsvCell)
        .join(';'),
    );
  }

  lines.push('');
  lines.push(`RECEITAS POR CATEGORIA (${summary.month})`);
  lines.push('Categoria;Realizado (R$);Previsto (R$);Participacao (%)');
  for (const cat of summary.incomesByCategory) {
    lines.push(
      [
        cat.name,
        formatCentsForInput(cat.paidCents),
        formatCentsForInput(cat.plannedCents),
        `${cat.percentage.toFixed(1).replace('.', ',')}%`,
      ]
        .map(escapeCsvCell)
        .join(';'),
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `caixaos-relatorio-${summary.scope.toLowerCase()}-${summary.month}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
