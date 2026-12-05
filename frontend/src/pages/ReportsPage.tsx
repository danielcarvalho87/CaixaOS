import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Landmark,
  PieChart as PieChartIcon,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { dashboardApi } from '@/lib/api';
import { exportReportSummaryToCsv } from '@/lib/csv';
import { formatCentsToBRL } from '@/lib/currency';
import {
  formatMonthLabel,
  getCurrentMonthYYYYMM,
  shiftMonthYYYYMM,
} from '@/lib/dates';

const SHORT_MONTHS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatShortMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return yyyyMm;
  return `${SHORT_MONTHS[m - 1]}/${String(y).slice(2)}`;
}

function formatCompactAxisBRL(cents: number): string {
  const reais = cents / 100;
  if (Math.abs(reais) >= 1000) {
    return `R$ ${(reais / 1000).toFixed(reais % 1000 === 0 ? 0 : 1)}k`;
  }
  return `R$ ${reais.toFixed(0)}`;
}

export function ReportsPage() {
  const { scope, activeWorkspace, isConsolidated } = useWorkspace();
  const [month, setMonth] = useState(getCurrentMonthYYYYMM());
  const [monthsRange, setMonthsRange] = useState<6 | 12>(6);
  const [chartBasis, setChartBasis] = useState<'REALIZED' | 'PLANNED'>(
    'PLANNED',
  );
  const [categoryTab, setCategoryTab] = useState<'EXPENSE' | 'INCOME'>(
    'EXPENSE',
  );

  const workspaceParam = isConsolidated
    ? 'CONSOLIDATED'
    : activeWorkspace?.id;

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', workspaceParam, month, monthsRange],
    enabled: Boolean(workspaceParam),
    queryFn: () =>
      dashboardApi.summary({
        workspaceId: workspaceParam,
        month,
        months: monthsRange,
      }),
  });

  const data = summaryQuery.data;

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.cashflowSeries.map((pt) => ({
      month: pt.month,
      label: formatShortMonth(pt.month),
      entradas:
        chartBasis === 'REALIZED' ? pt.incomePaidCents : pt.incomePlannedCents,
      saidas:
        chartBasis === 'REALIZED'
          ? pt.expensePaidCents
          : pt.expensePlannedCents,
      resultado:
        chartBasis === 'REALIZED' ? pt.netPaidCents : pt.netPlannedCents,
      resultadoRealizado: pt.netPaidCents,
      resultadoProjetado: pt.netPlannedCents,
    }));
  }, [data, chartBasis]);

  const activeCategoryList = useMemo(() => {
    if (!data) return [];
    return categoryTab === 'EXPENSE'
      ? data.expensesByCategory
      : data.incomesByCategory;
  }, [data, categoryTab]);

  const activeCategoryTotalCents = useMemo(
    () => activeCategoryList.reduce((sum, item) => sum + item.plannedCents, 0),
    [activeCategoryList],
  );

  const bankAccounts = useMemo(
    () =>
      (data?.accountBalances ?? []).filter((a) => a.type !== 'CREDIT_CARD'),
    [data],
  );

  const creditCards = useMemo(
    () =>
      (data?.accountBalances ?? []).filter((a) => a.type === 'CREDIT_CARD'),
    [data],
  );

  const realizedMarginPct = useMemo(() => {
    if (!data || data.kpis.incomePaidCents <= 0) return 0;
    return (
      Math.round((data.kpis.netPaidCents * 1000) / data.kpis.incomePaidCents) /
      10
    );
  }, [data]);

  const scopeLabel =
    scope === 'BUSINESS'
      ? activeWorkspace?.name ?? 'Empresa (PJ)'
      : scope === 'PERSONAL'
        ? activeWorkspace?.name ?? 'Pessoal (PF)'
        : 'Consolidado (PJ + PF)';

  const projection90 = data?.projection30_60_90.find((p) => p.days === 90);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Relatórios & Análises
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Fluxo realizado vs. projetado, distribuição por categoria, previsibilidade 30/60/90 dias e DRE de{' '}
            <strong>{scopeLabel}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1">
            {([6, 12] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMonthsRange(n)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  monthsRange === n
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {n} meses
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            disabled={!data}
            onClick={() => {
              if (data) exportReportSummaryToCsv(data, scopeLabel);
            }}
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {/* Navegador de Mês */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMonth((m) => shiftMonthYYYYMM(m, -1))}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-40 text-center font-display text-base font-semibold">
            {formatMonthLabel(month)}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMonth((m) => shiftMonthYYYYMM(m, 1))}
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {month !== getCurrentMonthYYYYMM() && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMonth(getCurrentMonthYYYYMM())}
            >
              Mês atual
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isConsolidated &&
            data &&
            data.kpis.neutralizedProLaboreCents > 0 && (
              <Badge variant="warning" className="tabular-nums">
                Pró-labore neutralizado:{' '}
                {formatCentsToBRL(data.kpis.neutralizedProLaboreCents)}
              </Badge>
            )}
          {data && data.kpis.overdueCount > 0 && (
            <Badge variant="expense" className="tabular-nums">
              <AlertTriangle className="h-3 w-3" />
              {data.kpis.overdueCount} atrasado(s):{' '}
              {formatCentsToBRL(data.kpis.overdueCents)}
            </Badge>
          )}
        </div>
      </div>

      {summaryQuery.isLoading ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            Calculando relatórios financeiros...
          </CardContent>
        </Card>
      ) : !data ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-expense">
            Não foi possível carregar os relatórios deste escopo.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* KPIs Executivos */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Saldo Atual em Contas
                </CardTitle>
                <Wallet className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p
                  className={`tabular-nums text-2xl font-bold ${
                    data.kpis.currentBalanceCents < 0
                      ? 'text-expense'
                      : 'text-foreground'
                  }`}
                >
                  {formatCentsToBRL(data.kpis.currentBalanceCents)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {bankAccounts.length} conta(s) ativa(s)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Resultado Realizado ({formatShortMonth(month)})
                </CardTitle>
                {data.kpis.netPaidCents >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-income" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-expense" />
                )}
              </CardHeader>
              <CardContent>
                <p
                  className={`tabular-nums text-2xl font-bold ${
                    data.kpis.netPaidCents < 0 ? 'text-expense' : 'text-income'
                  }`}
                >
                  {formatCentsToBRL(data.kpis.netPaidCents)}
                </p>
                <p className="tabular-nums mt-1 text-xs text-muted-foreground">
                  Margem líquida: {realizedMarginPct.toFixed(1)}%
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Resultado Projetado ({formatShortMonth(month)})
                </CardTitle>
                <BarChart3 className="h-4 w-4 text-forecast" />
              </CardHeader>
              <CardContent>
                <p
                  className={`tabular-nums text-2xl font-bold ${
                    data.kpis.netPlannedCents < 0
                      ? 'text-expense'
                      : 'text-forecast'
                  }`}
                >
                  {formatCentsToBRL(data.kpis.netPlannedCents)}
                </p>
                <p className="tabular-nums mt-1 text-xs text-muted-foreground">
                  +{formatCentsToBRL(data.kpis.incomePlannedCents)} / -
                  {formatCentsToBRL(data.kpis.expensePlannedCents)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Saldo Projetado (90 dias)
                </CardTitle>
                <CalendarClock className="h-4 w-4 text-warning" />
              </CardHeader>
              <CardContent>
                <p
                  className={`tabular-nums text-2xl font-bold ${
                    (projection90?.projectedEndBalanceCents ?? 0) < 0
                      ? 'text-expense'
                      : 'text-income'
                  }`}
                >
                  {formatCentsToBRL(
                    projection90?.projectedEndBalanceCents ??
                      data.kpis.currentBalanceCents,
                  )}
                </p>
                <p className="tabular-nums mt-1 text-xs text-muted-foreground">
                  Variação 90d:{' '}
                  {formatCentsToBRL(projection90?.projectedNetCents ?? 0)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Gráficos Principais */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Fluxo Mensal: Realizado vs. Projetado */}
            <Card className="lg:col-span-7">
              <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">
                    Fluxo Mensal ({monthsRange} meses)
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Entradas, saídas e linha de resultado líquido por competência.
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-border bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setChartBasis('PLANNED')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      chartBasis === 'PLANNED'
                        ? 'bg-forecast/15 text-forecast'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Previsto / Total
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartBasis('REALIZED')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      chartBasis === 'REALIZED'
                        ? 'bg-income/15 text-income'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Somente Pago
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartData}
                      margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                        axisLine={{ stroke: 'var(--border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxisBRL}
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={68}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--card)',
                          borderColor: 'var(--border)',
                          borderRadius: '0.75rem',
                          color: 'var(--foreground)',
                          fontSize: '12px',
                        }}
                        formatter={(value: number | string, name: string) => [
                          formatCentsToBRL(Number(value)),
                          name,
                        ]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="entradas"
                        name="Entradas"
                        fill="#10B981"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                      <Bar
                        dataKey="saidas"
                        name="Saídas"
                        fill="#F43F5E"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                      <Line
                        type="monotone"
                        dataKey="resultado"
                        name="Resultado Líquido"
                        stroke="#38BDF8"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#38BDF8' }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Distribuição por Categoria */}
            <Card className="lg:col-span-5">
              <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base">
                    Por Categoria ({formatShortMonth(month)})
                  </CardTitle>
                </div>

                <div className="inline-flex rounded-lg border border-border bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setCategoryTab('EXPENSE')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      categoryTab === 'EXPENSE'
                        ? 'bg-expense/15 text-expense'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Despesas
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryTab('INCOME')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      categoryTab === 'INCOME'
                        ? 'bg-income/15 text-income'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Receitas
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                {activeCategoryList.length === 0 ? (
                  <div className="flex h-[300px] items-center justify-center text-center text-xs text-muted-foreground">
                    Nenhum lançamento de{' '}
                    {categoryTab === 'EXPENSE' ? 'despesa' : 'receita'} em{' '}
                    {formatMonthLabel(month)}.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="h-[190px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={activeCategoryList}
                            dataKey="plannedCents"
                            nameKey="name"
                            innerRadius={52}
                            outerRadius={80}
                            paddingAngle={2}
                          >
                            {activeCategoryList.map((entry, idx) => (
                              <Cell
                                key={`${entry.categoryId ?? 'none'}-${idx}`}
                                fill={entry.color}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'var(--card)',
                              borderColor: 'var(--border)',
                              borderRadius: '0.75rem',
                              color: 'var(--foreground)',
                              fontSize: '12px',
                            }}
                            formatter={(value: number | string) =>
                              formatCentsToBRL(Number(value))
                            }
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="max-h-[140px] space-y-2.5 overflow-y-auto pr-1">
                      {activeCategoryList.map((cat, idx) => (
                        <div
                          key={`${cat.categoryId ?? 'none'}-${idx}`}
                          className="space-y-1"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 truncate font-medium">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className="truncate">{cat.name}</span>
                            </span>
                            <span className="tabular-nums shrink-0 font-semibold">
                              {formatCentsToBRL(cat.plannedCents)}{' '}
                              <span className="font-normal text-muted-foreground">
                                ({cat.percentage.toFixed(1)}%)
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, cat.percentage)}%`,
                                backgroundColor: cat.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-2 text-xs">
                      <span className="text-muted-foreground">
                        Total no mês
                      </span>
                      <span className="tabular-nums font-bold">
                        {formatCentsToBRL(activeCategoryTotalCents)}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Previsibilidade 30 / 60 / 90 dias */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
              Previsibilidade de Caixa (30 / 60 / 90 dias)
            </h2>
            <div className="grid gap-4 md:grid-cols-3">
              {data.projection30_60_90.map((horizon) => {
                const isNegative = horizon.projectedEndBalanceCents < 0;
                return (
                  <Card
                    key={horizon.days}
                    className={isNegative ? 'border-expense/50' : undefined}
                  >
                    <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                      <CardTitle className="text-sm font-semibold">
                        Próximos {horizon.days} dias
                      </CardTitle>
                      <Badge variant={isNegative ? 'expense' : 'forecast'}>
                        {isNegative ? 'Atenção caixa' : 'Projetado'}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          A receber / Entradas
                        </span>
                        <span className="tabular-nums font-medium text-income">
                          + {formatCentsToBRL(horizon.expectedIncomeCents)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">
                          A pagar / Saídas
                        </span>
                        <span className="tabular-nums font-medium text-expense">
                          - {formatCentsToBRL(horizon.expectedExpenseCents)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-2 text-sm">
                        <span className="font-medium">Saldo final</span>
                        <span
                          className={`tabular-nums font-bold ${
                            isNegative ? 'text-expense' : 'text-income'
                          }`}
                        >
                          {formatCentsToBRL(horizon.projectedEndBalanceCents)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Posição de Contas & Cartões */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center gap-2 space-y-0 pb-4">
                <Landmark className="h-4 w-4 text-income" />
                <CardTitle className="text-base">
                  Posição Real por Conta
                </CardTitle>
              </CardHeader>
              <CardContent>
                {bankAccounts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Nenhuma conta bancária ativa neste escopo.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium">
                              {acc.name}
                            </span>
                            {isConsolidated && (
                              <Badge
                                variant={
                                  acc.workspaceType === 'BUSINESS'
                                    ? 'income'
                                    : 'forecast'
                                }
                              >
                                {acc.workspaceType === 'BUSINESS' ? 'PJ' : 'PF'}
                              </Badge>
                            )}
                          </div>
                          <p className="tabular-nums text-[11px] text-muted-foreground">
                            Inicial: {formatCentsToBRL(acc.initialBalanceCents)} ·
                            Entradas: +{formatCentsToBRL(acc.paidIncomeCents)} ·
                            Saídas: -{formatCentsToBRL(acc.paidExpenseCents)}
                          </p>
                        </div>
                        <span
                          className={`tabular-nums shrink-0 text-sm font-bold ${
                            acc.currentBalanceCents < 0
                              ? 'text-expense'
                              : 'text-income'
                          }`}
                        >
                          {formatCentsToBRL(acc.currentBalanceCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center gap-2 space-y-0 pb-4">
                <CreditCard className="h-4 w-4 text-forecast" />
                <CardTitle className="text-base">
                  Fatura de Cartões ({formatShortMonth(month)})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {creditCards.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Nenhum cartão de crédito ativo neste escopo.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {creditCards.map((card) => {
                      const limit = card.creditLimitCents ?? 0;
                      const usagePct =
                        limit > 0
                          ? Math.min(
                              100,
                              Math.round((card.openInvoiceCents * 100) / limit),
                            )
                          : 0;
                      return (
                        <div key={card.id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2 font-medium">
                              {card.name}
                              {isConsolidated && (
                                <Badge
                                  variant={
                                    card.workspaceType === 'BUSINESS'
                                      ? 'income'
                                      : 'forecast'
                                  }
                                >
                                  {card.workspaceType === 'BUSINESS'
                                    ? 'PJ'
                                    : 'PF'}
                                </Badge>
                              )}
                            </span>
                            <span className="tabular-nums font-semibold text-expense">
                              {formatCentsToBRL(card.openInvoiceCents)}
                              {limit > 0 && (
                                <span className="text-xs font-normal text-muted-foreground">
                                  {' '}
                                  / {formatCentsToBRL(limit)}
                                </span>
                              )}
                            </span>
                          </div>
                          {limit > 0 && (
                            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className={`h-full rounded-full ${
                                  usagePct >= 85
                                    ? 'bg-expense'
                                    : usagePct >= 60
                                      ? 'bg-warning'
                                      : 'bg-forecast'
                                }`}
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* DRE Mensal por Competência */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">
                DRE Gerencial por Competência ({monthsRange} meses)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-border bg-muted/40 text-xs font-medium text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-3">Competência</th>
                      <th className="px-4 py-3 text-right">Entradas (Real.)</th>
                      <th className="px-4 py-3 text-right">Saídas (Real.)</th>
                      <th className="px-4 py-3 text-right">Resultado Real.</th>
                      <th className="px-4 py-3 text-right">Resultado Proj.</th>
                      <th className="px-4 py-3 text-right">Margem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.cashflowSeries.map((row) => {
                      const isCurrent = row.month === month;
                      const margin =
                        row.incomePaidCents > 0
                          ? (
                              (row.netPaidCents / row.incomePaidCents) *
                              100
                            ).toFixed(1)
                          : '0.0';
                      return (
                        <tr
                          key={row.month}
                          className={
                            isCurrent
                              ? 'bg-primary/10 font-medium'
                              : 'hover:bg-muted/25'
                          }
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="tabular-nums">
                              {formatMonthLabel(row.month)}
                            </span>
                            {isCurrent && (
                              <Badge variant="income" className="ml-2">
                                Selecionado
                              </Badge>
                            )}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-income">
                            {formatCentsToBRL(row.incomePaidCents)}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-expense">
                            {formatCentsToBRL(row.expensePaidCents)}
                          </td>
                          <td
                            className={`tabular-nums whitespace-nowrap px-4 py-3 text-right font-semibold ${
                              row.netPaidCents < 0
                                ? 'text-expense'
                                : 'text-income'
                            }`}
                          >
                            {formatCentsToBRL(row.netPaidCents)}
                          </td>
                          <td
                            className={`tabular-nums whitespace-nowrap px-4 py-3 text-right ${
                              row.netPlannedCents < 0
                                ? 'text-expense'
                                : 'text-forecast'
                            }`}
                          >
                            {formatCentsToBRL(row.netPlannedCents)}
                          </td>
                          <td className="tabular-nums whitespace-nowrap px-4 py-3 text-right text-muted-foreground">
                            {margin}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
