/**
 * Tasa de caución a 1 día de A3 Mercados (índice I.CAUCION).
 * Fuente independiente del BCRA: no se valida contra el catálogo BCRA v4 ni se le asigna un ID BCRA.
 *
 * Endpoint público (sin credenciales) que alimenta el gráfico del sitio de A3:
 *   GET https://ws.matbarofex.com.ar:8999/api/caucion?from=YYYY-MM-DD&to=YYYY-MM-DD&closed_value=1
 *   → [{ date, value, volume, p1, p25, p75, p99, name: 'I.CAUCION', ... }]
 * `value` es la tasa de referencia diaria (TNA, %); la historia comienza el 07/11/2024.
 */
import { validDate } from './client';
export { CAUCION_DEF, CAUCION_FIRST_DATE, CAUCION_URL } from './caucionDef';
import { refreshStandaloneSeries, type StandaloneRefreshOptions } from './standalone';
import { CAUCION_DEF, CAUCION_FIRST_DATE, CAUCION_INDEX_NAME, CAUCION_URL } from './caucionDef';
import type { MonetaryObservation } from './types';

/** Fecha 'YYYY-MM-DD' o 'YYYY-MM-DD HH:MM:SS' → 'YYYY-MM-DD'. Valor no numérico → error (nunca 0). */
export function normalizeCaucion(rows: unknown): MonetaryObservation[] {
  if (!Array.isArray(rows)) throw new Error('Respuesta de caución inesperada (no es un arreglo)');
  const seen = new Map<string, number | null>();
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') throw new Error('Observación de caución inválida');
    const { date, value, name } = raw as { date?: unknown; value?: unknown; name?: unknown };
    if (name !== undefined && name !== CAUCION_INDEX_NAME) throw new Error(`Índice de caución inesperado: ${String(name)}`);
    const day = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(date) ? date.slice(0, 10) : null;
    if (!validDate(day)) throw new Error(`Fecha de caución inválida: ${String(date)}`);
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error(`Valor de caución inválido en ${day}`);
    if (seen.has(day)) throw new Error(`Fecha duplicada de caución: ${day}`);
    seen.set(day, value as number | null);
  }
  return [...seen].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
}

export interface CaucionClientOptions { fetch?: typeof fetch; retries?: number; timeoutMs?: number }

export async function fetchCaucion(from: string, to: string, options: CaucionClientOptions = {}): Promise<MonetaryObservation[]> {
  if (!validDate(from) || !validDate(to) || from > to) throw new Error('Rango de fechas de caución inválido');
  const url = `${CAUCION_URL}?from=${from}&to=${to}&closed_value=1`;
  let lastError: unknown;
  for (let attempt = 0; attempt <= (options.retries ?? 3); attempt++) {
    try {
      const response = await (options.fetch ?? fetch)(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(options.timeoutMs ?? 45_000) });
      const body = await response.text();
      if (!response.ok) throw new Error(/NOINDEX|iframe|Incapsula|Request unsuccessful/i.test(body) ? `A3 HTTP ${response.status}: bloqueado por WAF` : `A3 HTTP ${response.status}`);
      let parsed: unknown;
      try { parsed = JSON.parse(body); } catch { throw new Error('Respuesta de caución no es JSON'); }
      const observations = normalizeCaucion(parsed);
      if (observations.some(o => o.date < from || o.date > to)) throw new Error('A3 devolvió fechas fuera del rango solicitado');
      return observations;
    } catch (error) {
      lastError = error;
      if (attempt < (options.retries ?? 3)) await new Promise(resolve => setTimeout(resolve, Math.min(500 * 2 ** attempt, 4000)));
    }
  }
  throw lastError;
}

export interface CaucionRefreshOptions extends StandaloneRefreshOptions { fetch?: (from: string, to: string) => Promise<MonetaryObservation[]> }

/**
 * Descarga completa en cada corrida (≈2 años de datos hábiles, una sola consulta) y
 * registra revisiones contra la versión anterior. Ante falla conserva el último conjunto válido.
 */
export async function refreshCaucion(options: CaucionRefreshOptions = {}) {
  const download = options.fetch ?? ((from: string, to: string) => fetchCaucion(from, to));
  return refreshStandaloneSeries(CAUCION_DEF, 'A3', today => download(CAUCION_FIRST_DATE, today), options);
}
