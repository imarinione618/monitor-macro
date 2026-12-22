import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { movingAverageChange, weeklyAverages, weeklyChange, weekOfMonth, type DailyPoint } from '@/core/transforms';
import { ipcOnlineSeries, parseIpcOnlineCsv, splitCsvLine } from '@/ipconline/data';
import { readIpcOnline, refreshIpcOnline } from '@/ipconline/store';
import { renderSvgString } from '@/web/lib/exportRender';
import { buildIpcOnlineModel, buildIpcOnlineOption, buildIpcOnlineRows, ipcOnlineCsv, visibleIpcOnlineRows } from '@/web/lib/ipcOnlineChart';
import { LIGHT_THEME } from '@/web/lib/palette';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ipc-online-')); dirs.push(d); return d; };

/** Serie diaria sintética: crece 0,1 % por día desde el 1/7/2026 (n días). */
function synthetic(n: number, start = '2026-07-01'): DailyPoint[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => ({ date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10), value: 100 * 1.001 ** i }));
}
const toCsv = (pts: DailyPoint[]) => '\uFEFFdate,01 ALIMENTOS Y BEB. NO ALCOH.,"01.1.4 Leche, lácteos y huevos"\n' + pts.map((p) => `${p.date},${p.value},${p.value}`).join('\n') + '\n';

describe('IPC online — CSV', () => {
  it('respeta comillas en encabezados y lee códigos COICOP', () => {
    expect(splitCsvLine('date,"01.1.4 Leche, lácteos y huevos",x')).toEqual(['date', '01.1.4 Leche, lácteos y huevos', 'x']);
    const out = parseIpcOnlineCsv('\uFEFFdate,01 ALIMENTOS Y BEB. NO ALCOH.,"01.1.4 Leche, lácteos y huevos"\n2026-07-01,99.86,98.46\n2026-07-02,,98.81\n');
    expect(out.dates).toEqual(['2026-07-01', '2026-07-02']);
    expect(out.columns.map((c) => c.code)).toEqual(['01', '01.1.4']);
    expect(out.columns[0]!.values).toEqual([99.86, null]);
  });
  it('es estricto con el formato', () => {
    expect(() => parseIpcOnlineCsv('fecha,01 A\n2026-07-01,1\n')).toThrow(/date/);
    expect(() => parseIpcOnlineCsv('date,01.1.1 Pan\n2026-07-01,1\n')).toThrow(/división 01/);
    expect(() => parseIpcOnlineCsv('date,01 A\n2026-07-02,1\n2026-07-01,1\n')).toThrow(/orden/);
    expect(() => parseIpcOnlineCsv('date,01 A\n2026-07-01,abc\n')).toThrow(/inválido/);
    expect(() => parseIpcOnlineCsv('date,01 A\n2026-07-01,1,2\n')).toThrow(/columnas/);
  });
});

describe('IPC online — transformaciones (réplica del Excel)', () => {
  it('semana del mes: 1–7, 8–14, 15–21, 22–28, 29–fin', () => {
    expect(['2026-09-01', '2026-09-07', '2026-09-08', '2026-09-28', '2026-09-29', '2026-08-31'].map(weekOfMonth)).toEqual([1, 1, 2, 4, 5, 5]);
  });
  it('promedios semanales sin saltear semanas, semana en curso marcada y febrero sin semana 5', () => {
    const pts = synthetic(10, '2027-02-20').filter((p) => p.date !== '2027-02-23');
    const w = weeklyAverages(pts);
    expect(w.map((x) => `${x.month}|${x.week}|${x.days}|${x.complete}`)).toEqual(['2027-02|3|2|true', '2027-02|4|6|true', '2027-03|1|1|false']);
    expect(weeklyChange(w)[1]).toBeCloseTo(w[1]!.avg! / w[0]!.avg! - 1, 12);
  });
  it('media móvil de 30 días: cocientes de promedios por calendario y ventana anterior completa', () => {
    const pts = synthetic(90);
    // Con crecimiento diario constante g, la variación entre promedios de ventanas desplazadas 30 días es (1+g)^30 − 1.
    expect(movingAverageChange(pts, '2026-09-15')).toBeCloseTo(1.001 ** 30 - 1, 10);
    expect(movingAverageChange(pts, '2026-08-28')).toBeNull(); // ventana anterior incompleta (empieza el 29/6)
    expect(movingAverageChange(pts, '2026-08-29')).not.toBeNull(); // primer día con ventana completa
  });
});

describe('IPC online — modelo de los gráficos', () => {
  const pts = synthetic(120);
  const rows = buildIpcOnlineRows(pts, [{ period: '2026-08', value: 1.4 }, { period: '2026-09', value: 2.2 }, { period: '2026-10', value: 1.9 }]);
  it('INDEC m/m solo en la última semana (completa) de cada mes', () => {
    const withIndec = rows.filter((r) => r.indec !== null).map((r) => `${r.month}|${r.week}|${r.indec}`);
    expect(withIndec).toEqual(['2026-08|5|1.4', '2026-09|5|2.2']); // oct: último dato 28/10, la semana 4 no cierra el mes
    expect(rows.at(-1)!.complete).toBe(true);
    expect(buildIpcOnlineRows(synthetic(119), []).at(-1)!.complete).toBe(false);
    expect(rows[0]!.weekly).toBeNull();
    expect(rows[1]!.axisLabel).toBe('S2');
    expect(rows.find((r) => r.week === 1 && r.month === '2026-09')!.axisLabel).toBe('S1\nsep-26');
  });
  it('ventanas: se descartan las semanas iniciales sin cálculo', () => {
    expect(visibleIpcOnlineRows(rows, 'ma30', 'all')[0]!.ma30).not.toBeNull();
    expect(visibleIpcOnlineRows(rows, 'weekly', '13')).toHaveLength(13);
  });
  it('CSV y exportación SVG (12,7 × 7,62 cm) con barras, línea INDEC y fuente', () => {
    const model = buildIpcOnlineModel(visibleIpcOnlineRows(rows, 'ma30', 'all'), 'ma30');
    expect(ipcOnlineCsv(model).split('\r\n')[0]).toContain('INDEC m/m (cierre de mes) [%]');
    const svg = renderSvgString(buildIpcOnlineOption({ model, title: 'Media móvil 30 días, GBA', theme: LIGHT_THEME, exportMode: true }) as never);
    expect(svg).toContain('width="480"');
    expect(svg).toContain('INDEC m/m (cierre de mes)');
    expect(svg).toContain('Fuente: Consultatio Asset Management en base a');
  });
});

describe('IPC online — store', () => {
  it('copia el CSV, registra revisiones y conserva los datos ante un CSV que retrocede o falta', () => {
    const dir = tmp(), src = path.join(tmp(), 'serie_diaria_gba.csv');
    fs.writeFileSync(src, toCsv(synthetic(40)));
    const r1 = refreshIpcOnline({ sourceFile: src, dir });
    expect(r1.ok).toBe(true);
    expect(readIpcOnline(dir)!.dates).toHaveLength(40);
    const pts = synthetic(41);
    pts[5]!.value = 123;
    fs.writeFileSync(src, toCsv(pts));
    const r2 = refreshIpcOnline({ sourceFile: src, dir });
    expect(r2).toMatchObject({ ok: true, newDates: 1, revisions: 2 });
    expect(fs.readFileSync(path.join(dir, 'revisions.jsonl'), 'utf8').trim().split('\n')).toHaveLength(2);
    fs.writeFileSync(src, toCsv(synthetic(20)));
    expect(refreshIpcOnline({ sourceFile: src, dir }).ok).toBe(false);
    expect(refreshIpcOnline({ sourceFile: path.join(dir, 'no-existe.csv'), dir }).ok).toBe(false);
    expect(ipcOnlineSeries(readIpcOnline(dir)!)).toHaveLength(41);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'status.json'), 'utf8'))).toMatchObject({ ok: false, lastDate: '2026-08-10' });
  });
});
