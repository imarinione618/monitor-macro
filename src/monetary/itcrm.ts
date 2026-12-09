/**
 * Índice de tipo de cambio real multilateral (ITCRM) diario del BCRA.
 * No está en la API v4: se descarga la planilla pública ITCRMSerie.xlsx (sin credenciales) y se
 * lee la hoja «ITCRM y bilaterales» (fila de título «Índices con base 17-12-15=100», encabezado
 * «Período | ITCRM | ITCRB Brasil | …», una fila por día del calendario).
 *
 * Solo servidor/CLI.
 */
import { excelSerialToDate, readXlsx, type XlsxWorkbook } from '../external/xlsx';
import { validDate } from './client';
import { ITCRM_BASE_TEXT, ITCRM_DEF, ITCRM_SHEET, ITCRM_URL } from './fxDefs';
import { refreshStandaloneSeries, withRetries, type StandaloneRefreshOptions } from './standalone';
import type { MonetaryObservation } from './types';

const MAX_XLSX_BYTES = 30 * 1024 * 1024;
const norm = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Lee la columna ITCRM de la hoja diaria. Valida título, encabezado, fechas y base (17/12/2015 ≈ 100). */
export function parseItcrm(wb: XlsxWorkbook): MonetaryObservation[] {
  if (!wb.sheetNames.includes(ITCRM_SHEET)) throw new Error(`ITCRM: falta la hoja «${ITCRM_SHEET}»`);
  const sheet = wb.sheet(ITCRM_SHEET);
  let header = 0;
  let baseOk = false;
  for (let r = 1; r <= Math.min(15, sheet.maxRow); r++) {
    if (norm(sheet.value(r, 1)) === ITCRM_BASE_TEXT) baseOk = true;
    if (norm(sheet.value(r, 1)) === 'Período') { header = r; break; }
  }
  if (!baseOk) throw new Error(`ITCRM: no se encontró el título «${ITCRM_BASE_TEXT}» (¿cambió la base?)`);
  if (!header) throw new Error('ITCRM: no se encontró el encabezado «Período»');
  let col = 0;
  for (let c = 2; c <= sheet.maxCol; c++) if (norm(sheet.value(header, c)) === 'ITCRM') { col = c; break; }
  if (!col) throw new Error('ITCRM: no se encontró la columna «ITCRM»');

  const out: MonetaryObservation[] = [];
  for (let r = header + 1; r <= sheet.maxRow; r++) {
    const rawDate = sheet.value(r, 1);
    if (rawDate === null) break; // fin de la tabla (siguen notas al pie)
    if (typeof rawDate !== 'number') {
      if (typeof rawDate === 'string' && /^(nota|fuente|\*)/i.test(rawDate.trim())) break;
      throw new Error(`ITCRM: fecha inválida en la fila ${r}: ${String(rawDate)}`);
    }
    const date = excelSerialToDate(rawDate, wb.date1904).toISOString().slice(0, 10);
    if (!validDate(date)) throw new Error(`ITCRM: fecha inválida en la fila ${r}`);
    if (out.length && date <= out.at(-1)!.date) throw new Error(`ITCRM: fechas fuera de orden o duplicadas (${date})`);
    const raw = sheet.value(r, col);
    if (raw !== null && (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0)) throw new Error(`ITCRM: valor inválido el ${date}`);
    out.push({ date, value: raw });
  }
  if (out.length < 1000) throw new Error(`ITCRM: muy pocas observaciones (${out.length})`);
  const base = out.find(o => o.date === '2015-12-17')?.value;
  if (base == null || Math.abs(base - 100) > 0.5) throw new Error(`ITCRM: el valor del 17/12/2015 no es 100 (${base ?? 'sin dato'})`);
  return out;
}

export interface ItcrmFetchOptions { fetch?: typeof fetch; retries?: number; timeoutMs?: number }

export async function fetchItcrm(options: ItcrmFetchOptions = {}): Promise<MonetaryObservation[]> {
  return withRetries(async () => {
    const response = await (options.fetch ?? fetch)(ITCRM_URL, { signal: AbortSignal.timeout(options.timeoutMs ?? 90_000) });
    if (!response.ok) throw new Error(`BCRA ITCRM HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > MAX_XLSX_BYTES) throw new Error(`BCRA ITCRM: planilla demasiado grande (${bytes.length} bytes)`);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) throw new Error('BCRA ITCRM: la respuesta no es un XLSX (¿página de error?)');
    return parseItcrm(readXlsx(bytes));
  }, options.retries ?? 3);
}

export interface ItcrmRefreshOptions extends StandaloneRefreshOptions { fetch?: () => Promise<MonetaryObservation[]> }

export async function refreshItcrm(options: ItcrmRefreshOptions = {}) {
  return refreshStandaloneSeries(ITCRM_DEF, 'BCRA (planilla)', () => (options.fetch ?? (() => fetchItcrm()))(), options);
}
