'use client';

import { useId, useMemo, useState } from 'react';
import { formatDateAR, formatDateTimeAR, formatNumber } from '@/web/lib/format';
import {
  buildIpcOnlineModel, buildIpcOnlineOption, ipcOnlineCsv, visibleIpcOnlineRows,
  IPC_ONLINE_LABELS, IPC_ONLINE_WINDOWS, type IpcOnlineChartKind, type IpcOnlineRow, type IpcOnlineWindow,
} from '@/web/lib/ipcOnlineChart';
import { ChartToolbar, SourceFooter } from './ChartParts';
import { Segmented } from './controls';
import { EChart, useChartTheme } from './EChart';

interface Props {
  kind: IpcOnlineChartKind;
  title: string;
  description?: string;
  rows: IpcOnlineRow[];
  /** Último día con dato y momento de la lectura del CSV. */
  lastDate: string | null;
  retrievedAt: string | null;
  stale?: string;
}

/** IPC online propio (alimentos, GBA): variación semanal o media móvil de 30 días vs. INDEC. */
export function IpcOnlinePanel({ kind, title, description, rows, lastDate, retrievedAt, stale }: Props) {
  const uid = useId();
  const theme = useChartTheme();
  const [win, setWin] = useState<IpcOnlineWindow>('26');
  const [showTable, setShowTable] = useState(false);
  const model = useMemo(() => buildIpcOnlineModel(visibleIpcOnlineRows(rows, kind, win), kind), [rows, kind, win]);
  const option = useMemo(() => buildIpcOnlineOption({ model, title, theme }), [model, title, theme]);
  const hasValues = model.rows.some((r) => (kind === 'weekly' ? r.weekly : r.ma30) !== null);
  const last = [...model.rows].reverse().find((r) => (kind === 'weekly' ? r.weekly : r.ma30) !== null);
  const lastIndec = [...model.rows].reverse().find((r) => r.indec !== null);
  const value = (r: IpcOnlineRow) => (kind === 'weekly' ? r.weekly : r.ma30);

  return <section className="panel" aria-labelledby={`${uid}-title`}>
    <header className="panel-head"><h2 id={`${uid}-title`}>{title}</h2>{description && <p className="panel-desc">{description}</p>}</header>
    <div className="controls">
      <Segmented label="Ventana" value={win} options={IPC_ONLINE_WINDOWS.map((w) => ({ value: w.id, label: w.label }))} onChange={setWin} />
    </div>
    <div className="chart-meta"><p className="chart-subtitle">{model.subtitle}</p></div>
    {stale && <p className="notice notice-stale">{stale}</p>}
    <div className="chart-box">{hasValues ? <EChart option={option} ariaLabel={`${title}. ${model.subtitle}. Tabla de datos disponible.`} /> : <div className="chart-empty" role="status">Todavía no hay datos suficientes para este cálculo.</div>}</div>
    <div className="monetary-last-values">
      {last && <div className="monetary-last"><strong>{kind === 'weekly' ? IPC_ONLINE_LABELS.weekly : IPC_ONLINE_LABELS.ma30}</strong><span>{formatNumber(value(last), 2)} <small>%</small></span><small>{last.label}</small></div>}
      {kind === 'ma30' && lastIndec && <div className="monetary-last"><strong>{IPC_ONLINE_LABELS.indec}</strong><span>{formatNumber(lastIndec.indec, 2)} <small>%</small></span><small>{lastIndec.label}</small></div>}
      <div className="monetary-last"><strong>Último dato diario</strong><span>{lastDate ? formatDateAR(`${lastDate}T12:00:00-03:00`) : 's/d'}</span><small>Lectura: {formatDateTimeAR(retrievedAt)}</small></div>
    </div>
    <ChartToolbar title={title} showTable={showTable} onToggleTable={() => setShowTable((v) => !v)} tableId={`${uid}-table`} disabled={!hasValues}
      getCsv={() => ipcOnlineCsv(model)} getExportOption={() => (hasValues ? buildIpcOnlineOption({ model, title, theme, exportMode: true }) : null)} />
    <div id={`${uid}-table`} hidden={!showTable}>{showTable && <div className="table-scroll" tabIndex={0} role="region" aria-label={`Tabla: ${title}`}><table className="data-table">
      <caption>{title}. {model.subtitle}</caption>
      <thead><tr><th scope="col">Semana</th><th scope="col">Días</th><th scope="col">{kind === 'weekly' ? IPC_ONLINE_LABELS.weekly : IPC_ONLINE_LABELS.ma30} (%)</th>{kind === 'ma30' && <th scope="col">{IPC_ONLINE_LABELS.indec} (%)</th>}</tr></thead>
      <tbody>{[...model.rows].reverse().map((r) => <tr key={`${r.month}-${r.week}`}>
        <th scope="row">{r.label}</th>
        <td>{r.from.slice(8)}–{r.to.slice(8)} ({r.days})</td>
        <td>{formatNumber(value(r), 2)}</td>
        {kind === 'ma30' && <td>{formatNumber(r.indec, 2)}</td>}
      </tr>)}</tbody>
    </table></div>}</div>
    <SourceFooter source={model.source} />
  </section>;
}
