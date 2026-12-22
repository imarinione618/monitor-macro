/**
 * IPC online propio (Consultatio Asset Management): índice diario de precios online de alimentos, GBA.
 * Lo genera todos los días (≈12–13 h) el pipeline del repositorio «IPC online» en
 * data/indice/serie_diaria_gba.csv. Solo dashboard: nunca va a Google Sheets.
 *
 * Formato del CSV: primera columna `date` (AAAA-MM-DD), luego una columna por índice con
 * encabezado «<código COICOP> <nombre>» (p. ej. «01 ALIMENTOS Y BEB. NO ALCOH.», «01.1.1 Pan y cereales»).
 *
 * Sin dependencias de Node: tipos y parser se usan también en el navegador.
 */

export const IPC_ONLINE_DIVISION = '01';
export const IPC_ONLINE_SOURCE = 'IPC online propio (relevamiento diario de precios online)';

export interface IpcOnlineColumn { code: string; name: string; values: (number | null)[] }

export interface IpcOnlineData {
  schemaVersion: 1;
  region: 'GBA';
  /** Nombre del archivo leído (sin ruta local). */
  sourceFile: string;
  /** Última modificación del CSV de origen. */
  sourceModifiedAt: string;
  /** Momento de la lectura. */
  retrievedAt: string;
  dates: string[];
  columns: IpcOnlineColumn[];
}

export class IpcOnlineFormatError extends Error {}

/** Separa una línea CSV con comillas dobles (los encabezados traen comas: «01.1.4 Leche, lácteos y huevos»). */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  if (quoted) throw new IpcOnlineFormatError('comillas sin cerrar en el CSV');
  out.push(cur);
  return out;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Parser estricto: si cambia el formato falla con un mensaje claro (no devuelve datos parciales). */
export function parseIpcOnlineCsv(text: string): { dates: string[]; columns: IpcOnlineColumn[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) throw new IpcOnlineFormatError('CSV vacío');
  const header = splitCsvLine(lines[0]!).map((h) => h.trim());
  if (header[0]?.toLowerCase() !== 'date') throw new IpcOnlineFormatError(`la primera columna debe ser «date» (encabezado: ${header.slice(0, 2).join(',')})`);
  const columns: IpcOnlineColumn[] = header.slice(1).map((h) => {
    const m = /^(\d{2}(?:\.\d+)*)\s+(.+)$/.exec(h);
    if (!m) throw new IpcOnlineFormatError(`encabezado sin código COICOP: «${h}»`);
    return { code: m[1]!, name: m[2]!, values: [] };
  });
  if (new Set(columns.map((c) => c.code)).size !== columns.length) throw new IpcOnlineFormatError('códigos de columna repetidos');
  if (!columns.some((c) => c.code === IPC_ONLINE_DIVISION)) throw new IpcOnlineFormatError(`falta la columna de la división ${IPC_ONLINE_DIVISION} (alimentos y bebidas no alcohólicas)`);
  const dates: string[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (cells.length !== header.length) throw new IpcOnlineFormatError(`fila con ${cells.length} columnas (se esperaban ${header.length}): ${line.slice(0, 60)}`);
    const date = cells[0]!.trim();
    if (!DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw new IpcOnlineFormatError(`fecha inválida: «${date}»`);
    if (dates.length && date <= dates.at(-1)!) throw new IpcOnlineFormatError(`fechas fuera de orden o repetidas: ${dates.at(-1)} → ${date}`);
    dates.push(date);
    columns.forEach((c, i) => {
      const raw = cells[i + 1]!.trim();
      if (raw === '' || /^(nan|null|na)$/i.test(raw)) { c.values.push(null); return; }
      const v = Number(raw);
      if (!Number.isFinite(v) || v <= 0) throw new IpcOnlineFormatError(`valor inválido en ${c.code} ${date}: «${raw}»`);
      c.values.push(v);
    });
  }
  return { dates, columns };
}

/** Serie diaria de una columna (por defecto, la división de alimentos). */
export function ipcOnlineSeries(data: Pick<IpcOnlineData, 'dates' | 'columns'>, code = IPC_ONLINE_DIVISION): { date: string; value: number | null }[] {
  const col = data.columns.find((c) => c.code === code);
  return col ? data.dates.map((date, i) => ({ date, value: col.values[i] ?? null })) : [];
}
