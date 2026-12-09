'use client';

import { useMemo } from 'react';
import { deriveFxSeries } from '@/monetary/fx';
import { A3500_ID, CCL_DEF, ITCRM_DEF } from '@/monetary/fxDefs';
import type { MonetarySeries } from '@/monetary/types';
import { monetaryDate } from '@/web/lib/monetaryChartModel';
import { MonetaryChartPanel } from './MonetaryChartPanel';

interface Props { series: MonetarySeries[]; asOf?: string }

/** Pestaña Tipo de cambio: nominal (A3500 y CCL), brecha, ITCRM y TCRM a precios de hoy. */
export function FxDashboard({ series, asOf }: Props) {
  const derived = useMemo(() => deriveFxSeries(series), [series]);
  const all = useMemo(() => [...series, ...[derived.brecha, derived.tcrmOficial, derived.tcrmCcl].filter((s): s is MonetarySeries => !!s)], [series, derived]);
  const pick = (...ids: string[]) => ids.flatMap(id => all.filter(s => s.def.id === id));
  const nominal = pick(A3500_ID, CCL_DEF.id);
  const itcrm = pick(ITCRM_DEF.id);
  const brecha = derived.brecha ? [derived.brecha] : [];
  const tcrm = [derived.tcrmOficial, derived.tcrmCcl].filter((s): s is MonetarySeries => !!s);
  // Vista inicial del nominal: desde el 1/1 del año anterior al último dato (el nivel de toda la historia queda dominado por los últimos años).
  const lastNominal = nominal.flatMap(s => s.observations.filter(o => o.value !== null).slice(-1).map(o => o.date)).sort().at(-1);
  const nominalFrom = lastNominal ? `${Number(lastNominal.slice(0, 4)) - 1}-01-01` : '';
  const common = { allSeries: all, ipc: [], asOf };
  const anchor = derived.anchor ? monetaryDate(derived.anchor) : null;

  if (!series.some(s => s.observations.length)) return <p className="callout">Todavía no hay datos de tipo de cambio almacenados. Ejecutá <code>npm run monetary:refresh</code>.</p>;

  return <>
    {nominal.length > 0 && <MonetaryChartPanel key="nominal" title="Tipo de cambio nominal: oficial (A3500) y contado con liquidación" description="Pesos por dólar. Oficial: tipo de cambio mayorista de referencia del BCRA (Comunicación A 3500). CCL: cotización de venta publicada por ArgentinaDatos. En la vista mensual podés pasar a variación mensual o interanual." series={nominal} defaultIds={nominal.map(s => s.def.id)} mode="stock" defaultFrequency="D" defaultFrom={nominalFrom} connectGaps {...common} />}
    {brecha.length > 0 && <MonetaryChartPanel key="brecha" title="Brecha cambiaria entre el CCL y el oficial" description="CCL / A3500 − 1, en %, con cotizaciones del mismo día (solo días con ambos datos). Los cambios se expresan en puntos porcentuales. Cálculo propio." series={brecha} mode="rate" defaultFrequency="D" defaultFrom="" {...common} />}
    {itcrm.length > 0 && <MonetaryChartPanel key="itcrm" title="Tipo de cambio real multilateral (ITCRM)" description="Índice diario del BCRA, base 17/12/2015 = 100. Una suba indica depreciación real del peso frente a la canasta de socios comerciales (el peso pierde poder de compra externo). Los últimos meses son provisorios." series={itcrm} mode="stock" defaultFrequency="D" defaultFrom="" {...common} />}
    {tcrm.length > 0 && <MonetaryChartPanel key="tcrm" title="Tipo de cambio real multilateral a precios de hoy: base oficial y base CCL" description={`Pesos por dólar que harían falta el ${anchor} (último ITCRM con A3500 publicado) para tener el mismo tipo de cambio real multilateral que en cada fecha. Base oficial: A3500 del ${anchor} × ITCRM / ITCRM del ${anchor}. Base CCL: el mismo cálculo con el ITCRM recalculado con el CCL en lugar del oficial (ITCRM × CCL / A3500), desde 2013. En la fecha ancla coinciden con el A3500 y el CCL de ese día. Cálculo propio.`} series={tcrm} defaultIds={tcrm.map(s => s.def.id)} mode="ratio" defaultFrequency="D" defaultFrom="" connectGaps {...common} />}
  </>;
}
