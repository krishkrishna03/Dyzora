import { DataRow, DatasetRecord } from '../types/analytics';
import { parseDateValue, parseNumericValue } from '../utils/dataParser';

export type FinancialAmountMode = 'expenses' | 'signed';

export const FINANCIAL_AI_MONTH_LIMIT = 6;

export interface FinancialMapping {
  dateColumn: string;
  amountColumn: string;
  incomeColumn: string;
  categoryColumn: string;
  amountMode: FinancialAmountMode;
}

export interface MonthlyFinancialMetric {
  month: string;
  expenses: number;
  income: number;
  netCashFlow: number;
  transactionCount: number;
}

export interface CategoryFinancialMetric {
  categoryId: string;
  label: string;
  expenses: number;
  transactionCount: number;
  sharePercent: number;
}

export interface SpendingAnomaly {
  id: string;
  month: string;
  categoryId?: string;
  amount: number;
  baseline: number;
  percentAboveBaseline: number;
}

export interface FinancialMetrics {
  currency: string;
  validTransactionCount: number;
  totalExpenses: number;
  totalIncome: number;
  netCashFlow: number;
  averageMonthlyExpenses: number;
  hasIncome: boolean;
  firstMonth: string;
  lastMonth: string;
  monthly: MonthlyFinancialMetric[];
  categories: CategoryFinancialMetric[];
  anomalies: SpendingAnomaly[];
  categoryLabels: Record<string, string>;
}

export interface FinancialAiPayload {
  currency: string;
  analyzedTransactionCount: number;
  monthCount: number;
  totals: {
    expenses: number;
    income: number;
    netCashFlow: number;
    averageMonthlyExpenses: number;
  };
  monthlyAggregates: MonthlyFinancialMetric[];
  categoryAggregates: Array<{
    categoryId: string;
    expenses: number;
    transactionCount: number;
    sharePercent: number;
  }>;
  flaggedAggregatePatterns: Array<{
    patternId: string;
    month: string;
    categoryId?: string;
    amount: number;
    baseline: number;
    percentAboveBaseline: number;
  }>;
}

interface MutableMonth {
  expenses: number;
  income: number;
  transactionCount: number;
}

interface MutableCategory {
  expenses: number;
  transactionCount: number;
}

function getMonthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function parseMonthlyAnomalies(
  monthly: MonthlyFinancialMetric[]
): SpendingAnomaly[] {
  if (monthly.length < 3) return [];

  return monthly.flatMap((point) => {
    const baselinePoints = monthly.filter((other) => other.month !== point.month);
    const baseline =
      baselinePoints.reduce((sum, other) => sum + other.expenses, 0) /
      baselinePoints.length;
    if (baseline <= 0) return [];

    const variance =
      baselinePoints.reduce((sum, other) => sum + (other.expenses - baseline) ** 2, 0) /
      baselinePoints.length;
    const threshold = baseline + Math.max(Math.sqrt(variance), baseline * 0.5);
    if (point.expenses <= threshold) return [];

    return [{
      id: `month:${point.month}`,
      month: point.month,
      amount: point.expenses,
      baseline,
      percentAboveBaseline: ((point.expenses - baseline) / baseline) * 100,
    }];
  });
}

function parseCategoryAnomalies(
  categoryMonthTotals: Map<string, Map<string, number>>,
  categoryIds: Map<string, string>
): SpendingAnomaly[] {
  const anomalies: SpendingAnomaly[] = [];

  for (const [category, byMonth] of categoryMonthTotals) {
    if (byMonth.size < 4) continue;
    const categoryId = categoryIds.get(category);
    if (!categoryId) continue;
    const entries = Array.from(byMonth.entries());

    for (const [month, amount] of entries) {
      const baselineValues = entries
        .filter(([otherMonth]) => otherMonth !== month)
        .map(([, otherAmount]) => otherAmount);
      const baseline =
        baselineValues.reduce((sum, value) => sum + value, 0) / baselineValues.length;
      if (baseline <= 0) continue;

      const variance =
        baselineValues.reduce((sum, value) => sum + (value - baseline) ** 2, 0) /
        baselineValues.length;
      const threshold = baseline + Math.max(Math.sqrt(variance), baseline * 0.75);
      if (amount <= threshold) continue;

      anomalies.push({
        id: `category:${categoryId}:${month}`,
        month,
        categoryId,
        amount,
        baseline,
        percentAboveBaseline: ((amount - baseline) / baseline) * 100,
      });
    }
  }

  return anomalies;
}

export function suggestFinancialMapping(dataset: DatasetRecord): FinancialMapping {
  const measures = dataset.columns.filter(
    (column) => column.role === 'measure' && !column.isPercentage
  );
  const dateColumns = dataset.columns.filter((column) => column.type === 'date');
  const categories = dataset.columns.filter(
    (column) => column.role === 'dimension' || column.role === 'flag'
  );
  const expenseHint = /expense|spend|debit|withdrawal|purchase|cost|amount|payment|bill/i;
  const incomeHint = /income|credit|deposit|salary|earning|revenue|inflow/i;
  const categoryHint = /category|type|merchant|vendor|subcategory|description/i;

  const amountColumn =
    measures.find((column) => expenseHint.test(column.name))?.name ??
    measures.find((column) => column.isCurrency)?.name ??
    measures[0]?.name ??
    '';
  const incomeColumn =
    measures.find(
      (column) => column.name !== amountColumn && incomeHint.test(column.name)
    )?.name ?? '';

  return {
    dateColumn: dateColumns[0]?.name ?? '',
    amountColumn,
    incomeColumn,
    categoryColumn: categories.find((column) => categoryHint.test(column.name))?.name ?? '',
    amountMode: 'expenses',
  };
}

export function calculateFinancialMetrics(
  rows: DataRow[],
  mapping: FinancialMapping,
  currency: string
): FinancialMetrics {
  if (!mapping.dateColumn || !mapping.amountColumn) {
    throw new Error('Select a date column and an amount column to calculate financial metrics.');
  }

  const monthTotals = new Map<string, MutableMonth>();
  const categoryTotals = new Map<string, MutableCategory>();
  const categoryMonthTotals = new Map<string, Map<string, number>>();
  let validTransactionCount = 0;
  let totalExpenses = 0;
  let totalIncome = 0;

  for (const row of rows) {
    const date = parseDateValue(row[mapping.dateColumn]);
    const amount = parseNumericValue(row[mapping.amountColumn]);
    if (!date || amount === null) continue;

    let expenses = 0;
    let income = 0;
    if (mapping.amountMode === 'signed') {
      expenses = Math.max(0, -amount);
      income = Math.max(0, amount);
    } else {
      expenses = Math.max(0, amount);
      income = mapping.incomeColumn
        ? Math.max(0, parseNumericValue(row[mapping.incomeColumn]) ?? 0)
        : 0;
    }

    const month = getMonthKey(date);
    const category =
      mapping.categoryColumn && row[mapping.categoryColumn] !== null &&
      row[mapping.categoryColumn] !== undefined &&
      String(row[mapping.categoryColumn]).trim()
        ? String(row[mapping.categoryColumn]).trim()
        : 'Uncategorized';

    const monthTotal = monthTotals.get(month) ?? {
      expenses: 0,
      income: 0,
      transactionCount: 0,
    };
    monthTotal.expenses += expenses;
    monthTotal.income += income;
    monthTotal.transactionCount += 1;
    monthTotals.set(month, monthTotal);

    const categoryTotal = categoryTotals.get(category) ?? {
      expenses: 0,
      transactionCount: 0,
    };
    categoryTotal.expenses += expenses;
    categoryTotal.transactionCount += 1;
    categoryTotals.set(category, categoryTotal);

    const categoryMonths = categoryMonthTotals.get(category) ?? new Map<string, number>();
    categoryMonths.set(month, (categoryMonths.get(month) ?? 0) + expenses);
    categoryMonthTotals.set(category, categoryMonths);

    validTransactionCount += 1;
    totalExpenses += expenses;
    totalIncome += income;
  }

  if (validTransactionCount === 0) {
    throw new Error(
      'No rows contain both a valid date and numeric amount for the selected columns.'
    );
  }

  const monthly: MonthlyFinancialMetric[] = Array.from(monthTotals.entries())
    .sort(([monthA], [monthB]) => monthA.localeCompare(monthB))
    .map(([month, values]) => ({
      month,
      expenses: values.expenses,
      income: values.income,
      netCashFlow: values.income - values.expenses,
      transactionCount: values.transactionCount,
    }));

  const rankedCategories = Array.from(categoryTotals.entries()).sort(
    (a, b) => b[1].expenses - a[1].expenses
  );
  const visibleCategories = rankedCategories.slice(0, 8);
  const categoryIds = new Map<string, string>();
  const categoryLabels: Record<string, string> = {};
  const categories = visibleCategories.map(([label, values], index) => {
    const categoryId = `category_${index + 1}`;
    categoryIds.set(label, categoryId);
    categoryLabels[categoryId] = label;
    return {
      categoryId,
      label,
      expenses: values.expenses,
      transactionCount: values.transactionCount,
      sharePercent: totalExpenses > 0 ? (values.expenses / totalExpenses) * 100 : 0,
    };
  });

  if (rankedCategories.length > visibleCategories.length) {
    const otherCategories = rankedCategories.slice(8);
    const otherExpenses = otherCategories.reduce((sum, [, value]) => sum + value.expenses, 0);
    const otherTransactions = otherCategories.reduce(
      (sum, [, value]) => sum + value.transactionCount,
      0
    );
    categoryLabels.category_other = 'Other categories';
    categories.push({
      categoryId: 'category_other',
      label: 'Other categories',
      expenses: otherExpenses,
      transactionCount: otherTransactions,
      sharePercent: totalExpenses > 0 ? (otherExpenses / totalExpenses) * 100 : 0,
    });
  }

  const anomalies = [
    ...parseMonthlyAnomalies(monthly),
    ...parseCategoryAnomalies(categoryMonthTotals, categoryIds),
  ]
    .sort((a, b) => b.percentAboveBaseline - a.percentAboveBaseline)
    .slice(0, 8);

  return {
    currency,
    validTransactionCount,
    totalExpenses,
    totalIncome,
    netCashFlow: totalIncome - totalExpenses,
    averageMonthlyExpenses:
      monthly.length > 0 ? totalExpenses / monthly.length : 0,
    hasIncome: mapping.amountMode === 'signed' || Boolean(mapping.incomeColumn),
    firstMonth: monthly[0]?.month ?? '',
    lastMonth: monthly[monthly.length - 1]?.month ?? '',
    monthly,
    categories,
    anomalies,
    categoryLabels,
  };
}

export function createFinancialAiPayload(
  metrics: FinancialMetrics
): FinancialAiPayload {
  return {
    currency: metrics.currency,
    analyzedTransactionCount: metrics.validTransactionCount,
    monthCount: metrics.monthly.length,
    totals: {
      expenses: metrics.totalExpenses,
      income: metrics.totalIncome,
      netCashFlow: metrics.netCashFlow,
      averageMonthlyExpenses: metrics.averageMonthlyExpenses,
    },
    monthlyAggregates: metrics.monthly.slice(-FINANCIAL_AI_MONTH_LIMIT),
    categoryAggregates: metrics.categories.map(
      ({ categoryId, expenses, transactionCount, sharePercent }) => ({
        categoryId,
        expenses,
        transactionCount,
        sharePercent,
      })
    ),
    flaggedAggregatePatterns: metrics.anomalies.map(
      ({ id, ...anomaly }) => ({ patternId: id, ...anomaly })
    ),
  };
}
