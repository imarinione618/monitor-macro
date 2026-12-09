/**
 * Datos de la sección Cambiario → Tipo de cambio — SOLO SERVIDOR (lee data/monetary con node:fs al generar el sitio).
 * Se envían al navegador solo las series almacenadas (A3500, CCL, ITCRM); brecha y TCRM a precios de hoy
 * se calculan en el navegador con la misma función (`deriveFxSeries`) para no duplicar datos en la página.
 */
import { cache } from 'react';
import { deriveFxSeries } from '@/monetary/fx';
import { A3500_ID, CCL_DEF, ITCRM_DEF } from '@/monetary/fxDefs';
import { readMonetaryStore } from '@/monetary/store';
import type { MonetarySeries } from '@/monetary/types';

export interface FxCard { id: string; label: string; value: number | null; decimals: number; unit: string; date: string | null; org: string; retrievedAt: string; stale: boolean }

export const getFxPageData = cache(() => {
  const store = readMonetaryStore();
  const series = [A3500_ID, CCL_DEF.id, ITCRM_DEF.id].flatMap(id => store.series.filter(s => s.def.id === id));
  return { series, updatedAt: store.updatedAt, error: store.error };
});

function card(s: MonetarySeries | null | undefined, label: string, org: string, decimals: number, unit?: string): FxCard[] {
  if (!s) return [];
  const last = s.observations.filter(o => o.value !== null).at(-1);
  return [{ id: s.def.id, label, value: last?.value ?? null, decimals, unit: unit ?? s.def.unit, date: last?.date ?? null, org, retrievedAt: s.retrievedAt, stale: s.stale }];
}

/** Último dato de cada serie, cada una con su propia fecha. */
export const getFxCards = cache((): FxCard[] => {
  const { series } = getFxPageData();
  const by = (id: string) => series.find(s => s.def.id === id);
  const derived = deriveFxSeries(series);
  return [
    ...card(by(A3500_ID), 'Oficial mayorista (A3500)', 'BCRA', 2),
    ...card(by(CCL_DEF.id), 'Contado con liquidación', 'ArgentinaDatos', 2),
    ...card(derived.brecha, 'Brecha CCL / oficial', 'BCRA y ArgentinaDatos', 1),
    ...card(by(ITCRM_DEF.id), 'Tipo de cambio real multilateral', 'BCRA', 1, 'Índice 17/12/2015 = 100'),
  ];
});
