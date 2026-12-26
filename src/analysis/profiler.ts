import { ColumnProfile, ColumnRole, ColumnType, DataRow } from '../types/analytics';
import {
  hasCurrencyFormatting,
  hasDateHint,
  hasGeoHint,
  hasIdHint,
  hasPercentFormatting,
  hasYearHint,
  isBooleanToken,
  isNullishValue,
  parseDateValue,
  parseNumericValue,
} from '../utils/dataParser';

export interface ClassificationResult {
  columns: ColumnProfile[];
  measures: string[];
  dimensions: string[];
  dateColumns: string[];
  identifiers: string[];
  flags: string[];
}

export function profileAndClassifyColumns(
  rows: DataRow[],
  columnNames?: string[]
): ClassificationResult {
  const names =
    columnNames && columnNames.length > 0
      ? columnNames
      : rows.length > 0
        ? Object.keys(rows[0])
        : [];

  const totalCount = rows.length;
  const profiles: ColumnProfile[] = [];
  const measures: string[] = [];
  const dimensions: string[] = [];
  const dateColumns: string[] = [];
  const identifiers: string[] = [];
  const flags: string[] = [];

  for (const name of names) {
    let nonNullCount = 0;
    let numericCount = 0;
    let dateCount = 0;
    let boolCount = 0;
    let integerYearCount = 0;

    const formattingValues: unknown[] = [];
    const nonNullStrings: string[] = [];
    const uniqueSet = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      const val = rows[i]?.[name];
      if (formattingValues.length < 40) {
        formattingValues.push(val);
      }
      if (isNullishValue(val)) continue;
      nonNullCount++;
      const strVal = String(val).trim();
      uniqueSet.add(strVal);
      if (nonNullStrings.length < 100) {
        nonNullStrings.push(strVal);
      }

      if (isBooleanToken(val)) {
        boolCount++;
      }

      const num = parseNumericValue(val);
      if (num !== null) {
        numericCount++;
        if (Number.isInteger(num) && num >= 1900 && num <= 2100) {
          integerYearCount++;
        }
      } else {
        const dt = parseDateValue(val);
        if (dt !== null) {
          dateCount++;
        }
      }
    }

    const nullCount = totalCount - nonNullCount;
    const nullPercent = totalCount > 0 ? Number(((nullCount / totalCount) * 100).toFixed(1)) : 0;
    const uniqueCount = uniqueSet.size;
    const uniquePercent =
      nonNullCount > 0 ? Number(((uniqueCount / nonNullCount) * 100).toFixed(1)) : 0;

    const numRatio = nonNullCount > 0 ? numericCount / nonNullCount : 0;
    const dateRatio = nonNullCount > 0 ? dateCount / nonNullCount : 0;
    const boolRatio = nonNullCount > 0 ? boolCount / nonNullCount : 0;
    const yearRatio = nonNullCount > 0 ? integerYearCount / nonNullCount : 0;

    let type: ColumnType = 'categorical';
    let role: ColumnRole = 'dimension';
    let isCurrency = false;
    let isPercentage = false;

    if (nonNullCount === 0) {
      type = 'categorical';
      role = 'dimension';
    } else if (
      boolRatio >= 0.9 &&
      uniqueCount <= 3 &&
      !hasCurrencyFormatting(name, formattingValues)
    ) {
      type = 'boolean';
      role = 'flag';
    } else if (dateRatio >= 0.75 || (hasDateHint(name) && dateRatio >= 0.45)) {
      type = 'date';
      role = 'date';
    } else if (yearRatio >= 0.9 && (hasYearHint(name) || (uniqueCount <= 30 && numericCount === nonNullCount))) {
      type = 'year';
      role = 'dimension';
    } else if (
      hasIdHint(name) &&
      (uniquePercent >= 70 || numRatio < 0.95)
    ) {
      type = 'id';
      role = 'identifier';
    } else if (numRatio >= 0.8) {
      // Check if purely sequential integer ID without explicit ID name
      if (hasIdHint(name) || (uniquePercent > 97 && nonNullCount > 50 && !hasCurrencyFormatting(name, formattingValues) && !hasPercentFormatting(name, formattingValues) && /no|num|key|ref/i.test(name))) {
        type = 'id';
        role = 'identifier';
      } else {
        type = 'numeric';
        role = 'measure';
        isCurrency = hasCurrencyFormatting(name, formattingValues);
        isPercentage = !isCurrency && hasPercentFormatting(name, formattingValues);
      }
    } else if (uniquePercent >= 92 && nonNullCount > 40 && uniqueCount > 35) {
      type = 'id';
      role = 'identifier';
    } else if (hasGeoHint(name, nonNullStrings)) {
      type = 'geographic';
      role = 'dimension';
    } else {
      type = 'categorical';
      role = 'dimension';
    }

    const sampleValues = Array.from(uniqueSet).slice(0, 5);

    profiles.push({
      name,
      type,
      role,
      totalCount,
      nonNullCount,
      nullCount,
      nullPercent,
      uniqueCount,
      uniquePercent,
      sampleValues,
      isCurrency,
      isPercentage,
    });

    if (role === 'measure') measures.push(name);
    else if (role === 'dimension') dimensions.push(name);
    else if (role === 'date') dateColumns.push(name);
    else if (role === 'identifier') identifiers.push(name);
    else if (role === 'flag') flags.push(name);
  }

  return {
    columns: profiles,
    measures,
    dimensions,
    dateColumns,
    identifiers,
    flags,
  };
}
