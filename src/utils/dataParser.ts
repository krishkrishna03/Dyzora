const CURRENCY_HINT = /revenue|sales|price|cost|amount|profit|budget|income|spend|salary|fee|total|margin|arpu|mrr|arr|ltv|value/i;
const PERCENT_HINT = /rate|pct|percent|ratio|margin|share|ctr|conversion|churn/i;
const GEO_HINT = /country|region|state|city|province|territory|continent|market|location|area|zone|district|nation/i;
const ID_HINT = /(^id$|_id$|uuid|guid|sku|code$|order_?no|invoice|account_?num|user_?id|customer_?id|transaction_?id)/i;
const YEAR_HINT = /(^year$|_year$|^yr$|fiscal_year|model_year)/i;
const DATE_HINT = /(date|time|timestamp|created|updated|month|day|period|ordered_at|shipped_at)/i;

const KNOWN_GEO_VALUES = new Set([
  'united states', 'usa', 'us', 'canada', 'uk', 'united kingdom', 'germany', 'france',
  'japan', 'india', 'china', 'brazil', 'australia', 'spain', 'italy', 'mexico',
  'north america', 'europe', 'asia', 'apac', 'emea', 'latam', 'south america',
  'california', 'texas', 'new york', 'florida', 'london', 'paris', 'tokyo', 'berlin',
  'northeast', 'northwest', 'southeast', 'southwest', 'midwest', 'west', 'east', 'north', 'south', 'central',
]);

const BOOLEAN_TOKENS = new Set(['true', 'false', 'yes', 'no', 'y', 'n', '0', '1']);

export function isNullishValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    return trimmed === '' || trimmed === 'null' || trimmed === 'na' || trimmed === 'n/a' || trimmed === 'nan' || trimmed === 'undefined' || trimmed === '-';
  }
  if (typeof val === 'number' && Number.isNaN(val)) return true;
  return false;
}

export function parseNumericValue(val: unknown): number | null {
  if (isNullishValue(val)) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'boolean') return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    // Reject obvious ISO dates like 2024-01-15 or 01/15/2024
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(trimmed)) {
      return null;
    }
    const cleaned = trimmed
      .replace(/^[$€£¥₹]\s*/, '')
      .replace(/\s*%$/, '')
      .replace(/,/g, '');
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
      return null;
    }
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function parseDateValue(val: unknown): Date | null {
  if (isNullishValue(val)) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    // Do not treat regular numbers as dates unless Excel serial date handling was already applied
    return null;
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (s.length < 6 || s.length > 40) return null;
    // Pure integer strings (e.g. "2024" or "12345") are not full dates
    if (/^\d+$/.test(s)) return null;
    // Must contain a separator like -, /, or month name
    if (!(/[-/:]/.test(s) || /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(s))) {
      return null;
    }
    const parsed = Date.parse(s);
    if (Number.isNaN(parsed)) return null;
    const d = new Date(parsed);
    const yr = d.getUTCFullYear();
    if (yr < 1900 || yr > 2100) return null;
    return d;
  }
  return null;
}

export function isBooleanToken(val: unknown): boolean {
  if (typeof val === 'boolean') return true;
  if (typeof val === 'number') return val === 0 || val === 1;
  if (typeof val === 'string') {
    return BOOLEAN_TOKENS.has(val.trim().toLowerCase());
  }
  return false;
}

export function hasCurrencyFormatting(colName: string, values: unknown[]): boolean {
  for (let i = 0; i < Math.min(values.length, 40); i++) {
    const v = values[i];
    if (typeof v === 'string' && /^[$€£¥₹]/.test(v.trim())) {
      return true;
    }
  }
  return CURRENCY_HINT.test(colName);
}

export function hasPercentFormatting(colName: string, values: unknown[]): boolean {
  for (let i = 0; i < Math.min(values.length, 40); i++) {
    const v = values[i];
    if (typeof v === 'string' && /%$/.test(v.trim())) {
      return true;
    }
  }
  return PERCENT_HINT.test(colName);
}

export function hasGeoHint(colName: string, nonNullStrings: string[]): boolean {
  if (GEO_HINT.test(colName)) return true;
  if (nonNullStrings.length === 0) return false;
  let matches = 0;
  const sample = nonNullStrings.slice(0, 60);
  for (const s of sample) {
    if (KNOWN_GEO_VALUES.has(s.toLowerCase())) {
      matches++;
    }
  }
  return matches / sample.length >= 0.45;
}

export function hasIdHint(colName: string): boolean {
  return ID_HINT.test(colName);
}

export function hasYearHint(colName: string): boolean {
  return YEAR_HINT.test(colName);
}

export function hasDateHint(colName: string): boolean {
  return DATE_HINT.test(colName);
}
