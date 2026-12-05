export interface LocaleCsvOptions {
  targetLocale?: Record<string, unknown>;
}

const METADATA_KEYS = new Set(['status', 'TODO_REVIEW', 'reviewed_by', 'reviewed_at']);

export function flattenTranslations(
  obj: Record<string, unknown>,
  prefix = '',
): Array<{ key: string; value: string }> {
  const rows: Array<{ key: string; value: string }> = [];
  for (const [k, v] of Object.entries(obj)) {
    if (prefix === '' && METADATA_KEYS.has(k)) {
      continue;
    }
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      rows.push({ key: fullKey, value: v });
    } else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      rows.push(...flattenTranslations(v as Record<string, unknown>, fullKey));
    }
  }
  return rows;
}

function setNestedValue(target: Record<string, unknown>, dottedKey: string, value: string): void {
  const parts = dottedKey.split('.');
  let current: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!part) continue;
    const existing = current[part];
    if (typeof existing !== 'object' || existing === null || Array.isArray(existing)) {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  if (leaf) {
    current[leaf] = value;
  }
}

function escapeCsvCell(cell: string): string {
  if (/[",\r\n]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function parseCsvRows(csvText: string): string[][] {
  const text = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i++;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

export function exportLocaleCsv(
  enLocale: Record<string, unknown>,
  options: LocaleCsvOptions = {},
): string {
  const target = options.targetLocale ?? {};
  const status = typeof target['status'] === 'string' ? target['status'] : 'draft';
  const reviewedBy = typeof target['reviewed_by'] === 'string' ? target['reviewed_by'] : '';
  const reviewedAt = typeof target['reviewed_at'] === 'string' ? target['reviewed_at'] : '';

  const targetFlat = new Map(flattenTranslations(target).map((r) => [r.key, r.value]));
  const enRows = flattenTranslations(enLocale);

  const header = ['key', 'en', 'translation', 'status', 'reviewed_by', 'reviewed_at'];
  const lines = [header.join(',')];

  for (const { key, value } of enRows) {
    const translation = targetFlat.get(key) ?? '';
    lines.push(
      [key, value, translation, status, reviewedBy, reviewedAt].map(escapeCsvCell).join(','),
    );
  }

  return `${lines.join('\n')}\n`;
}

export function importLocaleCsv(csvText: string): Record<string, unknown> {
  const rows = parseCsvRows(csvText).filter((r) => r.some((cell) => cell.trim().length > 0));
  if (rows.length < 2) {
    throw new Error('CSV must contain a header row and at least one translation row');
  }

  const header = rows[0]!;
  const keyIdx = header.indexOf('key');
  const translationIdx = header.indexOf('translation');
  const statusIdx = header.indexOf('status');
  const reviewedByIdx = header.indexOf('reviewed_by');
  const reviewedAtIdx = header.indexOf('reviewed_at');

  if (keyIdx === -1 || translationIdx === -1) {
    throw new Error('CSV header must include "key" and "translation" columns');
  }

  let status: 'draft' | 'reviewed' = 'draft';
  let reviewedBy = '';
  let reviewedAt = '';

  const result: Record<string, unknown> = {
    status: 'draft',
    TODO_REVIEW: true,
  };

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]!;
    const key = row[keyIdx]?.trim() ?? '';
    const translation = row[translationIdx] ?? '';
    const rowStatus = statusIdx !== -1 ? (row[statusIdx]?.trim() ?? '') : '';
    const rowReviewedBy = reviewedByIdx !== -1 ? (row[reviewedByIdx]?.trim() ?? '') : '';
    const rowReviewedAt = reviewedAtIdx !== -1 ? (row[reviewedAtIdx]?.trim() ?? '') : '';

    if (rowStatus === 'reviewed') {
      status = 'reviewed';
    }
    if (rowReviewedBy) reviewedBy = rowReviewedBy;
    if (rowReviewedAt) reviewedAt = rowReviewedAt;

    if (key && translation.length > 0) {
      setNestedValue(result, key, translation);
    }
  }

  if (status === 'reviewed' && reviewedBy && reviewedAt) {
    result['status'] = 'reviewed';
    result['TODO_REVIEW'] = false;
    result['reviewed_by'] = reviewedBy;
    result['reviewed_at'] = reviewedAt;
  }

  return result;
}
