/**
 * Store del IPC online (data/ipc-online), separado del store INDEC:
 *   gba.json         IpcOnlineData (copia normalizada del CSV, todas las columnas)
 *   revisions.jsonl  cambios de valores ya publicados (append-only)
 *   status.json      resultado del último intento (también si falló)
 * Solo servidor / CLI (usa node:fs).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeJsonAtomic } from '../core/store';
import { parseIpcOnlineCsv, type IpcOnlineData } from './data';

export function ipcOnlineStoreDir(): string { return path.resolve(process.env.IPC_ONLINE_STORE_DIR || 'data/ipc-online'); }

/** Carpeta donde el pipeline del IPC online deja los CSV (configurable con IPC_ONLINE_DIR en .env). */
export function ipcOnlineSourceDir(): string {
  return process.env.IPC_ONLINE_DIR || path.join(os.homedir(), 'OneDrive - Consultatio Asset Management FCI', 'Documentos', 'GitHub', 'IPC online', 'data', 'indice');
}
export const IPC_ONLINE_FILE = 'serie_diaria_gba.csv';

export interface IpcOnlineStatus { lastAttemptAt: string; ok: boolean; error?: string; lastSuccessAt: string | null; lastDate: string | null }
export interface IpcOnlineRevision { code: string; date: string; oldValue: number | null; newValue: number | null; detectedAt: string }

function readJson<T>(file: string): T | null {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
}

export function readIpcOnline(dir = ipcOnlineStoreDir()): IpcOnlineData | null { return readJson<IpcOnlineData>(path.join(dir, 'gba.json')); }
export function readIpcOnlineStatus(dir = ipcOnlineStoreDir()): IpcOnlineStatus | null { return readJson<IpcOnlineStatus>(path.join(dir, 'status.json')); }

/** Lectura para el dashboard: nunca lanza. */
export function readIpcOnlineSafe(dir = ipcOnlineStoreDir()): { data: IpcOnlineData | null; status: IpcOnlineStatus | null } {
  let data: IpcOnlineData | null = null, status: IpcOnlineStatus | null = null;
  try { data = readIpcOnline(dir); } catch { data = null; }
  try { status = readIpcOnlineStatus(dir); } catch { status = null; }
  return { data, status };
}

export function diffIpcOnline(old: IpcOnlineData | null, next: IpcOnlineData, detectedAt: string): IpcOnlineRevision[] {
  if (!old) return [];
  const out: IpcOnlineRevision[] = [];
  const newIdx = new Map(next.dates.map((d, i) => [d, i]));
  for (const oc of old.columns) {
    const nc = next.columns.find((c) => c.code === oc.code);
    old.dates.forEach((date, i) => {
      const ov = oc.values[i] ?? null;
      const j = newIdx.get(date);
      const nv = nc && j !== undefined ? nc.values[j] ?? null : null;
      if (ov !== nv) out.push({ code: oc.code, date, oldValue: ov, newValue: nv, detectedAt });
    });
  }
  return out;
}

export interface RefreshResult { ok: boolean; message: string; lastDate: string | null; newDates: number; revisions: number }

/**
 * Lee el CSV, valida y reemplaza el store. Ante cualquier problema conserva los datos anteriores.
 * Se rechaza un CSV que retrocede (último día anterior al almacenado) o que perdió historia.
 */
export function refreshIpcOnline(opts: { sourceFile?: string; dir?: string; now?: () => Date } = {}): RefreshResult {
  const dir = opts.dir ?? ipcOnlineStoreDir();
  const file = opts.sourceFile ?? path.join(ipcOnlineSourceDir(), IPC_ONLINE_FILE);
  const now = (opts.now ?? (() => new Date()))().toISOString();
  const old = readIpcOnline(dir);
  const prevStatus = readIpcOnlineStatus(dir);
  const fail = (message: string): RefreshResult => {
    writeJsonAtomic(path.join(dir, 'status.json'), { lastAttemptAt: now, ok: false, error: message, lastSuccessAt: prevStatus?.lastSuccessAt ?? null, lastDate: old?.dates.at(-1) ?? null } satisfies IpcOnlineStatus);
    return { ok: false, message, lastDate: old?.dates.at(-1) ?? null, newDates: 0, revisions: 0 };
  };
  let text: string, mtime: Date;
  try { text = fs.readFileSync(file, 'utf8'); mtime = fs.statSync(file).mtime; }
  catch (e) { return fail(`no se pudo leer ${path.basename(file)}: ${(e as NodeJS.ErrnoException).code ?? (e as Error).message}`); }
  let parsed;
  try { parsed = parseIpcOnlineCsv(text); }
  catch (e) { return fail(`formato inválido en ${path.basename(file)}: ${(e as Error).message}`); }
  const lastDate = parsed.dates.at(-1)!;
  if (old) {
    const oldLast = old.dates.at(-1)!;
    if (lastDate < oldLast) return fail(`el CSV termina el ${lastDate}, antes que lo almacenado (${oldLast}); se conservan los datos anteriores`);
    if (parsed.dates.length < old.dates.length * 0.9) return fail(`el CSV trae ${parsed.dates.length} días y el store ${old.dates.length}; se rechaza para no perder historia`);
  }
  const data: IpcOnlineData = { schemaVersion: 1, region: 'GBA', sourceFile: path.basename(file), sourceModifiedAt: mtime.toISOString(), retrievedAt: now, ...parsed };
  const revisions = diffIpcOnline(old, data, now);
  writeJsonAtomic(path.join(dir, 'gba.json'), data);
  if (revisions.length) fs.appendFileSync(path.join(dir, 'revisions.jsonl'), revisions.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  writeJsonAtomic(path.join(dir, 'status.json'), { lastAttemptAt: now, ok: true, lastSuccessAt: now, lastDate } satisfies IpcOnlineStatus);
  const newDates = old ? parsed.dates.filter((d) => d > old.dates.at(-1)!).length : parsed.dates.length;
  return { ok: true, message: `${parsed.dates.length} días (${parsed.dates[0]} a ${lastDate}), ${parsed.columns.length} columnas`, lastDate, newDates, revisions: revisions.length };
}
