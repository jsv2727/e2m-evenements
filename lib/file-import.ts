import ExcelJS from 'exceljs';
import { parseCsv, uniqueHeaders } from './csv';

/** Taille maximale d'un fichier importé : 10 Mo. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Nombre maximal de lignes lues dans un tableur ou un CSV. */
export const MAX_TABLE_ROWS = 5000;

export type ImportResult =
  | { type: 'text'; text: string; filename: string }
  | { type: 'table'; rows: Record<string, string>[]; headers: string[]; filename: string; sheet?: string; truncated?: boolean };

export class ImportError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Texte affichable d'une cellule Excel (dates en AAAA-MM-JJ, résultat des formules). */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
    if ('richText' in value) return value.richText.map((r) => r.text).join('');
    if ('text' in value) return String(value.text);
    if ('error' in value) return '';
    return '';
  }
  return String(value).trim();
}

/** Lit la première feuille d'un classeur .xlsx. */
export async function readXlsx(buffer: Buffer, filename: string): Promise<ImportResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ImportError('Fichier Excel illisible ou endommagé');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return { type: 'table', rows: [], headers: [], filename };

  const raw: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) values.push(cellText(row.getCell(c).value));
    if (values.some((v) => v !== '')) raw.push(values);
  });

  const [headerRow = [], ...dataRows] = raw;
  const headers = uniqueHeaders(headerRow);
  const truncated = dataRows.length > MAX_TABLE_ROWS;
  const rows = dataRows
    .slice(0, MAX_TABLE_ROWS)
    .map((values) => Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ''])));
  return { type: 'table', rows, headers, filename, sheet: sheet.name, ...(truncated && { truncated }) };
}

export function readCsv(buffer: Buffer, filename: string): ImportResult {
  const { headers, rows } = parseCsv(decodeText(buffer));
  const truncated = rows.length > MAX_TABLE_ROWS;
  return { type: 'table', headers, rows: rows.slice(0, MAX_TABLE_ROWS), filename, ...(truncated && { truncated }) };
}

/** UTF-8 par défaut ; Windows-1252 (vieux exports Excel) si l'UTF-8 est invalide. */
export function decodeText(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
}
