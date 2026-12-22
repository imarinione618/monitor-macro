/**
 * Gráficos del IPC online propio (alimentos y bebidas no alcohólicas, GBA), réplica de la hoja GBA
 * de «Visualización.xlsx» del repositorio IPC online:
 *  - Variación semanal: promedio de la semana del mes / promedio de la semana anterior − 1.
 *  - Media móvil de 30 días: promedio de los últimos 30 días corridos al último día de la semana /
 *    promedio de los 30 anteriores − 1, con la variación m/m del IPC del INDEC (Alimentos y bebidas
 *    no alcohólicas, GBA) en la última semana de cada mes («cierre de mes»).
 * Semanas del mes: días 1–7, 8–14, 15–21, 22–28 y 29–fin. Los cálculos viven en src/core/transforms.ts.
 */
import type { EChartsCoreOption } from 'echarts/core';
import { formatPeriodLong, formatPeriodShort } from '@/core/periods';
import { movingAverageChange, weeklyAverages, weeklyChange, type DailyPoint } from '@/core/transforms';
import type { Period } from '@/core/types';
import { FONT_FAMILY, noteLine } from './chartOptions';
import { CSV_BOM, CSV_SEP, csvNumber } from './csv';
import {
  EXPORT_AXIS_NAME_H, EXPORT_FONT, EXPORT_FONT_FAMILY, EXPORT_LEGEND_H, EXPORT_LEGEND_OVERRIDES, EXPORT_MARKS, EXPORT_PAD,
  exportFooter, exportGrid, exportHeaderHeight, exportTitle, NO_SPLIT_LINE,
} from './exportStyle';
import { formatNumber } from './format';
import { sourceLineFor } from './meta';
import { EXPORT_THEME, type ChartTheme } from './palette';

export type IpcOnlineChartKind = 'weekly' | 'ma30';

export interface IpcOnlineRow {
  month: Period;
  week: number;
  /** Etiqueta del eje: «S1» y, en la primera semana del mes, el mes debajo. */
  axisLabel: string;
  /** Etiqueta larga para tabla, tooltip y CSV: «sep-26 Sem 1». */
  label: string;
  from: string;
  to: string;
  lastDate: string | null;
  days: number;
  complete: boolean;
  /** Variación semanal, en %. */
  weekly: number | null;
  /** Variación de la media móvil de 30 días al último día de la semana, en %. */
  ma30: number | null;
  /** Variación m/m del INDEC (GBA, alimentos), en %, solo en la última semana del mes. */
  indec: number | null;
}

export const IPC_ONLINE_LABELS = {
  weekly: 'IPC online: var. semanal',
  ma30: 'IPC online: media móvil 30 días',
  indec: 'INDEC m/m (cierre de mes)',
} as const;

export const IPC_ONLINE_SOURCES = {
  weekly: sourceLineFor(['relevamiento propio de precios online (IPC online)']),
  ma30: sourceLineFor(['relevamiento propio de precios online (IPC online)', 'INDEC']),
} as const;

/**
 * Filas semanales. `indecMoM`: variación m/m (%) del IPC INDEC Alimentos y bebidas GBA por mes.
 * La media móvil exige la ventana anterior de 30 días completa (si no, vacío).
 */
export function buildIpcOnlineRows(points: DailyPoint[], indecMoM: { period: Period; value: number | null }[]): IpcOnlineRow[] {
  const weeks = weeklyAverages(points);
  const changes = weeklyChange(weeks);
  const indec = new Map(indecMoM.map((o) => [o.period, o.value]));
  return weeks.map((w, i) => {
    // Última semana del mes: la que termina el último día calendario (cierre de mes).
    const lastOfMonth = w.to === monthEnd(w.month);
    const pct = (x: number | null) => (x === null ? null : x * 100);
    const mm = formatPeriodShort(w.month);
    return {
      month: w.month, week: w.week, from: w.from, to: w.to, lastDate: w.lastDate, days: w.days, complete: w.complete,
      axisLabel: w.week === 1 || i === 0 ? `S${w.week}\n${mm}` : `S${w.week}`,
      label: `${mm} Sem ${w.week}${w.complete ? '' : ' (en curso)'}`,
      weekly: pct(changes[i] ?? null),
      ma30: w.lastDate ? pct(movingAverageChange(points, w.lastDate, 30)) : null,
      indec: lastOfMonth && w.complete ? indec.get(w.month) ?? null : null,
    };
  });
}

function monthEnd(month: Period): string {
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

export const IPC_ONLINE_WINDOWS = [
  { id: '13', label: '13 semanas', weeks: 13 },
  { id: '26', label: '26 semanas', weeks: 26 },
  { id: '52', label: '52 semanas', weeks: 52 },
  { id: 'all', label: 'Todo', weeks: Infinity },
] as const;
export type IpcOnlineWindow = (typeof IPC_ONLINE_WINDOWS)[number]['id'];

/** Filas visibles: se descartan las iniciales sin dato para el gráfico y se toma la ventana pedida. */
export function visibleIpcOnlineRows(rows: IpcOnlineRow[], kind: IpcOnlineChartKind, window: IpcOnlineWindow): IpcOnlineRow[] {
  const first = rows.findIndex((r) => (kind === 'weekly' ? r.weekly : r.ma30) !== null);
  const usable = first < 0 ? [] : rows.slice(first);
  const n = IPC_ONLINE_WINDOWS.find((w) => w.id === window)?.weeks ?? Infinity;
  const out = Number.isFinite(n) ? usable.slice(-n) : usable;
  // La primera semana visible lleva siempre el mes en el eje.
  return out.map((r, i) => (i === 0 && r.week !== 1 ? { ...r, axisLabel: `S${r.week}\n${formatPeriodShort(r.month)}` } : r));
}

export interface IpcOnlineModel {
  kind: IpcOnlineChartKind;
  rows: IpcOnlineRow[];
  subtitle: string;
  exportSubtitle: string;
  exportNote: string;
  source: string;
}

export function buildIpcOnlineModel(rows: IpcOnlineRow[], kind: IpcOnlineChartKind): IpcOnlineModel {
  const short = (r: IpcOnlineRow) => `${formatPeriodShort(r.month)} Sem ${r.week}`;
  const span = rows.length ? `${short(rows[0]!)} a ${short(rows.at(-1)!)}` : 'sin datos';
  const partial = rows.some((r) => !r.complete) ? 'La última semana está en curso: promedio de los días disponibles' : '';
  const weeksNote = 'Semanas del mes: días 1–7, 8–14, 15–21, 22–28 y 29 a fin de mes';
  if (kind === 'weekly') {
    return {
      kind, rows, source: IPC_ONLINE_SOURCES.weekly,
      subtitle: ['GBA', 'Var. % del promedio semanal respecto de la semana anterior', weeksNote, span].join(' · '),
      exportSubtitle: 'Var. % semanal',
      exportNote: [weeksNote, span, partial].filter(Boolean).join('. '),
    };
  }
  return {
    kind, rows, source: IPC_ONLINE_SOURCES.ma30,
    subtitle: ['GBA', 'Var. % del promedio de 30 días corridos respecto de los 30 anteriores, al último día de cada semana', 'INDEC: var. % m/m de Alimentos y bebidas no alcohólicas (GBA), en la última semana de cada mes', span].join(' · '),
    exportSubtitle: 'Var. %',
    exportNote: ['Media móvil al último día de cada semana; INDEC: Alimentos y bebidas no alcohólicas, GBA', span, partial].filter(Boolean).join('. '),
  };
}

function quote(value: string): string { return /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value; }

export function ipcOnlineCsv(model: IpcOnlineModel): string {
  const headers = ['mes', 'semana', 'desde', 'hasta', 'dias_con_dato', 'semana_completa',
    model.kind === 'weekly' ? `${IPC_ONLINE_LABELS.weekly} [%]` : `${IPC_ONLINE_LABELS.ma30} [%]`,
    ...(model.kind === 'ma30' ? [`${IPC_ONLINE_LABELS.indec} [%]`] : [])];
  const lines = model.rows.map((r) => [r.month, String(r.week), r.from, r.to, String(r.days), r.complete ? 'si' : 'no',
    csvNumber(model.kind === 'weekly' ? r.weekly : r.ma30), ...(model.kind === 'ma30' ? [csvNumber(r.indec)] : [])].map(quote).join(CSV_SEP));
  return CSV_BOM + [headers.map(quote).join(CSV_SEP), ...lines].join('\r\n') + '\r\n';
}

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function ipcOnlineColors(t: ChartTheme) {
  return { bars: t.series[0]!, indec: t.series[1]! };
}

export function buildIpcOnlineOption({ model, title, theme, exportMode = false }: { model: IpcOnlineModel; title: string; theme: ChartTheme; exportMode?: boolean }): EChartsCoreOption {
  const t = exportMode ? EXPORT_THEME : theme;
  const colors = ipcOnlineColors(t);
  const fs = exportMode ? EXPORT_FONT.text : 12;
  const top = exportMode ? exportHeaderHeight(title, model.exportSubtitle) : 8;
  const foot = exportMode ? exportFooter([noteLine(model.exportNote), model.source], t) : null;
  const ma = model.kind === 'ma30';
  const barName = ma ? IPC_ONLINE_LABELS.ma30 : IPC_ONLINE_LABELS.weekly;
  const values = model.rows.map((r) => (ma ? r.ma30 : r.weekly));
  // Semana en curso: barra más clara.
  const barData = model.rows.map((r, i) => ({ value: values[i], itemStyle: r.complete ? undefined : { color: colors.bars, opacity: 0.45 } }));
  const legendData = [{ name: barName, icon: 'rect' }, ...(ma ? [{ name: IPC_ONLINE_LABELS.indec, icon: 'roundRect' }] : [])];
  return {
    animation: !exportMode,
    backgroundColor: exportMode ? '#ffffff' : 'transparent',
    textStyle: { fontFamily: exportMode ? EXPORT_FONT_FAMILY : FONT_FAMILY, color: t.text, fontSize: fs },
    grid: foot ? exportGrid(top + EXPORT_LEGEND_H + EXPORT_AXIS_NAME_H, foot.height) : { left: 8, right: 16, top: top + 44, bottom: 8, containLabel: true },
    title: exportMode ? exportTitle(title, model.exportSubtitle, t) : undefined,
    legend: { show: true, type: 'plain', top, left: 8, right: 8, textStyle: { color: t.text, fontSize: fs }, selectedMode: false, data: legendData, ...(exportMode ? EXPORT_LEGEND_OVERRIDES : {}) },
    xAxis: {
      type: 'category', data: model.rows.map((r) => r.axisLabel),
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
      axisLabel: { color: t.muted, fontSize: fs, interval: 0, lineHeight: fs + 2, hideOverlap: model.rows.length > 30 },
    },
    yAxis: {
      type: 'value', name: '%', nameTextStyle: { color: t.muted, fontSize: fs, align: 'left' },
      axisLabel: { color: t.muted, fontSize: fs, formatter: (v: number) => formatNumber(v, 1) },
      splitLine: exportMode ? NO_SPLIT_LINE : { lineStyle: { color: t.grid } },
    },
    series: [
      {
        id: model.kind, name: barName, type: 'bar', data: barData, itemStyle: { color: colors.bars },
        barMaxWidth: exportMode ? EXPORT_MARKS.barMaxWidth : 28,
        label: { show: !exportMode && model.rows.length <= 18, position: 'top', fontSize: 10, color: t.textSecondary, formatter: (p: { value: number | null }) => (p.value == null ? '' : formatNumber(p.value, 1)) },
      },
      ...(ma ? [{
        id: 'indec', name: IPC_ONLINE_LABELS.indec, type: 'line', data: model.rows.map((r) => r.indec), connectNulls: true,
        showSymbol: true, symbol: 'circle', symbolSize: exportMode ? EXPORT_MARKS.symbol : 7,
        lineStyle: { width: exportMode ? EXPORT_MARKS.line : 2, color: colors.indec }, itemStyle: { color: colors.indec }, z: 3,
      }] : []),
    ],
    tooltip: exportMode ? undefined : {
      trigger: 'axis', confine: true, backgroundColor: t.surface, borderColor: t.axis, textStyle: { color: t.text },
      axisPointer: { type: 'shadow' },
      formatter: (raw: unknown) => {
        const first = (Array.isArray(raw) ? raw : [raw])[0] as { dataIndex?: number } | undefined;
        const r = first?.dataIndex == null ? undefined : model.rows[first.dataIndex];
        if (!r) return '';
        const v = ma ? r.ma30 : r.weekly;
        const head = `<b>${esc(formatPeriodLong(r.month))}, semana ${r.week}</b> <span style="opacity:.7">(${r.from.slice(8)}–${r.to.slice(8)}; ${r.days} día${r.days === 1 ? '' : 's'} con dato${r.complete ? '' : ', en curso'})</span>`;
        const lines = [`<span style="color:${colors.bars}">■</span> ${esc(barName)}: <b>${v == null ? 'sin dato' : `${formatNumber(v, 2)} %`}</b>`];
        if (ma && r.indec != null) lines.push(`<span style="color:${colors.indec}">●</span> ${esc(IPC_ONLINE_LABELS.indec)}: <b>${formatNumber(r.indec, 2)} %</b>`);
        return `${head}<br/>${lines.join('<br/>')}`;
      },
    },
    graphic: foot?.graphic ?? [],
  };
}
