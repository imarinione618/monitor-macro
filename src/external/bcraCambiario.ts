/**
 * API «Indicadores Cambiarios» v1 del BCRA (https://api.bcra.gob.ar/indicadorescambiarios/v1).
 * Documentación: https://www.bcra.gob.ar/documentacion-apis/?fileName=indicadorescambiarios-v1
 *
 * Tres árboles mensuales (un pedido por mes; `periodo` = AAAAMM):
 *  - balance   Balance cambiario (cuenta corriente, capital y financiera, reservas). Millones de USD;
 *              ingresos y egresos brutos en positivo, netos con su signo.
 *  - mercado   Mercado de cambios por concepto (anexo: servicios por tipo, etc.). Millones de USD;
 *              egresos con signo negativo.
 *  - sectores  Mercado de cambios por sector del cliente (sector 0 = total). USD (no millones);
 *              egresos con signo negativo. Se pide solo el concepto 1001 (Bienes: 1002 cobros, 1003 pagos).
 *
 * Meses todavía no publicados: balance y mercado devuelven el árbol con todos los montos en 0;
 * sectores devuelve `[]`. Se toma como último período el último mes con algún monto distinto de 0.
 *
 * Caché local (data/cache/bcra-cambiario, fuera de git): los últimos 24 meses se vuelven a pedir
 * si el caché tiene más de 12 horas (capta revisiones); los anteriores se reutilizan hasta una
 * corrida con --full. Sin caché (primera corrida o CI) se descarga toda la historia (desde 2003).
 *
 * Solo servidor / CLI (usa node:fs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { writeJsonAtomic } from '../core/store';
import type { Observation, Period } from '../core/types';
import { IngestError } from '../ingest/errors';

export const BCRA_CAMBIARIO_BASE_URL = 'https://api.bcra.gob.ar/indicadorescambiarios/v1';
export type BcraCambiarioEndpoint = 'balance' | 'mercado' | 'sectores';
export const BCRA_CAMBIARIO_FIRST_MONTH: Period = '2003-01';

/** Montos de un mes en millones de USD. Clave: "<código>" (balance, mercado) o "<sector>/<código>" (sectores). */
export type MonthValues = Record<string, number>;

const RECENT_MONTHS = 24;
const RECENT_TTL_MS = 12 * 3600_000;
const CONCURRENCY = 4;

export function bcraCambiarioUrl(endpoint: BcraCambiarioEndpoint, period: Period): string {
  const p = period.replace('-', '');
  return endpoint === 'sectores'
    ? `${BCRA_CAMBIARIO_BASE_URL}/sectores?periodo=${p}&codigoConcepto=1001`
    : `${BCRA_CAMBIARIO_BASE_URL}/${endpoint}?periodo=${p}`;
}

function fail(message: string): never {
  throw new IngestError('data', `API Indicadores Cambiarios: ${message}`);
}

interface Node { codigo?: unknown; monto?: unknown; hijos?: unknown; sector?: unknown }

/** Aplana un árbol de la API a código → monto (millones de USD). Estricto: si cambia el formato, falla. */
export function flattenBcraCambiario(endpoint: BcraCambiarioEndpoint, period: Period, body: unknown): MonthValues {
  const expected = period.replace('-', '');
  const out: MonthValues = {};
  const put = (key: string, value: number) => {
    if (key in out && out[key] !== value) fail(`código ${key} repetido con montos distintos en ${period} (${endpoint})`);
    out[key] = value;
  };
  const walk = (node: Node, scale: number, prefix: string) => {
    if (typeof node?.codigo !== 'number' || !Number.isInteger(node.codigo)) fail(`nodo sin código entero en ${period} (${endpoint})`);
    if (typeof node.monto !== 'number' || !Number.isFinite(node.monto)) fail(`monto no numérico en el código ${node.codigo} de ${period} (${endpoint})`);
    put(`${prefix}${node.codigo}`, node.monto * scale);
    if (node.hijos != null) {
      if (!Array.isArray(node.hijos)) fail(`«hijos» no es una lista en el código ${node.codigo} (${endpoint})`);
      for (const h of node.hijos as Node[]) walk(h, scale, prefix);
    }
  };
  if (endpoint === 'sectores') {
    if (!Array.isArray(body)) fail(`la respuesta de sectores no es una lista (${period})`);
    for (const block of body as { periodo?: unknown; Sectores?: unknown }[]) {
      if (block?.periodo !== expected) fail(`sectores devolvió el período ${String(block?.periodo)} al pedir ${expected}`);
      if (!Array.isArray(block.Sectores)) fail(`sectores sin lista «Sectores» en ${period}`);
      for (const node of block.Sectores as Node[]) {
        if (typeof node?.sector !== 'number' || !Number.isInteger(node.sector)) fail(`nodo sin sector en ${period}`);
        walk(node, 1e-6, `${node.sector}/`);
      }
    }
    return out;
  }
  const b = body as { periodo?: unknown; rubros?: unknown };
  if (b?.periodo !== expected) fail(`${endpoint} devolvió el período ${String(b?.periodo)} al pedir ${expected}`);
  if (!Array.isArray(b.rubros)) fail(`${endpoint} sin lista «rubros» en ${period}`);
  for (const node of b.rubros as Node[]) walk(node, 1, '');
  return out;
}

/** Un mes está publicado si tiene algún monto distinto de 0. */
export function isPublished(values: MonthValues): boolean {
  return Object.values(values).some((v) => v !== 0);
}

/**
 * Clave de serie: suma con signo de códigos, p. ej. "1013", "2003+3014", "-1006", "22/1002+29/1002", "-22/1003-29/1003".
 * Si falta algún código en el mes, el valor es null (faltante, nunca 0).
 */
export function parseKey(key: string): { sign: 1 | -1; code: string }[] {
  const terms = [...key.matchAll(/([+-]?)(\d+(?:\/\d+)?)/g)];
  if (!terms.length || terms.map((t) => t[0]).join('') !== key) throw new IngestError('config', `Clave de serie inválida para la API cambiaria: "${key}"`);
  return terms.map((t, i) => {
    if (i > 0 && !t[1]) throw new IngestError('config', `Clave de serie inválida para la API cambiaria: "${key}"`);
    return { sign: t[1] === '-' ? -1 : 1, code: t[2]! };
  });
}

export function evalKey(key: string, values: MonthValues): number | null {
  let total = 0;
  for (const { sign, code } of parseKey(key)) {
    const v = values[code];
    if (v === undefined) return null;
    total += sign * v;
  }
  return total;
}

export function monthsBetween(from: Period, to: Period): Period[] {
  const out: Period[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4)), em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

interface CacheEntry { savedAt: number; period: Period; values: MonthValues }

export interface BcraCambiarioOptions {
  fetch: typeof fetch;
  now: () => Date;
  /** Ignora el caché y vuelve a descargar toda la historia. */
  full?: boolean;
  /** null desactiva el caché (tests). */
  cacheDir?: string | null;
  /** Primer mes a pedir (tests). */
  firstMonth?: Period;
}

export interface BcraCambiarioResult {
  url: string;
  retrievedAt: string;
  lastPeriod: Period;
  series: Record<string, Observation[]>;
  requests: number;
}

async function fetchMonth(endpoint: BcraCambiarioEndpoint, period: Period, fetcher: typeof fetch): Promise<MonthValues> {
  const url = bcraCambiarioUrl(endpoint, period);
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetcher(url, { headers: { Accept: 'application/json', 'Accept-Language': 'es-AR' }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) {
        const kind = res.status === 503 ? 'server' : res.status >= 500 ? 'server' : 'network';
        throw new IngestError(kind, `HTTP ${res.status} en ${url}${res.status === 503 ? ' (servicio en mantenimiento)' : ''}`, { httpStatus: res.status, retryable: res.status >= 500 });
      }
      return flattenBcraCambiario(endpoint, period, await res.json());
    } catch (e) {
      if (e instanceof IngestError && e.kind === 'data') throw e;
      last = e;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  throw last instanceof IngestError ? last : new IngestError('network', `No se pudo consultar ${url}: ${(last as Error)?.message ?? last}`);
}

/** Descarga (con caché) un árbol mensual completo y arma las series pedidas por clave. */
export async function fetchBcraCambiario(endpoint: BcraCambiarioEndpoint, keys: string[], opts: BcraCambiarioOptions): Promise<BcraCambiarioResult> {
  for (const k of keys) parseKey(k);
  const nowDate = opts.now();
  const current: Period = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const months = monthsBetween(opts.firstMonth ?? BCRA_CAMBIARIO_FIRST_MONTH, current);
  const recentFrom = months[Math.max(0, months.length - RECENT_MONTHS)]!;
  const cacheDir = opts.cacheDir === undefined ? path.resolve(process.env.BCRA_CAMBIARIO_CACHE_DIR || 'data/cache/bcra-cambiario') : opts.cacheDir;
  const fileOf = (p: Period) => (cacheDir ? path.join(cacheDir, endpoint, `${p}.json`) : null);

  const values = new Map<Period, MonthValues>();
  let requests = 0;
  const queue = [...months];
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const file = fileOf(p);
      if (file && !opts.full) {
        try {
          const cached = JSON.parse(fs.readFileSync(file, 'utf8')) as CacheEntry;
          const fresh = p < recentFrom || nowDate.getTime() - cached.savedAt < RECENT_TTL_MS;
          if (cached.period === p && fresh) { values.set(p, cached.values); continue; }
        } catch { /* caché ausente o corrupto: se vuelve a consultar */ }
      }
      const v = await fetchMonth(endpoint, p, opts.fetch);
      requests++;
      values.set(p, v);
      if (file) writeJsonAtomic(file, { savedAt: nowDate.getTime(), period: p, values: v } satisfies CacheEntry);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const published = months.filter((p) => isPublished(values.get(p)!));
  if (!published.length) fail(`${endpoint}: ningún mes con datos`);
  const first = published[0]!, lastPeriod = published.at(-1)!;
  const range = months.filter((p) => p >= first && p <= lastPeriod);
  const series: Record<string, Observation[]> = {};
  for (const key of keys) series[key] = range.map((period) => ({ period, value: evalKey(key, values.get(period)!) }));
  return { url: `${BCRA_CAMBIARIO_BASE_URL}/${endpoint}`, retrievedAt: nowDate.toISOString(), lastPeriod, series, requests };
}
