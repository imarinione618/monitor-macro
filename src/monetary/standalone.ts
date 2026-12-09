/**
 * Actualización de una serie de fuente propia (fuera de la API BCRA v4) dentro de data/monetary:
 * caución A3, ITCRM (planilla BCRA) y CCL (ArgentinaDatos).
 *
 * Descarga completa en cada corrida y registro de revisiones contra la versión anterior.
 * Ante falla, o si se pierde más del 20% de las observaciones, conserva el último conjunto
 * válido y lo marca como dato anterior (stale).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { writeJsonAtomic } from '../core/store';
import { acquireLock } from '../ingest/lock';
import { monetaryStoreDir, readMonetaryManifest, readMonetarySeries, writeMonetarySeries } from './store';
import type { MonetaryDef, MonetaryManifest, MonetaryObservation } from './types';
import type { MonetaryRevision } from './refresh';

export interface StandaloneRefreshOptions {
  dir?: string;
  now?: () => Date;
  log?: (message: string) => void;
}

export async function refreshStandaloneSeries(
  def: MonetaryDef,
  label: string,
  download: (today: string) => Promise<MonetaryObservation[]>,
  options: StandaloneRefreshOptions = {},
): Promise<{ ok: boolean; runId: string; revisions: number; error?: string }> {
  const dir = options.dir ?? monetaryStoreDir();
  const now = (options.now ?? (() => new Date()))();
  const timestamp = now.toISOString();
  const today = timestamp.slice(0, 10);
  const runId = `${timestamp}-${crypto.randomBytes(4).toString('hex')}`;
  const log = options.log ?? console.log;
  const release = acquireLock(path.join(dir, '.lock'), { runId });
  try {
    const manifest: MonetaryManifest = readMonetaryManifest(dir) ?? { schemaVersion: 1, updatedAt: null, lastAttemptAt: timestamp, lastFullAt: null, series: {} };
    manifest.lastAttemptAt = timestamp;
    const previous = readMonetarySeries(def.id, dir);
    let ok = false;
    let error: string | undefined;
    let revisions: MonetaryRevision[] = [];
    try {
      const incoming = await download(today);
      if (!incoming.some(o => o.value !== null)) throw new Error(`Serie ${def.shortName} vacía o sin valores válidos`);
      const previousValid = previous?.observations.filter(o => o.value !== null).length ?? 0;
      if (previousValid && incoming.filter(o => o.value !== null).length < previousValid * 0.8) throw new Error('Pérdida de más del 20% de observaciones; se conserva la versión anterior');
      const oldMap = new Map(previous?.observations.map(o => [o.date, o.value]) ?? []);
      const newMap = new Map(incoming.map(o => [o.date, o.value]));
      const lastPrevious = previous?.observations.at(-1)?.date ?? '';
      for (const date of new Set([...oldMap.keys(), ...newMap.keys()])) {
        if (!oldMap.has(date) && date > lastPrevious) continue;
        if (oldMap.has(date) && newMap.has(date) && oldMap.get(date) === newMap.get(date)) continue;
        revisions.push({ id: def.id, date, oldValue: oldMap.get(date) ?? null, newValue: newMap.get(date) ?? null, kind: !newMap.has(date) ? 'removed' : !oldMap.has(date) ? 'added_historical' : 'revised', detectedAt: timestamp, runId });
      }
      writeMonetarySeries({ def: { ...def, firstDate: incoming[0]!.date, lastDate: incoming.at(-1)!.date }, observations: incoming, retrievedAt: timestamp, stale: false }, dir);
      manifest.series[def.id] = { count: incoming.length, firstDate: incoming[0]!.date, lastDate: incoming.at(-1)!.date, retrievedAt: timestamp, stale: false };
      manifest.updatedAt = timestamp;
      ok = true;
      log(`${label} · ${def.shortName}: ${incoming.length} observaciones${revisions.length ? `; ${revisions.length} revisiones` : ''}`);
    } catch (caught) {
      revisions = [];
      error = caught instanceof Error ? caught.message : String(caught);
      if (previous) writeMonetarySeries({ ...previous, stale: true, error }, dir);
      manifest.series[def.id] = { count: previous?.observations.length ?? 0, firstDate: previous?.observations[0]?.date ?? null, lastDate: previous?.observations.at(-1)?.date ?? null, retrievedAt: previous?.retrievedAt ?? '', stale: true, error };
      log(`${label} · ${def.shortName}: ${error}; último conjunto válido conservado`);
    }
    writeJsonAtomic(path.join(dir, 'manifest.json'), manifest);
    if (revisions.length) fs.appendFileSync(path.join(dir, 'revisions.jsonl'), revisions.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');
    return { ok, runId, revisions: revisions.length, ...(error ? { error } : {}) };
  } finally { release(); }
}

/** Descarga con reintentos y backoff (500 ms, 1 s, 2 s, 4 s). */
export async function withRetries<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try { return await fn(); }
    catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise(resolve => setTimeout(resolve, Math.min(500 * 2 ** attempt, 4000)));
    }
  }
  throw lastError;
}
