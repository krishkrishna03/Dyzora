import {
  createFinancialAiPayload,
  FINANCIAL_AI_MONTH_LIMIT,
  FinancialMetrics,
  SpendingAnomaly,
} from './financialMetrics';

const SARVAM_CHAT_COMPLETIONS_URL = 'https://api.sarvam.ai/v2/chat/completions';
const SARVAM_MODEL = 'sarvam-105b';

export interface FinancialIntelligenceResult {
  summary: string;
  spendingInsights: string[];
  savingsRecommendations: Array<{ title: string; action: string }>;
  unusualExpenseExplanations: Array<{
    patternId: string;
    explanation: string;
    whatToCheck: string;
  }>;
  monthlySummaries: Array<{ month: string; summary: string }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStringArray(value: unknown, field: string, maxLength: number): string[] {
  if (!Array.isArray(value) || value.length > maxLength) {
    throw new Error(`Sarvam returned an invalid ${field} list. Please try again.`);
  }
  const entries = value.map((entry) => (typeof entry === 'string' ? entry.trim() : ''));
  if (entries.some((entry) => !entry)) {
    throw new Error(`Sarvam returned an invalid ${field} entry. Please try again.`);
  }
  return entries;
}

function parseObjectArray<T>(
  value: unknown,
  field: string,
  maxLength: number,
  parseEntry: (entry: Record<string, unknown>) => T
): T[] {
  if (!Array.isArray(value) || value.length > maxLength) {
    throw new Error(`Sarvam returned an invalid ${field} list. Please try again.`);
  }
  return value.map((entry) => {
    if (!isRecord(entry)) {
      throw new Error(`Sarvam returned an invalid ${field} entry. Please try again.`);
    }
    return parseEntry(entry);
  });
}

function parseAssistantContent(
  content: string,
  metrics: FinancialMetrics
): FinancialIntelligenceResult {
  const jsonStart = content.indexOf('{');
  const jsonEnd = content.lastIndexOf('}');
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    throw new Error('Sarvam did not return the requested JSON report. Please try again.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content.slice(jsonStart, jsonEnd + 1));
  } catch {
    throw new Error('Sarvam returned an unreadable report. Please try again.');
  }
  if (!isRecord(parsed)) {
    throw new Error('Sarvam returned an invalid report. Please try again.');
  }

  const summary =
    typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
  if (!summary) {
    throw new Error('Sarvam did not include a report summary. Please try again.');
  }

  const requiredMonths = new Set(
    metrics.monthly.slice(-FINANCIAL_AI_MONTH_LIMIT).map((point) => point.month)
  );
  const allowedPatterns = new Set(metrics.anomalies.map((anomaly) => anomaly.id));

  const monthlySummaries = parseObjectArray(
    parsed.monthlySummaries,
    'monthly summaries',
    12,
    (entry) => {
      const month = typeof entry.month === 'string' ? entry.month : '';
      const monthSummary = typeof entry.summary === 'string' ? entry.summary.trim() : '';
      if (!requiredMonths.has(month) || !monthSummary) {
        throw new Error('Sarvam returned a monthly summary outside the supplied data. Please try again.');
      }
      return { month, summary: monthSummary };
    }
  );
  if (
    monthlySummaries.length !== requiredMonths.size ||
    new Set(monthlySummaries.map((item) => item.month)).size !== requiredMonths.size
  ) {
    throw new Error('Sarvam did not return a summary for every supplied month. Please try again.');
  }

  const unusualExpenseExplanations = parseObjectArray(
    parsed.unusualExpenseExplanations,
    'unusual expense explanations',
    8,
    (entry) => {
      const patternId = typeof entry.patternId === 'string' ? entry.patternId : '';
      const explanation =
        typeof entry.explanation === 'string' ? entry.explanation.trim() : '';
      const whatToCheck =
        typeof entry.whatToCheck === 'string' ? entry.whatToCheck.trim() : '';
      if (
        !allowedPatterns.has(patternId) ||
        !explanation ||
        !whatToCheck
      ) {
        throw new Error('Sarvam returned an explanation outside the supplied data. Please try again.');
      }
      return { patternId, explanation, whatToCheck };
    }
  );
  if (
    unusualExpenseExplanations.length !== allowedPatterns.size ||
    new Set(unusualExpenseExplanations.map((item) => item.patternId)).size !== allowedPatterns.size
  ) {
    throw new Error('Sarvam did not explain every locally flagged spending pattern. Please try again.');
  }

  const savingsRecommendations = parseObjectArray(
    parsed.savingsRecommendations,
    'savings recommendations',
    8,
    (entry) => {
      const title = typeof entry.title === 'string' ? entry.title.trim() : '';
      const action = typeof entry.action === 'string' ? entry.action.trim() : '';
      if (!title || !action) {
        throw new Error('Sarvam returned an invalid savings recommendation. Please try again.');
      }
      return { title, action };
    }
  );

  const spendingInsights = parseStringArray(parsed.spendingInsights, 'spending insights', 8);
  if (spendingInsights.length === 0 || savingsRecommendations.length === 0) {
    throw new Error('Sarvam did not return spending insights and savings recommendations. Please try again.');
  }

  return {
    summary,
    spendingInsights,
    savingsRecommendations,
    unusualExpenseExplanations,
    monthlySummaries,
  };
}

function getApiErrorMessage(status: number, body: unknown): string {
  const errorBody = isRecord(body) && isRecord(body.error) ? body.error : undefined;
  const code = typeof errorBody?.code === 'string' ? errorBody.code : '';
  const message = typeof errorBody?.message === 'string' ? errorBody.message : '';
  const requestId = typeof errorBody?.request_id === 'string' ? errorBody.request_id : '';
  const supportSuffix = requestId ? ` (request ID: ${requestId})` : '';

  if (status === 403) return `Sarvam rejected the API key. Check the key and try again.${supportSuffix}`;
  if (status === 402) return `The Sarvam account has no remaining API credits.${supportSuffix}`;
  if (status === 429) {
    return code === 'seat_budget_exhausted_error'
      ? `The Sarvam account's spending budget is exhausted.${supportSuffix}`
      : `Sarvam is rate-limiting this request. Wait a moment and try again.${supportSuffix}`;
  }
  if (status === 503 || status === 502) {
    return `Sarvam is temporarily unavailable or overloaded. Try again later.${supportSuffix}`;
  }
  if (status >= 500) return `Sarvam returned a server error (${status}). Try again later.${supportSuffix}`;
  if (status === 404) return `Sarvam did not recognize the configured model or endpoint.${supportSuffix}`;
  if (message) return `Sarvam request failed (${status}): ${message}${supportSuffix}`;
  return `Sarvam request failed with HTTP ${status}.${supportSuffix}`;
}

export async function generateFinancialIntelligence(
  apiKey: string,
  metrics: FinancialMetrics,
  signal?: AbortSignal
): Promise<FinancialIntelligenceResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      'Sarvam is not configured. Provide VITE_SARVAM_API_KEY in the environment used to start Vite or build the app.'
    );
  }
  if (metrics.validTransactionCount === 0 || metrics.monthly.length === 0) {
    throw new Error('There are no valid dated financial transactions to analyze.');
  }

  const payload = createFinancialAiPayload(metrics);
  const requestBody = {
    model: SARVAM_MODEL,
    temperature: 0.2,
    reasoning_effort: 'none',
    max_tokens: 4096,
    messages: [
      {
        role: 'system',
        content: [
          'You are a cautious financial data analyst, not a financial adviser.',
          'Analyze only the aggregate numeric data in the user message; never assume the dataset contains facts that are not present.',
          'Category identifiers such as category_1 are anonymized labels. Do not try to identify the underlying categories.',
          'Explain flagged patterns as hypotheses only. Do not claim a cause; clearly state when the aggregates cannot explain why a change happened.',
          'Do not invent numeric values or savings estimates. Give practical, low-risk spending and savings recommendations based only on the supplied aggregates.',
          'Keep the report concise: use at most 3 spending insights and 3 savings recommendations; make each monthly summary one short sentence and each unusual-expense explanation and check brief. Return only one valid JSON object with exactly these fields: summary (string), spendingInsights (array of strings), savingsRecommendations (array of {title, action}), unusualExpenseExplanations (array of {patternId, explanation, whatToCheck}), monthlySummaries (array of {month, summary}).',
          'Include one monthly summary for each supplied month using its exact YYYY-MM key. For each flaggedAggregatePattern, return one explanation using its exact patternId. If there are no flagged patterns, return an empty explanation array.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify(payload),
      },
    ],
  };

  let response: Response;
  try {
    response = await fetch(SARVAM_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': trimmedKey,
      },
      body: JSON.stringify(requestBody),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The Sarvam request timed out. Check your connection and try again.');
    }
    if (error instanceof TypeError) {
      throw new Error(
        'The browser could not reach Sarvam. Check your connection and whether Sarvam allows requests from this browser origin (CORS). This frontend-only app cannot bypass a CORS restriction.'
      );
    }
    throw error;
  }

  const responseText = await response.text();
  let responseBody: unknown;
  try {
    responseBody = responseText ? JSON.parse(responseText) : null;
  } catch {
    responseBody = null;
  }
  if (!response.ok) {
    throw new Error(getApiErrorMessage(response.status, responseBody));
  }
  if (!isRecord(responseBody)) {
    throw new Error('Sarvam returned an empty or invalid response. Please try again.');
  }

  const choices = responseBody.choices;
  const choice = Array.isArray(choices) && isRecord(choices[0]) ? choices[0] : undefined;
  const message = choice && isRecord(choice.message) ? choice.message : undefined;
  const content = message?.content;
  if (choice?.finish_reason === 'length') {
    throw new Error(
      'Sarvam’s response was cut short, even with the compact report. Try a shorter date range or a dataset with fewer categories.'
    );
  }
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Sarvam did not return a text report. Please try again.');
  }

  return parseAssistantContent(content, metrics);
}
