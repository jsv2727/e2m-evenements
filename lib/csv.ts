/**
 * Lecture CSV conforme à la RFC 4180 : champs entre guillemets (avec virgules,
 * points-virgules ou retours de ligne à l'intérieur), guillemets doublés,
 * fins de ligne Windows, marque d'ordre d'octets (BOM).
 *
 * Le séparateur est détecté : Excel en français (Québec) exporte les CSV avec
 * des points-virgules, la plupart des autres outils avec des virgules.
 */

export type CsvTable = { headers: string[]; rows: Record<string, string>[] };

/** Devine le séparateur d'après la première ligne (hors guillemets). */
export function detectDelimiter(text: string): ',' | ';' | '\t' {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch in counts) counts[ch as keyof typeof counts]++;
  }
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

/** Découpe un texte CSV en lignes de champs. */
export function parseCsvRecords(input: string, delimiter = detectDelimiter(input)): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  const endField = () => {
    record.push(field);
    field = '';
  };
  const endRecord = () => {
    endField();
    // Ignore les lignes entièrement vides.
    if (record.some((v) => v.trim() !== '')) records.push(record);
    record = [];
  };

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        field += ch;
      }
      i++;
      continue;
    }
    if (ch === '"' && field.trim() === '') {
      field = '';
      inQuotes = true;
    } else if (ch === delimiter) {
      endField();
    } else if (ch === '\r' || ch === '\n') {
      endRecord();
      if (ch === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += ch;
    }
    i++;
  }
  if (field !== '' || record.length > 0) endRecord();
  return records;
}

/** Transforme un CSV en tableau d'objets indexés par les en-têtes de la première ligne. */
export function parseCsv(text: string): CsvTable {
  const [headerRow, ...dataRows] = parseCsvRecords(text);
  if (!headerRow) return { headers: [], rows: [] };
  const headers = uniqueHeaders(headerRow.map((h) => h.trim()));
  const rows = dataRows.map((values) => Object.fromEntries(headers.map((h, i) => [h, (values[i] ?? '').trim()])));
  return { headers, rows };
}

/** En-têtes vides ou en double : « Colonne 3 », « Nom (2) »… pour ne perdre aucune donnée. */
export function uniqueHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw, i) => {
    const base = raw || `Colonne ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
}

/**
 * Montant écrit à la québécoise ou à l'anglaise : « 1 234,50 $ », « 1,234.50 », « 2500 ».
 * Retourne NaN si le texte n'est pas un montant.
 */
export function parseAmount(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return NaN;
  let s = value.replace(/[\s  $]|CAD/gi, '');
  if (s === '') return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // La virgule est décimale si elle est suivie d'au plus 2 chiffres (« 1234,5 », « 1.234,50 »).
    s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else {
    s = s.replace(/,/g, '');
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
