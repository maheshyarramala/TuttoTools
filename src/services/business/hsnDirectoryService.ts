export interface HsnSacRecord {
  code: string;
  description: string;
  type: 'HSN' | 'SAC';
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const text = (value: unknown) =>
  value === null || value === undefined
    ? ''
    : typeof value === 'number' && Number.isFinite(value)
      ? String(Math.trunc(value))
      : String(value).trim();

export async function parseHsnDirectory(file: File): Promise<HsnSacRecord[]> {
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Choose an HSN/SAC workbook smaller than 12 MB.');
  }

  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), {
    type: 'array',
    cellText: true,
    cellDates: false,
  });

  const found = new Map<string, HsnSacRecord>();
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    if (!rows.length) continue;

    const headers = Object.keys(rows[0] ?? {});
    const codeKey =
      headers.find((h) =>
        /\b(hsn|sac)\b.*\b(code|number|no)\b|\b(code|number|no)\b.*\b(hsn|sac)\b/.test(
          normalize(h),
        ),
      ) ??
      headers.find((h) => /^(hsn|sac|code|hsn code|sac code)$/.test(normalize(h))) ??
      headers[0];

    const descKey =
      headers.find((h) =>
        /description|commodity|particulars|product name|service name/.test(normalize(h)),
      ) ?? headers[1];

    if (!codeKey || !descKey) continue;

    const sheetType: 'HSN' | 'SAC' = /sac|service/i.test(sheetName) ? 'SAC' : 'HSN';
    for (const row of rows) {
      const code = text(row[codeKey]).replace(/\.0$/, '').replace(/\s/g, '');
      const description = text(row[descKey]).replace(/\s+/g, ' ');
      if (!/^\d{2,8}$/.test(code) || !description) continue;
      const type = sheetType === 'SAC' ? 'SAC' : 'HSN';
      found.set(`${type}:${code}`, { code, description, type });
    }
  }

  if (!found.size) {
    throw new Error(
      'No HSN/SAC rows were recognized. Import the GST Portal workbook with code and description columns.',
    );
  }
  return [...found.values()];
}

export function searchHsnDirectory(
  records: HsnSacRecord[],
  query: string,
  type: 'all' | 'HSN' | 'SAC' = 'all',
  limit = 100,
): HsnSacRecord[] {
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];
  return records
    .filter(
      (row) =>
        (type === 'all' || row.type === type) &&
        (row.code.includes(term) || row.description.toLowerCase().includes(term)),
    )
    .slice(0, Math.max(1, Math.min(250, limit)));
}
