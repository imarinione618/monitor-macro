/**
 * Definiciones de la sección Cambiario que no vienen de la API BCRA v4 (sin dependencias de Node:
 * se usan también en el navegador). El A3500 (serie 5 de la API) está en `catalog.ts`.
 */
import type { MonetaryDef } from './types';

export const A3500_ID = 'monetario.bcra.5';

// ------------------------------------------------------------------ ITCRM (BCRA, planilla XLSX)

export const ITCRM_URL = 'https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/ITCRMSerie.xlsx';
export const ITCRM_SHEET = 'ITCRM y bilaterales';
export const ITCRM_BASE_TEXT = 'Índices con base 17-12-15=100';

export const ITCRM_DEF: MonetaryDef = {
  id: 'monetario.bcra.itcrm',
  bcraId: -1,
  provider: 'BCRA',
  name: 'Índice de tipo de cambio real multilateral (ITCRM), diario',
  shortName: 'ITCRM',
  group: 'fx',
  category: 'tc_real',
  currency: null,
  sector: 'other',
  unit: 'Índice 17-12-15=100',
  scale: 1,
  originalUnit: ITCRM_BASE_TEXT,
  rawScale: 1,
  kind: 'stock',
  frequency: 'D',
  convention: 'Índice diario base 17/12/2015 = 100, publicado para todos los días del calendario; suba = depreciación real del peso',
  coverage: 'Principales socios comerciales de la Argentina (ponderadores variables publicados por el BCRA en la misma planilla)',
  sourceUrl: ITCRM_URL,
  methodology: 'Planilla ITCRMSerie.xlsx del BCRA, hoja «ITCRM y bilaterales». Tipo de cambio nominal del peso contra las monedas de los socios, multiplicado por la relación entre los precios externos y los internos. Los últimos meses usan inflación esperada (REM) hasta que se publican los índices de precios: datos provisorios, sujetos a revisión.',
  firstDate: '1997-01-01',
  lastDate: '1997-01-01',
  regimeNotes: ['Datos provisorios. En los meses sin IPC publicado el BCRA usa la inflación esperada del REM, por eso los últimos valores se revisan.'],
};

// ------------------------------------------------------------------ CCL (ArgentinaDatos)

export const CCL_URL = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui';
export const CCL_CASA = 'contadoconliqui';
/**
 * Desde esta fecha (inclusive) ArgentinaDatos registra cada cotización con la fecha del día
 * siguiente: la variación diaria de su «mayorista» correlaciona 0,80 con el A3500 del día
 * hábil anterior y 0,40 con el del mismo día (hasta agosto de 2026: 0,79 con el mismo día y
 * 0,08 con el anterior). Desde la misma semana sus cotizaciones cambian los sábados, algo que
 * antes no ocurría nunca. Ver docs/cambiario-tipo-de-cambio.md. Verificado el 2026-12-09.
 */
export const CCL_LAG_FROM = '2026-09-08';

export const CCL_DEF: MonetaryDef = {
  id: 'monetario.ad.ccl',
  bcraId: -1,
  provider: 'ArgentinaDatos',
  name: 'Dólar contado con liquidación (CCL), precio de venta',
  shortName: 'CCL',
  group: 'fx',
  category: 'tc_ccl',
  currency: null,
  sector: 'other',
  unit: 'ARS por USD',
  scale: 1,
  originalUnit: 'Pesos por dólar (venta)',
  rawScale: 1,
  kind: 'stock',
  frequency: 'D',
  convention: 'Pesos por dólar; cotización de venta diaria publicada por ArgentinaDatos',
  coverage: 'Tipo de cambio implícito en la compra de títulos en pesos y su venta en dólares en el exterior',
  sourceUrl: 'https://argentinadatos.com/',
  methodology: `API pública de ArgentinaDatos (${CCL_URL}). Se usa el precio de venta. Se descartan sábados y domingos y los días en que la fuente repite exactamente la cotización anterior (compra y venta), que son feriados sin operaciones: no se arrastran valores. Desde el ${CCL_LAG_FROM.split('-').reverse().join('/')} la fuente fecha cada cotización un día después; se asigna al día anterior (corrección propia).`,
  firstDate: '2013-01-02',
  lastDate: '2013-01-02',
  regimeNotes: [`Desde el ${CCL_LAG_FROM.split('-').reverse().join('/')} ArgentinaDatos publica cada cotización con fecha del día siguiente; se corrige asignándola al día anterior.`],
};

// ------------------------------------------------------------------ Derivadas (cálculo propio, no se almacenan)

export const BRECHA_ID = 'monetario.fx.brecha_ccl';
export const TCRM_HOY_OFICIAL_ID = 'monetario.fx.tcrm_hoy_oficial';
export const TCRM_HOY_CCL_ID = 'monetario.fx.tcrm_hoy_ccl';
