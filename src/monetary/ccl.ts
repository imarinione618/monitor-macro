/**
 * Dólar contado con liquidación (CCL) de ArgentinaDatos.
 *   GET https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui
 *   → [{ casa: 'contadoconliqui', compra, venta, fecha: 'YYYY-MM-DD' }, …] (historia completa desde 2013)
 *
 * La fuente publica todos los días del calendario repitiendo la última cotización en fines de
 * semana y feriados, y desde CCL_LAG_FROM fecha cada cotización un día después (ver fxDefs.ts).
 * Normalización (sin completar ni arrastrar valores):
 *   1. se descartan las filas que repiten exactamente compra y venta de la fila anterior (copias
 *      de días sin operaciones);
 *   2. desde CCL_LAG_FROM, cada fila se asigna al día anterior;
 *   3. se descartan sábados y domingos.
 * Se almacena el precio de venta. Solo servidor/CLI.
 */
import { validDate } from './client';
import { CCL_CASA, CCL_DEF, CCL_LAG_FROM, CCL_URL } from './fxDefs';
import { refreshStandaloneSeries, withRetries, type StandaloneRefreshOptions } from './standalone';
import type { MonetaryObservation } from './types';

export interface CclRawRow { fecha: string; compra: number | null; venta: number }

const DAY_MS = 86_400_000;
const shiftDay = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Valida la respuesta cruda de ArgentinaDatos. Valor no numérico → error (nunca 0). */
export function parseCclRows(body: unknown): CclRawRow[] {
  if (!Array.isArray(body)) throw new Error('ArgentinaDatos: respuesta inesperada (no es un arreglo)');
  const seen = new Set<string>();
  const rows = body.map((raw): CclRawRow => {
    if (!raw || typeof raw !== 'object') throw new Error('ArgentinaDatos: fila inválida');
    const { casa, compra, venta, fecha } = raw as Record<string, unknown>;
    if (casa !== CCL_CASA) throw new Error(`ArgentinaDatos: casa inesperada «${String(casa)}»`);
    if (!validDate(fecha)) throw new Error(`ArgentinaDatos: fecha inválida ${String(fecha)}`);
    if (typeof venta !== 'number' || !Number.isFinite(venta) || venta <= 0) throw new Error(`ArgentinaDatos: venta inválida el ${fecha}`);
    if (compra !== null && compra !== undefined && (typeof compra !== 'number' || !Number.isFinite(compra))) throw new Error(`ArgentinaDatos: compra inválida el ${fecha}`);
    if (seen.has(fecha)) throw new Error(`ArgentinaDatos: fecha duplicada ${fecha}`);
    seen.add(fecha);
    return { fecha, compra: (compra as number | null | undefined) ?? null, venta };
  });
  return rows.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function normalizeCcl(rows: CclRawRow[], lagFrom = CCL_LAG_FROM): MonetaryObservation[] {
  const byDate = new Map<string, number>();
  let prev: CclRawRow | undefined;
  for (const row of rows) {
    const repeated = prev !== undefined && prev.venta === row.venta && prev.compra === row.compra;
    prev = row;
    if (repeated) continue;
    const date = row.fecha >= lagFrom ? shiftDay(row.fecha, -1) : row.fecha;
    if ([0, 6].includes(weekday(date))) continue;
    byDate.set(date, row.venta);
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
}

/**
 * Control del desfase: si en las últimas 8 semanas ningún sábado trae una cotización nueva, la
 * fuente probablemente dejó de fechar con un día de retraso y la corrección debe revisarse.
 */
export function cclLagWarning(rows: CclRawRow[], lagFrom = CCL_LAG_FROM): string | null {
  const last = rows.at(-1)?.fecha;
  if (!last || last < lagFrom) return null;
  const from = [shiftDay(last, -56), lagFrom].sort().at(-1)!;
  let saturdays = 0, changed = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]!;
    if (r.fecha < from || weekday(r.fecha) !== 6) continue;
    saturdays++;
    if (r.venta !== rows[i - 1]!.venta) changed++;
  }
  return saturdays >= 4 && changed === 0
    ? `ArgentinaDatos: ningún sábado con cotización nueva desde el ${from}; revisar si sigue el desfase de un día corregido desde el ${lagFrom} (CCL_LAG_FROM)`
    : null;
}

export interface CclFetchOptions { fetch?: typeof fetch; retries?: number; timeoutMs?: number }

export async function fetchCclRows(options: CclFetchOptions = {}): Promise<CclRawRow[]> {
  return withRetries(async () => {
    const response = await (options.fetch ?? fetch)(CCL_URL, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(options.timeoutMs ?? 45_000) });
    if (!response.ok) throw new Error(`ArgentinaDatos HTTP ${response.status}`);
    let body: unknown;
    try { body = JSON.parse(await response.text()); } catch { throw new Error('ArgentinaDatos: la respuesta no es JSON'); }
    return parseCclRows(body);
  }, options.retries ?? 3);
}

export interface CclRefreshOptions extends StandaloneRefreshOptions { fetch?: () => Promise<CclRawRow[]> }

export async function refreshCcl(options: CclRefreshOptions = {}) {
  const log = options.log ?? console.log;
  return refreshStandaloneSeries(CCL_DEF, 'ArgentinaDatos', async () => {
    const rows = await (options.fetch ?? (() => fetchCclRows()))();
    const warning = cclLagWarning(rows);
    if (warning) log(`Aviso: ${warning}`);
    return normalizeCcl(rows);
  }, options);
}
