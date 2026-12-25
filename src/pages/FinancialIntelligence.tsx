import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Database,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/layout/AppShell';
import { useDatasetStore } from '../store/store';
import { ColumnProfile } from '../types/analytics';
import { formatNumber } from '../utils/formatters';
import {
  calculateFinancialMetrics,
  FinancialMapping,
  FinancialMetrics,
  suggestFinancialMapping,
} from '../finance/financialMetrics';
import {
  FinancialIntelligenceResult,
  generateFinancialIntelligence,
} from '../finance/sarvamClient';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD'];

function formatCurrency(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      notation: Math.abs(value) >= 1_000_000 ? 'compact' : 'standard',
    }).format(value);
  } catch {
    return `${currency} ${formatNumber(value, 'compact')}`;
  }
}

function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber) return month;
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(
    new Date(Date.UTC(year, monthNumber - 1, 1))
  );
}

function localizeCategoryLabels(text: string, labels: Record<string, string>): string {
  return text.replace(/\bcategory_(\d+|other)\b/g, (id) => labels[id] ?? 'an anonymized category');
}

function SelectField({
  label,
  value,
  options,
  onChange,
  emptyLabel,
  disabled = false,
}: {
  label: string;
  value: string;
  options: ColumnProfile[];
  onChange: (value: string) => void;
  emptyLabel: string;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-white/85">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="w-full rounded-lg border border-blue-400/20 bg-[#0D1730] px-3 py-2 text-sm text-white focus:border-blue-400/60 focus:outline-none disabled:opacity-50"
      >
        <option value="">{emptyLabel}</option>
        {options.map((column) => (
          <option key={column.name} value={column.name}>
            {column.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Wallet;
  tone: string;
}) {
  return (
    <div className="dv-glass rounded-2xl p-5 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-white/70">{label}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-4 truncate font-mono-num text-2xl font-bold tracking-tight text-white">
        {value}
      </div>
      <p className="mt-1 truncate text-[11px] text-white/60">{detail}</p>
    </div>
  );
}

function InsightList({
  title,
  items,
  icon: Icon,
  emptyText,
}: {
  title: string;
  items: Array<{ title: string; body: string }>;
  icon: typeof Lightbulb;
  emptyText: string;
}) {
  return (
    <section className="dv-glass rounded-2xl p-5">
      <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
        <Icon className="h-4 w-4 text-amber-300" />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-white/60">{emptyText}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item, index) => (
            <li key={`${item.title}-${index}`} className="rounded-xl bg-[#080F20]/75 p-3.5">
              <div className="text-sm font-medium text-white">{item.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-white/70">{item.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function getAiError(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'The Sarvam request failed unexpectedly. Please try again.';
}

export function FinancialIntelligence() {
  const navigate = useNavigate();
  const datasets = useDatasetStore((state) => state.datasets);
  const [selectedDatasetId, setSelectedDatasetId] = useState('');
  const [mappings, setMappings] = useState<Record<string, FinancialMapping>>({});
  const [currency, setCurrency] = useState('INR');
  const [apiKey, setApiKey] = useState('');
  const [consentSignature, setConsentSignature] = useState('');
  const [result, setResult] = useState<{
    signature: string;
    data: FinancialIntelligenceResult;
  } | null>(null);
  const [error, setError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const requestController = useRef<AbortController | null>(null);

  const dataset =
    datasets.find((record) => record.id === selectedDatasetId) ?? datasets[0];
  const mapping = useMemo(() => {
    if (!dataset) return null;
    return mappings[dataset.id] ?? suggestFinancialMapping(dataset);
  }, [dataset, mappings]);

  const columns = dataset?.columns ?? [];
  const amountOptions = columns.filter(
    (column) => column.role === 'measure' && !column.isPercentage
  );
  const categoryOptions = columns.filter(
    (column) => column.role === 'dimension' || column.role === 'flag'
  );

  const signature = JSON.stringify({
    datasetId: dataset?.id ?? '',
    mapping,
    currency,
  });

  const metricResult = useMemo(() => {
    if (!dataset || !mapping?.dateColumn || !mapping.amountColumn) {
      return { metrics: null, error: '' };
    }
    try {
      return {
        metrics: calculateFinancialMetrics(dataset.sampleRows, mapping, currency),
        error: '',
      };
    } catch (metricError) {
      return {
        metrics: null,
        error: getAiError(metricError),
      };
    }
  }, [dataset, mapping, currency]);
  const metrics = metricResult.metrics;
  const currentResult = result?.signature === signature ? result.data : null;
  const aiMonths = metrics?.monthly.slice(-12) ?? [];
  const consented = consentSignature === signature;

  useEffect(() => () => requestController.current?.abort(), []);

  const updateMapping = <K extends keyof FinancialMapping>(
    field: K,
    value: FinancialMapping[K]
  ) => {
    if (!dataset || !mapping) return;
    setMappings((current) => ({
      ...current,
      [dataset.id]: { ...mapping, [field]: value },
    }));
    setError('');
  };

  const handleGenerate = async () => {
    if (!apiKey.trim()) {
      setError('Enter your Sarvam API key to continue.');
      return;
    }
    if (!metrics) {
      setError(metricResult.error || 'Map a date column and an amount column first.');
      return;
    }
    if (!consented) {
      setError('Confirm consent before sending aggregate metrics to Sarvam.');
      return;
    }

    const controller = new AbortController();
    requestController.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 60_000);
    setIsGenerating(true);
    setError('');
    try {
      const data = await generateFinancialIntelligence(apiKey, metrics, controller.signal);
      setResult({ signature, data });
    } catch (requestError) {
      setError(getAiError(requestError));
    } finally {
      window.clearTimeout(timeout);
      if (requestController.current === controller) requestController.current = null;
      setIsGenerating(false);
    }
  };

  const anomalies = useMemo(() => {
    if (!metrics) return [];
    return metrics.anomalies.map((anomaly) => ({
      ...anomaly,
      explanation: currentResult?.unusualExpenseExplanations.find(
        (item) => item.patternId === anomaly.id
      ),
    }));
  }, [metrics, currentResult]);

  const monthlySummaries = useMemo(() => {
    if (!currentResult) return [];
    const summaries = new Map(
      currentResult.monthlySummaries.map((item) => [item.month, item.summary])
    );
    return aiMonths
      .filter((point) => summaries.has(point.month))
      .map((point) => ({
        ...point,
        summary: summaries.get(point.month) ?? '',
      }))
      .reverse();
  }, [aiMonths, currentResult]);

  return (
    <AppShell
      title="Financial Intelligence"
      breadcrumb="Insights"
      primaryActionLabel="Upload Data"
      onPrimaryAction={() => navigate('/upload')}
    >
      <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
        <section className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#10234a] via-[#0b1630] to-[#091124] p-6 shadow-xl sm:p-8">
          <div aria-hidden="true" className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-3xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[11px] font-medium text-cyan-100">
                <Sparkles className="h-3.5 w-3.5" />
                Local analysis · Sarvam 105B
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Make your financial data easier to act on.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70">
                Dyzora calculates spending trends in your browser. With your consent, Sarvam
                turns anonymized monthly and category totals into careful explanations and
                practical savings ideas.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Transactions stay in this browser
            </div>
          </div>
        </section>

        {datasets.length === 0 ? (
          <section className="dv-glass rounded-2xl p-8 text-center">
            <Database className="mx-auto h-8 w-8 text-blue-300" />
            <h3 className="mt-3 font-display text-lg font-semibold text-white">
              Add a dataset to get started
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-white/65">
              Upload a CSV, Excel, or JSON file. Files are parsed and financial metrics are
              calculated locally; you choose if any aggregate metrics are sent to Sarvam.
            </p>
          </section>
        ) : (
          <>
            <section className="dv-glass rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Set up your financial view
                  </h3>
                  <p className="mt-1 text-xs text-white/60">
                    Choose how Dyzora should interpret the columns. This mapping stays local.
                  </p>
                </div>
                <label className="w-full max-w-sm space-y-1.5">
                  <span className="block text-xs font-medium text-white/80">Dataset</span>
                  <select
                    value={dataset?.id ?? ''}
                    onChange={(event) => setSelectedDatasetId(event.target.value)}
                    className="w-full rounded-lg border border-blue-400/20 bg-[#0D1730] px-3 py-2 text-sm text-white focus:border-blue-400/60 focus:outline-none"
                  >
                    {datasets.map((record) => (
                      <option key={record.id} value={record.id}>
                        {record.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {dataset && mapping && (
                <>
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <SelectField
                      label="Transaction date"
                      value={mapping.dateColumn}
                      options={columns}
                      onChange={(value) => updateMapping('dateColumn', value)}
                      emptyLabel="Select date column"
                    />
                    <SelectField
                      label={mapping.amountMode === 'signed' ? 'Signed amount' : 'Expense amount'}
                      value={mapping.amountColumn}
                      options={amountOptions}
                      onChange={(value) => updateMapping('amountColumn', value)}
                      emptyLabel="Select amount column"
                    />
                    <SelectField
                      label="Income column (optional)"
                      value={mapping.incomeColumn}
                      options={amountOptions.filter(
                        (column) => column.name !== mapping.amountColumn
                      )}
                      onChange={(value) => updateMapping('incomeColumn', value)}
                      emptyLabel="No separate income"
                      disabled={mapping.amountMode === 'signed'}
                    />
                    <SelectField
                      label="Category (optional)"
                      value={mapping.categoryColumn}
                      options={categoryOptions}
                      onChange={(value) => updateMapping('categoryColumn', value)}
                      emptyLabel="No category column"
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                    <label className="block space-y-1.5">
                      <span className="block text-xs font-medium text-white/85">
                        Amount interpretation
                      </span>
                      <select
                        value={mapping.amountMode}
                        onChange={(event) =>
                          event.target.value === 'expenses' || event.target.value === 'signed'
                            ? updateMapping('amountMode', event.target.value)
                            : undefined
                        }
                        className="w-full rounded-lg border border-blue-400/20 bg-[#0D1730] px-3 py-2 text-sm text-white focus:border-blue-400/60 focus:outline-none"
                      >
                        <option value="expenses">Expense amounts are positive</option>
                        <option value="signed">Negative = expense, positive = income</option>
                      </select>
                    </label>
                    <label className="block space-y-1.5">
                      <span className="block text-xs font-medium text-white/85">Currency</span>
                      <select
                        value={currency}
                        onChange={(event) => setCurrency(event.target.value)}
                        className="w-full rounded-lg border border-blue-400/20 bg-[#0D1730] px-3 py-2 text-sm text-white focus:border-blue-400/60 focus:outline-none"
                      >
                        {CURRENCIES.map((code) => (
                          <option key={code} value={code}>{code}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <p className="mt-3 text-[11px] leading-relaxed text-white/55">
                    Calculations use the {dataset.sampleRows.length.toLocaleString()} rows
                    retained in this browser{dataset.totalRows > dataset.sampleRows.length
                      ? `, from ${dataset.totalRows.toLocaleString()} uploaded rows`
                      : ''}. Currency is a display assumption; Dyzora does not convert values.
                  </p>
                </>
              )}
            </section>

            {metricResult.error && (
              <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
                {metricResult.error}
              </div>
            )}

            {!metricResult.error && !metrics && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-950/25 px-4 py-3 text-sm text-amber-100/85">
                Select a date and amount column to calculate the dashboard metrics.
              </div>
            )}

            {metrics && (
              <>
                <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricCard
                    label="Total spending"
                    value={formatCurrency(metrics.totalExpenses, currency)}
                    detail={`${metrics.validTransactionCount.toLocaleString()} dated transactions analyzed`}
                    icon={Wallet}
                    tone="bg-blue-500/15 text-blue-200"
                  />
                  <MetricCard
                    label="Total income"
                    value={metrics.hasIncome ? formatCurrency(metrics.totalIncome, currency) : '—'}
                    detail={metrics.hasIncome ? 'From the mapped income values' : 'Map income to calculate cash flow'}
                    icon={ArrowUpRight}
                    tone="bg-emerald-500/15 text-emerald-200"
                  />
                  <MetricCard
                    label="Net cash flow"
                    value={metrics.hasIncome ? formatCurrency(metrics.netCashFlow, currency) : '—'}
                    detail={metrics.hasIncome ? 'Income minus spending' : 'Requires an income column'}
                    icon={metrics.netCashFlow >= 0 ? TrendingUp : ArrowDownRight}
                    tone={metrics.netCashFlow >= 0 ? 'bg-cyan-500/15 text-cyan-200' : 'bg-rose-500/15 text-rose-200'}
                  />
                  <MetricCard
                    label="Average monthly spend"
                    value={formatCurrency(metrics.averageMonthlyExpenses, currency)}
                    detail={`${metrics.monthly.length} calendar months with dated activity`}
                    icon={CalendarDays}
                    tone="bg-violet-500/15 text-violet-200"
                  />
                </section>

                <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
                  <div className="dv-glass rounded-2xl p-5 xl:col-span-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-white">
                          Monthly cash flow
                        </h3>
                        <p className="mt-1 text-xs text-white/60">
                          Locally aggregated totals · {formatMonth(metrics.firstMonth)} – {formatMonth(metrics.lastMonth)}
                        </p>
                      </div>
                      <span className="rounded-full border border-blue-400/20 bg-blue-500/10 px-2.5 py-1 text-[10px] text-blue-100">
                        {metrics.monthly.length} months
                      </span>
                    </div>
                    <div className="mt-5 h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.monthly} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                          <CartesianGrid stroke="rgba(147,197,253,0.12)" vertical={false} />
                          <XAxis
                            dataKey="month"
                            tickFormatter={formatMonth}
                            tick={{ fill: 'rgba(255,255,255,0.58)', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={(value: number) => formatCurrency(value, currency)}
                            tick={{ fill: 'rgba(255,255,255,0.58)', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                            width={76}
                          />
                          <Tooltip
                            labelFormatter={(label) => formatMonth(String(label))}
                            formatter={(value, name) => [
                              formatCurrency(Number(value), currency),
                              name === 'expenses' ? 'Spending' : 'Income',
                            ]}
                            contentStyle={{
                              background: '#081024',
                              border: '1px solid rgba(96,165,250,0.28)',
                              borderRadius: 12,
                              color: '#fff',
                              fontSize: 12,
                            }}
                          />
                          <Legend formatter={(value) => value === 'expenses' ? 'Spending' : 'Income'} />
                          <Bar dataKey="expenses" name="expenses" fill="#60A5FA" radius={[5, 5, 0, 0]} />
                          {metrics.hasIncome && (
                            <Bar dataKey="income" name="income" fill="#34D399" radius={[5, 5, 0, 0]} />
                          )}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="dv-glass rounded-2xl p-5 xl:col-span-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">
                        Spending by category
                      </h3>
                      <p className="mt-1 text-xs text-white/60">
                        Category labels are used locally and never sent to Sarvam.
                      </p>
                    </div>
                    {metrics.categories.length === 0 ? (
                      <div className="mt-8 text-center text-sm text-white/55">
                        No category totals are available.
                      </div>
                    ) : (
                      <div className="mt-5 h-[280px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={metrics.categories.slice(0, 8)}
                            layout="vertical"
                            margin={{ top: 4, right: 10, left: 4, bottom: 0 }}
                          >
                            <CartesianGrid stroke="rgba(147,197,253,0.1)" horizontal={false} />
                            <XAxis
                              type="number"
                              tickFormatter={(value: number) => formatCurrency(value, currency)}
                              tick={{ fill: 'rgba(255,255,255,0.55)', fontSize: 9 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              type="category"
                              dataKey="label"
                              width={95}
                              tick={{ fill: 'rgba(255,255,255,0.7)', fontSize: 10 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              formatter={(value) => [formatCurrency(Number(value), currency), 'Spending']}
                              contentStyle={{
                                background: '#081024',
                                border: '1px solid rgba(96,165,250,0.28)',
                                borderRadius: 12,
                                color: '#fff',
                                fontSize: 12,
                              }}
                            />
                            <Bar dataKey="expenses" fill="#38BDF8" radius={[0, 5, 5, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </section>

                <section className="dv-glass rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                        <Sparkles className="h-4 w-4 text-cyan-300" />
                        Sarvam Financial Intelligence
                      </h3>
                      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-white/60">
                        Your key is used for this request only and is not saved by Dyzora. The
                        browser sends aggregate totals directly to Sarvam; this frontend-only
                        setup cannot keep a user-entered key secret from someone with access to
                        this browser.
                      </p>
                    </div>
                    {currentResult && (
                      <button
                        type="button"
                        onClick={() => setResult(null)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/20 px-3 py-1.5 text-xs text-white/75 transition-colors hover:border-blue-400/40 hover:text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Clear report
                      </button>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
                    <div className="space-y-3">
                      <label className="block space-y-1.5">
                        <span className="block text-xs font-medium text-white/85">
                          Sarvam API key
                        </span>
                        <input
                          type="password"
                          value={apiKey}
                          onChange={(event) => setApiKey(event.target.value)}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder="Enter your Sarvam API key"
                          aria-label="Sarvam API key"
                          className="w-full rounded-lg border border-blue-400/20 bg-[#0D1730] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-blue-400/60 focus:outline-none"
                        />
                      </label>
                      <a
                        href="https://indus.sarvam.ai/key-management?ref=docs"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex text-xs text-blue-200 underline decoration-blue-300/35 underline-offset-4 hover:text-white"
                      >
                        Get a key from Sarvam
                      </a>
                      <div className="flex items-start gap-2 rounded-xl border border-blue-400/15 bg-[#080F20]/65 p-3 text-[11px] leading-relaxed text-white/65">
                        <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-200" />
                        Key is held in memory, never stored in browser storage, and sent only in
                        the request header to Sarvam&apos;s official API.
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="rounded-xl border border-amber-300/20 bg-amber-500/[0.06] p-3.5">
                        <div className="flex items-start gap-2">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
                          <div>
                            <div className="text-xs font-semibold text-amber-100">
                              Review the data before consenting
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-white/65">
                              Only overall totals, up to 6 of the most recent monthly totals, transaction counts,
                              currency, category totals labeled with anonymous IDs, and locally
                              detected aggregate spikes are sent. No files, rows, dates beyond
                              month, merchant/category names, column names, or dataset names.
                            </p>
                          </div>
                        </div>
                      </div>
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-400/15 bg-[#080F20]/65 p-3.5">
                        <input
                          type="checkbox"
                          checked={consented}
                          onChange={(event) =>
                            setConsentSignature(event.target.checked ? signature : '')
                          }
                          className="mt-0.5 h-4 w-4 accent-blue-500"
                        />
                        <span className="text-xs leading-relaxed text-white/80">
                          I consent to send the aggregate financial metrics described above to
                          Sarvam for this report.
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleGenerate()}
                        disabled={isGenerating}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-wait disabled:opacity-60"
                      >
                        {isGenerating ? (
                          <>
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            Analyzing aggregates…
                          </>
                        ) : currentResult ? (
                          <>
                            <RefreshCw className="h-4 w-4" />
                            Generate a new report
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" />
                            Generate AI insights
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="mt-4 rounded-xl border border-rose-400/30 bg-rose-950/35 px-4 py-3 text-sm leading-relaxed text-rose-200">
                      {error}
                    </div>
                  )}

                  {currentResult && (
                    <div className="mt-6 space-y-4 border-t border-blue-400/12 pt-5">
                      <div className="rounded-xl border border-cyan-300/20 bg-cyan-500/[0.07] p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-100">
                          <Sparkles className="h-4 w-4" />
                          Executive summary
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-white/85">
                          {localizeCategoryLabels(currentResult.summary, metrics.categoryLabels)}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        <InsightList
                          title="Spending insights"
                          items={currentResult.spendingInsights.map((insight, index) => ({
                            title: `Observation ${index + 1}`,
                            body: localizeCategoryLabels(insight, metrics.categoryLabels),
                          }))}
                          icon={TrendingUp}
                          emptyText="Sarvam did not return spending observations for these aggregates."
                        />
                        <InsightList
                          title="Savings recommendations"
                          items={currentResult.savingsRecommendations.map((recommendation) => ({
                            title: localizeCategoryLabels(recommendation.title, metrics.categoryLabels),
                            body: localizeCategoryLabels(recommendation.action, metrics.categoryLabels),
                          }))}
                          icon={Lightbulb}
                          emptyText="Sarvam did not return savings recommendations for these aggregates."
                        />
                      </div>

                      <section className="dv-glass rounded-2xl p-5">
                        <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                          <AlertTriangle className="h-4 w-4 text-amber-300" />
                          Unusual spending patterns
                        </h3>
                        {anomalies.length === 0 ? (
                          <p className="mt-3 text-sm leading-relaxed text-white/60">
                            No unusual aggregate spending patterns were detected locally in the
                            selected period.
                          </p>
                        ) : (
                          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {anomalies.map((anomaly) => (
                              <div key={anomaly.id} className="rounded-xl bg-[#080F20]/75 p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-sm font-semibold text-white">
                                    {formatMonth(anomaly.month)}
                                    {anomaly.categoryId
                                      ? ` · ${metrics.categoryLabels[anomaly.categoryId] ?? 'Category'}`
                                      : ' · Total spending'}
                                  </div>
                                  <span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-100">
                                    {anomaly.percentAboveBaseline.toFixed(0)}% above baseline
                                  </span>
                                </div>
                                <p className="mt-2 text-xs text-white/70">
                                  {formatCurrency(anomaly.amount, currency)} compared with a
                                  historical baseline of {formatCurrency(anomaly.baseline, currency)}.
                                </p>
                                {anomaly.explanation ? (
                                  <>
                                    <p className="mt-3 text-xs leading-relaxed text-white/85">
                                      {localizeCategoryLabels(
                                        anomaly.explanation.explanation,
                                        metrics.categoryLabels
                                      )}
                                    </p>
                                    <p className="mt-2 text-[11px] leading-relaxed text-white/60">
                                      Verify: {localizeCategoryLabels(
                                        anomaly.explanation.whatToCheck,
                                        metrics.categoryLabels
                                      )}
                                    </p>
                                  </>
                                ) : (
                                  <p className="mt-3 text-[11px] text-white/55">
                                    Sarvam did not provide an explanation for this flagged pattern.
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </section>

                      <section className="dv-glass rounded-2xl p-5">
                        <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                          <CalendarDays className="h-4 w-4 text-blue-200" />
                          Monthly summaries
                        </h3>
                        {monthlySummaries.length === 0 ? (
                          <p className="mt-3 text-sm text-white/60">
                            Sarvam did not return monthly summaries for the supplied months.
                          </p>
                        ) : (
                          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {monthlySummaries.map((month) => (
                              <article key={month.month} className="rounded-xl bg-[#080F20]/75 p-4">
                                <div className="flex items-center justify-between gap-3">
                                  <h4 className="text-sm font-semibold text-white">
                                    {formatMonth(month.month)}
                                  </h4>
                                  <span className={`font-mono-num text-xs font-medium ${
                                    month.netCashFlow >= 0 ? 'text-emerald-200' : 'text-rose-200'
                                  }`}>
                                    {metrics.hasIncome
                                      ? formatCurrency(month.netCashFlow, currency)
                                      : formatCurrency(month.expenses, currency)}
                                  </span>
                                </div>
                                <p className="mt-2 text-xs leading-relaxed text-white/70">
                                  {localizeCategoryLabels(month.summary, metrics.categoryLabels)}
                                </p>
                              </article>
                            ))}
                          </div>
                        )}
                      </section>

                      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-white/50">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                        AI suggestions can be incomplete or incorrect. They are for informational
                        purposes, not financial advice; verify them against your records.
                      </p>
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
