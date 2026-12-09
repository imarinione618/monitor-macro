/**
 * Cálculos propios de la sección Cambiario (sin dependencias de Node: se ejecutan en el navegador
 * a partir de las series almacenadas, para no duplicar datos en la página).
 *
 *  - Brecha con el CCL (%):            100 × (CCL_t / A3500_t − 1), solo en fechas con ambos datos.
 *  - TCRM a precios de hoy, base oficial:  A3500_ancla × ITCRM_t / ITCRM_ancla.
 *      Cuántos pesos por dólar oficial harían falta en la fecha ancla para tener el mismo tipo de
 *      cambio real multilateral que en t. En la fecha ancla coincide con el A3500.
 *  - TCRM a precios de hoy, base CCL:      ídem con un ITCRM «CCL» = ITCRM_t × CCL_t / A3500_t
 *      (mismo índice con el CCL en lugar del oficial):
 *      CCL_ancla × ITCRM_CCL_t / ITCRM_CCL_ancla = TCRM oficial_t × CCL_t / A3500_t.
 *      Solo en fechas con ITCRM, A3500 y CCL; en la fecha ancla coincide con el CCL.
 *
 * Fecha ancla («hoy») = última fecha con ITCRM y A3500 publicados. No se extiende el ITCRM más allá
 * de su último dato ni se completan días: cada valor usa observaciones de la misma fecha.
 */
import { A3500_ID, BRECHA_ID, CCL_DEF, ITCRM_DEF, TCRM_HOY_CCL_ID, TCRM_HOY_OFICIAL_ID } from './fxDefs';
import type { MonetaryDef, MonetaryObservation, MonetarySeries } from './types';

const finite = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const valid = (s: MonetarySeries | undefined) => new Map((s?.observations ?? []).filter(o => finite(o.value) && o.value! > 0).map(o => [o.date, o.value!]));
const ddmmyyyy = (date: string) => date.split('-').reverse().join('/');

export interface FxDerived {
  brecha: MonetarySeries | null;
  tcrmOficial: MonetarySeries | null;
  tcrmCcl: MonetarySeries | null;
  /** Fecha ancla de los TCRM a precios de hoy (última con ITCRM y A3500). */
  anchor: string | null;
}

function derivedSeries(def: MonetaryDef, observations: MonetaryObservation[], parts: (MonetarySeries | undefined)[]): MonetarySeries | null {
  if (!observations.length) return null;
  const present = parts.filter((p): p is MonetarySeries => !!p);
  return {
    def: { ...def, firstDate: observations[0]!.date, lastDate: observations.at(-1)!.date },
    observations,
    retrievedAt: present.map(p => p.retrievedAt).sort().at(-1) ?? '',
    stale: present.some(p => p.stale),
  };
}

const BASE: Omit<MonetaryDef, 'id' | 'name' | 'shortName' | 'category' | 'unit' | 'kind' | 'convention' | 'methodology' | 'originalUnit'> = {
  bcraId: 0, group: 'fx', currency: null, sector: 'other', scale: 1, rawScale: 1, frequency: 'D',
  coverage: 'Cálculo propio', sourceUrl: ITCRM_DEF.sourceUrl, firstDate: '', lastDate: '',
};

export function deriveFxSeries(series: MonetarySeries[]): FxDerived {
  const a3500 = series.find(s => s.def.id === A3500_ID);
  const ccl = series.find(s => s.def.id === CCL_DEF.id);
  const itcrm = series.find(s => s.def.id === ITCRM_DEF.id);
  const A = valid(a3500), C = valid(ccl), I = valid(itcrm);

  const brechaObs = [...C].filter(([d]) => A.has(d)).sort(([a], [b]) => a.localeCompare(b)).map(([date, c]) => ({ date, value: 100 * (c / A.get(date)! - 1) }));
  const brecha = derivedSeries({
    ...BASE, id: BRECHA_ID, name: 'Brecha entre el CCL y el tipo de cambio oficial (A3500)', shortName: 'Brecha CCL', category: 'brecha', sourceProviders: ['BCRA', 'ArgentinaDatos'], unit: '%', kind: 'rate', originalUnit: '%',
    convention: 'CCL / A3500 − 1, en %, el mismo día; solo días con ambas cotizaciones', methodology: 'Cálculo propio: 100 × (CCL venta / A3500 − 1) con observaciones de la misma fecha. Sin completar días.',
  }, brechaObs, [a3500, ccl]);

  const anchor = [...I.keys()].filter(d => A.has(d)).sort().at(-1) ?? null;
  if (!anchor) return { brecha, tcrmOficial: null, tcrmCcl: null, anchor: null };
  const factor = A.get(anchor)! / I.get(anchor)!;
  const unit = `ARS por USD a precios del ${ddmmyyyy(anchor)}`;
  const oficialObs = [...I].sort(([a], [b]) => a.localeCompare(b)).map(([date, i]) => ({ date, value: factor * i }));
  const tcrmOficial = derivedSeries({
    ...BASE, id: TCRM_HOY_OFICIAL_ID, name: `ITCRM a precios de hoy, base tipo de cambio oficial (A3500 del ${ddmmyyyy(anchor)})`, shortName: 'TCRM base oficial', category: 'tcrm_hoy', sourceProviders: ['BCRA'], unit, kind: 'stock', originalUnit: unit,
    convention: `A3500 del ${ddmmyyyy(anchor)} × ITCRM_t / ITCRM del ${ddmmyyyy(anchor)}`,
    methodology: `Cálculo propio: tipo de cambio oficial que, en la fecha ancla (${ddmmyyyy(anchor)}, último ITCRM con A3500 publicado), daría el mismo tipo de cambio real multilateral que en cada fecha. En la fecha ancla coincide con el A3500.`,
  }, oficialObs, [itcrm, a3500]);
  const cclObs = oficialObs.filter(o => A.has(o.date) && C.has(o.date)).map(o => ({ date: o.date, value: o.value * C.get(o.date)! / A.get(o.date)! }));
  const tcrmCcl = derivedSeries({
    ...BASE, id: TCRM_HOY_CCL_ID, name: `ITCRM a precios de hoy, base CCL (${ddmmyyyy(anchor)})`, shortName: 'TCRM base CCL', category: 'tcrm_hoy', sourceProviders: ['BCRA', 'ArgentinaDatos'], unit, kind: 'stock', originalUnit: unit,
    convention: `TCRM base oficial_t × CCL_t / A3500_t (ITCRM con el CCL en lugar del oficial, llevado a pesos del ${ddmmyyyy(anchor)})`,
    methodology: `Cálculo propio: ITCRM recalculado con el CCL en lugar del A3500 (ITCRM_t × CCL_t / A3500_t), expresado en pesos por dólar CCL de la fecha ancla (${ddmmyyyy(anchor)}). En esa fecha coincide con el CCL. Solo días con ITCRM, A3500 y CCL del mismo día.`,
  }, cclObs, [itcrm, a3500, ccl]);
  return { brecha, tcrmOficial, tcrmCcl, anchor };
}
