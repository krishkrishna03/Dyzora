import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { DataRow } from '../types/analytics';

export interface ParseProgress {
  fileName: string;
  fileIndex: number;
  totalFiles: number;
  rowsProcessed: number;
  percent: number;
}

export interface ParsedDatasetPayload {
  name: string;
  fileNames: string[];
  fileSizeBytes: number;
  totalRows: number;
  sampleRows: DataRow[];
  previewRows: DataRow[];
  columnNames: string[];
}

const MAX_SAMPLE_ROWS = 5000;
const MAX_PREVIEW_ROWS = 50;

function flattenObject(obj: Record<string, unknown>, prefix = ''): DataRow {
  const out: DataRow = {};
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !(value instanceof Date)
    ) {
      const nested = flattenObject(value as Record<string, unknown>, nextKey);
      Object.assign(out, nested);
    } else if (Array.isArray(value)) {
      out[nextKey] = value.join(', ');
    } else if (value instanceof Date) {
      out[nextKey] = value.toISOString().split('T')[0];
    } else {
      out[nextKey] = value;
    }
  }
  return out;
}

class ReservoirSampler {
  public readonly sample: DataRow[] = [];
  public readonly preview: DataRow[] = [];
  public totalSeen = 0;

  push(row: DataRow) {
    if (this.preview.length < MAX_PREVIEW_ROWS) {
      this.preview.push(row);
    }
    this.totalSeen++;
    if (this.sample.length < MAX_SAMPLE_ROWS) {
      this.sample.push(row);
    } else {
      const sampleIndex = Math.floor(Math.random() * this.totalSeen);
      if (sampleIndex < MAX_SAMPLE_ROWS) {
        this.sample[sampleIndex] = row;
      }
    }
  }

  pushBatch(rows: DataRow[]) {
    for (let i = 0; i < rows.length; i++) {
      this.push(rows[i]);
    }
  }
}

async function parseCsvFile(
  file: File,
  sampler: ReservoirSampler,
  columnSet: Set<string>,
  onProgress?: (rowsProcessed: number, percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    let rowsProcessed = 0;
    let nextYieldAt = 50_000;
    const totalSize = Math.max(file.size, 1);

    Papa.parse<DataRow>(file, {
      header: true,
      dynamicTyping: false,
      skipEmptyLines: 'greedy',
      chunkSize: 1024 * 1024 * 2, // ~2MB chunks (~20k-50k rows per chunk)
      chunk: (results, parser) => {
        if (results.meta.fields) {
          for (const field of results.meta.fields) {
            if (field && field.trim()) columnSet.add(field.trim());
          }
        }
        const rows = results.data;
        if (rows && rows.length > 0) {
          rowsProcessed += rows.length;
          sampler.pushBatch(rows);
        }
        const cursor = (results.meta as unknown as { cursor?: number }).cursor ?? 0;
        const pct = Math.min(99, Math.round((cursor / totalSize) * 100));
        onProgress?.(rowsProcessed, pct);
        if (rowsProcessed >= nextYieldAt) {
          nextYieldAt = rowsProcessed + 50_000;
          parser.pause();
          setTimeout(() => parser.resume(), 0);
        }
      },
      complete: () => {
        onProgress?.(rowsProcessed, 100);
        resolve();
      },
      error: (err) => {
        reject(new Error(`CSV parse error in ${file.name}: ${err.message}`));
      },
    });
  });
}

async function parseExcelFile(
  file: File,
  sampler: ReservoirSampler,
  columnSet: Set<string>,
  onProgress?: (rowsProcessed: number, percent: number) => void
): Promise<void> {
  onProgress?.(0, 15);
  const buffer = await file.arrayBuffer();
  onProgress?.(0, 45);
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames.find((name) => {
    const ws = workbook.Sheets[name];
    return ws && ws['!ref'];
  });
  if (!sheetName) {
    throw new Error(`No populated sheets found in ${file.name}`);
  }
  const worksheet = workbook.Sheets[sheetName];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: null,
    raw: false,
  });
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const row = flattenObject(item);
    if (i < 20) {
      for (const key of Object.keys(row)) {
        if (key.trim()) columnSet.add(key);
      }
    }
    sampler.push(row);
  }
  onProgress?.(raw.length, 100);
}

async function parseJsonFile(
  file: File,
  sampler: ReservoirSampler,
  columnSet: Set<string>,
  onProgress?: (rowsProcessed: number, percent: number) => void
): Promise<void> {
  onProgress?.(0, 20);
  const text = await file.text();
  onProgress?.(0, 60);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON syntax in ${file.name}`);
  }

  let arrayData: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    arrayData = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    for (const key of ['data', 'rows', 'records', 'items', 'results']) {
      if (Array.isArray(obj[key])) {
        arrayData = obj[key] as unknown[];
        break;
      }
    }
    if (!arrayData) {
      for (const val of Object.values(obj)) {
        if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
          arrayData = val;
          break;
        }
      }
    }
  }

  if (!arrayData || arrayData.length === 0) {
    throw new Error(`No array of records found in ${file.name}`);
  }

  let rowsProcessed = 0;
  for (let i = 0; i < arrayData.length; i++) {
    const item = arrayData[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = flattenObject(item as Record<string, unknown>);
    if (i < 30) {
      for (const key of Object.keys(row)) {
        if (key.trim()) columnSet.add(key);
      }
    }
    sampler.push(row);
    rowsProcessed++;
    if (rowsProcessed % 50_000 === 0) {
      onProgress?.(rowsProcessed, Math.min(99, Math.round((rowsProcessed / arrayData.length) * 100)));
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  onProgress?.(rowsProcessed, 100);
}

export async function parseDataFiles(
  files: File[],
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedDatasetPayload> {
  if (!files || files.length === 0) {
    throw new Error('No files selected');
  }

  const sampler = new ReservoirSampler();
  const columnSet = new Set<string>();
  let totalBytes = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    totalBytes += file.size;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

    const report = (rowsProcessed: number, pct: number) => {
      const overallPct = Math.round(((i + pct / 100) / files.length) * 100);
      onProgress?.({
        fileName: file.name,
        fileIndex: i + 1,
        totalFiles: files.length,
        rowsProcessed: sampler.totalSeen || rowsProcessed,
        percent: overallPct,
      });
    };

    if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
      await parseCsvFile(file, sampler, columnSet, report);
    } else if (ext === 'xlsx' || ext === 'xls') {
      await parseExcelFile(file, sampler, columnSet, report);
    } else if (ext === 'json') {
      await parseJsonFile(file, sampler, columnSet, report);
    } else {
      throw new Error(`Unsupported file format ".${ext}". Please upload CSV, Excel (.xlsx/.xls), or JSON.`);
    }
  }

  if (sampler.totalSeen === 0) {
    throw new Error('The uploaded file(s) contained 0 data rows.');
  }

  // Papa and Sheet/JSON parsers discover columns from the records or headers.
  // Do not scan every retained row again: that is redundant and expensive for large uploads.
  const columnNames = Array.from(columnSet).filter((c) => c !== '');

  const baseName =
    files.length === 1
      ? files[0].name.replace(/\.[^/.]+$/, '')
      : `${files[0].name.replace(/\.[^/.]+$/, '')} + ${files.length - 1} merged`;

  return {
    name: baseName,
    fileNames: files.map((f) => f.name),
    fileSizeBytes: totalBytes,
    totalRows: sampler.totalSeen,
    sampleRows: sampler.sample,
    previewRows: sampler.preview,
    columnNames,
  };
}
