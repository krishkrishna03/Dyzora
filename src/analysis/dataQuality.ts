import { ColumnProfile, DataQualityIssue, DataQualityReport, DataRow } from '../types/analytics';

export function evaluateDataQuality(
  rows: DataRow[],
  columns: ColumnProfile[]
): DataQualityReport {
  const issues: DataQualityIssue[] = [];
  const totalRowsAnalyzed = rows.length;
  const totalColumns = columns.length;

  if (totalRowsAnalyzed === 0 || totalColumns === 0) {
    return {
      totalRowsAnalyzed: 0,
      totalColumns,
      duplicateRowCount: 0,
      duplicateRowPercent: 0,
      completenessPercent: 100,
      issues: [],
    };
  }

  // Missing values & completeness
  let totalCells = totalRowsAnalyzed * totalColumns;
  let totalNullCells = 0;

  for (const col of columns) {
    totalNullCells += col.nullCount;

    if (col.nullPercent >= 25) {
      issues.push({
        id: `missing-high-${col.name}`,
        severity: 'error',
        category: 'missing',
        column: col.name,
        title: `High missing rate in ${col.name}`,
        description: `${col.nullCount.toLocaleString()} of ${col.totalCount.toLocaleString()} retained rows (${col.nullPercent}%) have empty or null values.`,
        affectedCount: col.nullCount,
        affectedPercent: col.nullPercent,
      });
    } else if (col.nullPercent >= 5) {
      issues.push({
        id: `missing-warn-${col.name}`,
        severity: 'warning',
        category: 'missing',
        column: col.name,
        title: `Missing values in ${col.name}`,
        description: `${col.nullCount.toLocaleString()} rows (${col.nullPercent}%) are missing values in this column.`,
        affectedCount: col.nullCount,
        affectedPercent: col.nullPercent,
      });
    }

    if (col.nonNullCount > 10 && col.uniqueCount <= 1) {
      issues.push({
        id: `constant-${col.name}`,
        severity: 'info',
        category: 'constant',
        column: col.name,
        title: `Constant column: ${col.name}`,
        description: `Every populated row holds the same value (${col.sampleValues[0] ?? 'empty'}), offering zero analytical variance.`,
        affectedCount: col.nonNullCount,
        affectedPercent: 100,
      });
    }

    if (col.type === 'categorical' && col.uniqueCount > 50 && col.uniquePercent > 35) {
      issues.push({
        id: `cardinality-${col.name}`,
        severity: 'info',
        category: 'cardinality',
        column: col.name,
        title: `High cardinality in ${col.name}`,
        description: `${col.uniqueCount.toLocaleString()} distinct categories detected; charts will group smaller segments into top rankings.`,
        affectedCount: col.uniqueCount,
        affectedPercent: col.uniquePercent,
      });
    }
  }

  // Duplicate row detection
  const seen = new Set<string>();
  let duplicateRowCount = 0;
  const colNames = columns.map((c) => c.name);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const fingerprint = colNames.map((k) => String(row?.[k] ?? '')).join('\u0001');
    if (seen.has(fingerprint)) {
      duplicateRowCount++;
    } else {
      seen.add(fingerprint);
    }
  }

  const duplicateRowPercent = Number(((duplicateRowCount / totalRowsAnalyzed) * 100).toFixed(1));
  if (duplicateRowCount > 0) {
    issues.push({
      id: 'duplicate-rows',
      severity: duplicateRowPercent >= 5 ? 'warning' : 'info',
      category: 'duplicates',
      title: `${duplicateRowCount.toLocaleString()} duplicate rows detected`,
      description: `${duplicateRowPercent}% of uploaded records are exact duplicates across all columns.`,
      affectedCount: duplicateRowCount,
      affectedPercent: duplicateRowPercent,
    });
  }

  const completenessPercent = Number(
    (((totalCells - totalNullCells) / Math.max(totalCells, 1)) * 100).toFixed(1)
  );

  // Sort issues by severity
  const rank = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return {
    totalRowsAnalyzed,
    totalColumns,
    duplicateRowCount,
    duplicateRowPercent,
    completenessPercent,
    issues,
  };
}
