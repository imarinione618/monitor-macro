import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FEEDS } from '../../src/core/feeds';
import { SERIES } from '../../src/core/registry';
import type { ExternalSourceSpec } from '../../src/core/types';
import {
  bcraCambiarioUrl, evalKey, fetchBcraCambiario, flattenBcraCambiario, isPublished, monthsBetween, parseKey,
} from '../../src/external/bcraCambiario';

const REAL = path.resolve('tests/fixtures/real/bcra-cambiario');
const real = (f: string) => JSON.parse(fs.readFileSync(path.join(REAL, f), 'utf8'));
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('API Indicadores Cambiarios (BCRA) — parser', () => {
  it('aplana el árbol del balance (respuesta real de sep-2026) y cierra las identidades publicadas', () => {
    const v = flattenBcraCambiario('balance', '2026-09', real('balance-202609.json'));
    expect(v['1015']).toBeCloseTo(9534.169, 3);
    expect(v['1016']).toBeCloseTo(6216.8062, 4);
    expect(evalKey('1013+2003+3014+4001', v)).toBeCloseTo(v['4002']!, 3);
    expect(evalKey('1015-1016', v)).toBeCloseTo(v['1014']!, 6);
    expect(isPublished(v)).toBe(true);
  });
  it('un mes sin publicar viene con todos los montos en 0', () => {
    const v = flattenBcraCambiario('balance', '2026-11', real('balance-202611-sin-publicar.json'));
    expect(Object.keys(v).length).toBeGreaterThan(40);
    expect(isPublished(v)).toBe(false);
  });
  it('sectores: USD → millones, egresos negativos, sector 0 = total', () => {
    const v = flattenBcraCambiario('sectores', '2026-08', real('sectores-202608-concepto1001-recorte.json'));
    expect(v['0/1002']).toBeCloseTo(8794.9045, 4);
    expect(evalKey('-0/1003', v)).toBeCloseTo(5618.4838, 4);
    expect(evalKey('22/1002+29/1002', v)).toBeCloseTo(118.57, 2);
    expect(flattenBcraCambiario('sectores', '2026-11', [])).toEqual({});
  });
  it('es estricto: período distinto, montos no numéricos o códigos repetidos con montos distintos fallan', () => {
    expect(() => flattenBcraCambiario('balance', '2026-08', real('balance-202609.json'))).toThrow(/período/);
    expect(() => flattenBcraCambiario('balance', '2026-09', { periodo: '202609', rubros: [{ codigo: 1, monto: 'x' }] })).toThrow(/no numérico/);
    expect(() => flattenBcraCambiario('mercado', '2026-09', { periodo: '202609', rubros: [{ codigo: 1, monto: 1, hijos: [{ codigo: 1, monto: 2 }] }] })).toThrow(/repetido/);
    expect(() => flattenBcraCambiario('sectores', '2026-09', { periodo: '202609' })).toThrow();
  });
  it('claves: suma con signo; código faltante → null (nunca 0)', () => {
    expect(parseKey('-22/1003-29/1003')).toEqual([{ sign: -1, code: '22/1003' }, { sign: -1, code: '29/1003' }]);
    expect(() => parseKey('1013x')).toThrow();
    expect(() => parseKey('1013 2003')).toThrow();
    expect(evalKey('1+2', { 1: 5, 2: -1 })).toBe(4);
    expect(evalKey('1+3', { 1: 5 })).toBeNull();
  });
  it('arma URLs y meses', () => {
    expect(bcraCambiarioUrl('sectores', '2026-08')).toBe('https://api.bcra.gob.ar/indicadorescambiarios/v1/sectores?periodo=202608&codigoConcepto=1001');
    expect(bcraCambiarioUrl('balance', '2026-08')).toBe('https://api.bcra.gob.ar/indicadorescambiarios/v1/balance?periodo=202608');
    expect(monthsBetween('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('API Indicadores Cambiarios (BCRA) — descarga con caché', () => {
  const tree = (periodo: string, monto: number) => ({ periodo, rubros: [{ codigo: 1013, monto, hijos: [{ codigo: 1015, monto: monto * 2, hijos: [] }] }] });
  const mockFetch = (values: Record<string, number>, calls: string[]) => (async (url: string) => {
    calls.push(url);
    const p = /periodo=(\d{6})/.exec(url)![1]!;
    return new Response(JSON.stringify(tree(p, values[p] ?? 0)), { status: 200 });
  }) as unknown as typeof fetch;

  it('corta en el último mes publicado y reutiliza el caché de meses viejos', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bcra-camb-')); dirs.push(dir);
    const values: Record<string, number> = {};
    for (const p of monthsBetween('2023-01', '2026-10')) values[p.replace('-', '')] = 100;
    const calls: string[] = [];
    const opts = { fetch: mockFetch(values, calls), now: () => new Date('2026-12-22T15:00:00Z'), cacheDir: dir, firstMonth: '2023-01' };
    const res = await fetchBcraCambiario('balance', ['1013', '1015-1013'], opts);
    expect(res.lastPeriod).toBe('2026-10');
    expect(res.series['1013']!.at(-1)).toEqual({ period: '2026-10', value: 100 });
    expect(res.series['1015-1013']![0]).toEqual({ period: '2023-01', value: 100 });
    expect(calls.length).toBe(48);
    // Segunda corrida 13 h después: solo se vuelven a pedir los últimos 24 meses.
    calls.length = 0;
    values['202611'] = 50;
    const again = await fetchBcraCambiario('balance', ['1013'], { ...opts, now: () => new Date('2026-12-23T04:00:00Z') });
    expect(calls.length).toBe(24);
    expect(again.lastPeriod).toBe('2026-11');
    // --full ignora el caché.
    calls.length = 0;
    await fetchBcraCambiario('balance', ['1013'], { ...opts, full: true });
    expect(calls.length).toBe(48);
  });
  it('falla con un error claro si la API responde error o no hay ningún mes con datos', async () => {
    const down = (async () => new Response('{"codigo":"503","mensaje":"mantenimiento"}', { status: 503 })) as unknown as typeof fetch;
    await expect(fetchBcraCambiario('balance', ['1013'], { fetch: down, now: () => new Date('2026-02-01T00:00:00Z'), cacheDir: null, firstMonth: '2026-01' })).rejects.toThrow(/503/);
    await expect(fetchBcraCambiario('balance', ['1013'], { fetch: mockFetch({}, []), now: () => new Date('2026-02-01T00:00:00Z'), cacheDir: null, firstMonth: '2026-01' })).rejects.toThrow(/ningún mes/);
  }, 20_000);
});

describe('registro cambiario ↔ API', () => {
  it('todas las series cambiarias usan feeds de la API con claves válidas', () => {
    const defs = SERIES.filter((s) => s.topic === 'cambiario');
    expect(defs.length).toBe(127);
    for (const s of defs) {
      const src = s.source as ExternalSourceSpec;
      expect(FEEDS[src.feed]?.kind, s.id).toBe('bcra_cambiario');
      expect(() => parseKey(src.key), s.id).not.toThrow();
    }
  });
});
