import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readXlsx } from '../../src/external/xlsx';
import { cclLagWarning, fetchCclRows, normalizeCcl, parseCclRows, refreshCcl, type CclRawRow } from '../../src/monetary/ccl';
import { MONETARY_CATALOG } from '../../src/monetary/catalog';
import { deriveFxSeries } from '../../src/monetary/fx';
import { A3500_ID, CCL_DEF, CCL_LAG_FROM, ITCRM_DEF } from '../../src/monetary/fxDefs';
import { parseItcrm } from '../../src/monetary/itcrm';
import { readMonetaryManifest, readMonetarySeries, readMonetaryStore } from '../../src/monetary/store';
import type { MonetaryDef, MonetarySeries } from '../../src/monetary/types';
import { buildXlsx, type CellSpec } from '../external/xlsx-writer';

const dirs: string[] = [];
const tmp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'macro-fx-')); dirs.push(dir); return dir; };
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
const quiet = () => {};
const row = (fecha: string, venta: number, compra: number | null = venta - 2): CclRawRow => ({ fecha, compra, venta });

describe('CCL de ArgentinaDatos', () => {
  it('valida la respuesta cruda y ordena por fecha', () => {
    expect(parseCclRows([
      { casa: 'contadoconliqui', compra: 1748, venta: 1751.3, fecha: '2026-11-28' },
      { casa: 'contadoconliqui', compra: 1765.6, venta: 1767.9, fecha: '2026-11-26' },
    ]).map(r => r.fecha)).toEqual(['2026-11-26', '2026-11-28']);
  });
  it.each([
    [{ error: 'x' }],
    [[{ casa: 'blue', compra: 1, venta: 1, fecha: '2026-01-02' }]],
    [[{ casa: 'contadoconliqui', compra: 1, venta: '1', fecha: '2026-01-02' }]],
    [[{ casa: 'contadoconliqui', compra: 1, venta: 0, fecha: '2026-01-02' }]],
    [[{ casa: 'contadoconliqui', compra: 1, venta: 1, fecha: '2026-02-30' }]],
    [[{ casa: 'contadoconliqui', compra: 1, venta: 1, fecha: '2026-01-02' }, { casa: 'contadoconliqui', compra: 1, venta: 2, fecha: '2026-01-02' }]],
  ])('rechaza respuestas inválidas (%j)', body => { expect(() => parseCclRows(body)).toThrow(); });

  it('antes del desfase: descarta fines de semana y repeticiones exactas (feriados), sin arrastrar', () => {
    const rows = [
      row('2026-08-27', 1602.1), row('2026-08-28', 1603.8), row('2026-08-29', 1603.8), row('2026-08-30', 1603.8),
      row('2026-08-31', 1598.3), row('2026-09-01', 1603.8), // mismo valor que el viernes, pero no es repetición del día previo
    ];
    expect(normalizeCcl(rows)).toEqual([
      { date: '2026-08-27', value: 1602.1 }, { date: '2026-08-28', value: 1603.8 }, { date: '2026-08-31', value: 1598.3 }, { date: '2026-09-01', value: 1603.8 },
    ]);
  });

  it(`desde ${CCL_LAG_FROM}: asigna cada cotización al día anterior (sábado → viernes)`, () => {
    // Secuencia real de ArgentinaDatos (noviembre de 2026): el sábado trae el cierre del viernes.
    const rows = [
      row('2026-11-24', 1748.2), row('2026-11-25', 1797.1), row('2026-11-26', 1767.9), row('2026-11-27', 1767.9),
      row('2026-11-28', 1751.3), row('2026-11-29', 1751.3), row('2026-11-30', 1751.3), row('2026-12-01', 1752.6),
    ];
    expect(normalizeCcl(rows)).toEqual([
      { date: '2026-11-23', value: 1748.2 }, { date: '2026-11-24', value: 1797.1 }, { date: '2026-11-25', value: 1767.9 },
      // 27/11 (jueves 26 en origen) repite el día previo: sin dato, no se arrastra.
      { date: '2026-11-27', value: 1751.3 }, { date: '2026-11-30', value: 1752.6 },
    ]);
  });

  it('avisa si los sábados dejan de traer cotizaciones nuevas (la fuente pudo corregir el desfase)', () => {
    const shifted: CclRawRow[] = [];
    const flat: CclRawRow[] = [];
    let v = 1600;
    for (let t = Date.parse('2026-10-01T00:00:00Z'); t <= Date.parse('2026-12-09T00:00:00Z'); t += 86_400_000) {
      const d = new Date(t); const fecha = d.toISOString().slice(0, 10); const dow = d.getUTCDay();
      if (dow >= 2 && dow <= 6) v += 1; // desfasado: cambia de martes a sábado
      shifted.push(row(fecha, v));
      flat.push(row(fecha, dow >= 1 && dow <= 5 ? 1600 + t / 1e9 : flat.at(-1)?.venta ?? 1600));
    }
    expect(cclLagWarning(shifted)).toBeNull();
    expect(cclLagWarning(flat)).toMatch(/revisar/);
  });

  it('descarga de la API pública y conserva datos ante falla', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ casa: 'contadoconliqui', compra: 1, venta: 2, fecha: '2026-01-02' }])));
    expect(await fetchCclRows({ fetch: fetcher, retries: 0 })).toEqual([{ fecha: '2026-01-02', compra: 1, venta: 2 }]);
    expect(fetcher.mock.calls[0]![0]).toBe('https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui');

    const dir = tmp();
    const now = () => new Date('2026-12-09T15:00:00Z');
    expect((await refreshCcl({ dir, now, log: quiet, fetch: async () => [row('2026-08-27', 1602.1), row('2026-08-28', 1603.8)] })).ok).toBe(true);
    expect(readMonetaryManifest(dir)?.series[CCL_DEF.id]?.lastDate).toBe('2026-08-28');
    const failed = await refreshCcl({ dir, now, log: quiet, fetch: async () => { throw new Error('ArgentinaDatos HTTP 500'); } });
    expect(failed.ok).toBe(false);
    expect(readMonetarySeries(CCL_DEF.id, dir)).toMatchObject({ stale: true });
    expect(readMonetaryStore(dir).series.find(s => s.def.id === CCL_DEF.id)?.def.provider).toBe('ArgentinaDatos');
  });
});

describe('ITCRM (planilla del BCRA)', () => {
  const workbook = (opts: { base?: string; header?: string; at100?: number } = {}) => {
    const rows: CellSpec[][] = [[null], [opts.base ?? 'Índices con base 17-12-15=100'], ['Período', opts.header ?? 'ITCRM ', 'ITCRB Brasil']];
    const start = Date.parse('2013-01-01T00:00:00Z');
    for (let i = 0; i < 1200; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      rows.push([{ date }, date === '2015-12-17' ? opts.at100 ?? 100 : 90 + i / 100, 120]);
    }
    rows.push([null], ['Nota: Datos provisorios sujetos a revisión. ']);
    return readXlsx(buildXlsx([{ name: 'ITCRM y bilaterales', rows }, { name: 'Ponderadores', rows: [['En porcentaje']] }]));
  };

  it('lee la columna ITCRM diaria con todas las fechas del calendario', () => {
    const obs = parseItcrm(workbook());
    expect(obs).toHaveLength(1200);
    expect(obs[0]).toEqual({ date: '2013-01-01', value: 90 });
    expect(obs.find(o => o.date === '2015-12-17')?.value).toBe(100);
    expect(obs.at(-1)?.date).toBe('2016-04-14');
  });
  it('rechaza cambios de base, de encabezado o una base que no da 100', () => {
    expect(() => parseItcrm(workbook({ base: 'Índices con base 2020=100' }))).toThrow(/base/);
    expect(() => parseItcrm(workbook({ header: 'ITCRM nuevo' }))).toThrow(/columna/);
    expect(() => parseItcrm(workbook({ at100: 97 }))).toThrow(/17\/12\/2015/);
  });
});

describe('derivadas cambiarias', () => {
  const def = (id: string): MonetaryDef => id === A3500_ID ? MONETARY_CATALOG.find(d => d.id === A3500_ID)! : id === CCL_DEF.id ? CCL_DEF : ITCRM_DEF;
  const make = (id: string, rows: [string, number | null][], stale = false): MonetarySeries => ({ def: def(id), observations: rows.map(([date, value]) => ({ date, value })), retrievedAt: '2026-12-09T15:00:00Z', stale });

  const series = [
    make(A3500_ID, [['2026-10-15', 1500], ['2026-10-16', 1510], ['2026-10-19', 1520]]),
    make(CCL_DEF.id, [['2026-10-15', 1650], ['2026-10-16', 1661], ['2026-10-20', 1700]]),
    // El ITCRM incluye fines de semana; su último dato (18/10, domingo) no tiene A3500.
    make(ITCRM_DEF.id, [['2026-10-14', 80], ['2026-10-15', 90], ['2026-10-16', 100], ['2026-10-17', 100], ['2026-10-18', 101]]),
  ];

  it('brecha = CCL / A3500 − 1 solo con cotizaciones del mismo día', () => {
    const { brecha } = deriveFxSeries(series);
    expect(brecha?.observations.map(o => o.date)).toEqual(['2026-10-15', '2026-10-16']);
    expect(brecha?.observations[0]?.value).toBeCloseTo(10, 10);
    expect(brecha?.observations[1]?.value).toBeCloseTo(10, 10);
    expect(brecha?.def).toMatchObject({ unit: '%', kind: 'rate', group: 'fx', sourceProviders: ['BCRA', 'ArgentinaDatos'] });
  });

  it('TCRM a precios de hoy: ancla = último ITCRM con A3500; en la ancla coincide con A3500 y CCL', () => {
    const { tcrmOficial, tcrmCcl, anchor } = deriveFxSeries(series);
    expect(anchor).toBe('2026-10-16');
    expect(tcrmOficial?.def.unit).toBe('ARS por USD a precios del 16/10/2026');
    const oficial = new Map(tcrmOficial!.observations.map(o => [o.date, o.value]));
    expect(oficial.get('2026-10-16')).toBeCloseTo(1510, 10);
    expect(oficial.get('2026-10-15')).toBeCloseTo(1510 * 0.9, 10);
    expect(oficial.get('2026-10-14')).toBeCloseTo(1510 * 0.8, 10); // fechas del ITCRM sin A3500 también
    expect(oficial.get('2026-10-18')).toBeCloseTo(1510 * 1.01, 10);
    // Base CCL: ITCRM recalculado con el CCL (× CCL/A3500 del mismo día), solo con los tres datos.
    expect(tcrmCcl?.observations.map(o => o.date)).toEqual(['2026-10-15', '2026-10-16']);
    expect(tcrmCcl?.observations[1]?.value).toBeCloseTo(1661, 10);
    expect(tcrmCcl?.observations[0]?.value).toBeCloseTo(1510 * 0.9 * 1650 / 1500, 10);
  });

  it('sin ITCRM o sin A3500 no hay ancla; faltantes no se tratan como cero', () => {
    expect(deriveFxSeries([series[0]!, series[1]!])).toMatchObject({ tcrmOficial: null, tcrmCcl: null, anchor: null });
    const withNull = [make(A3500_ID, [['2026-10-15', null], ['2026-10-16', 1510]]), series[1]!, series[2]!];
    expect(deriveFxSeries(withNull).brecha?.observations.map(o => o.date)).toEqual(['2026-10-16']);
  });

  it('marca como datos anteriores si algún componente lo está', () => {
    const stale = [make(A3500_ID, [['2026-10-16', 1510]]), make(CCL_DEF.id, [['2026-10-16', 1661]], true), series[2]!];
    expect(deriveFxSeries(stale).brecha?.stale).toBe(true);
    expect(deriveFxSeries(stale).tcrmOficial?.stale).toBe(false);
  });
});
