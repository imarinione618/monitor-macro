/**
 * Balance cambiario (BCRA), mensual, millones de USD. Fuente: API «Indicadores Cambiarios» v1 del BCRA
 * (src/external/bcraCambiario.ts), desde 2026-12-22; antes, CSV 182.1/184.1/185.1 de datos.gob.ar (más rezago).
 *  - balance   Balance cambiario (cuenta corriente, cuenta capital y financiera, reservas).
 *  - sectores  Mercado de cambios por sector: cobros (1002) y pagos (1003) de bienes; sector 0 = total.
 *  - mercado   Mercado de cambios por concepto: servicios por tipo (ingresos 9–24, egresos 25–40).
 * Clave (`source.key`) = suma con signo de códigos de la API; los egresos de «sectores» y «mercado» vienen
 * con signo negativo y se almacenan en positivo, como los publicaba el CSV. IDs sin cambios.
 * Signos publicados: positivo = ingreso neto de divisas; negativo = egreso neto. Solo dashboard.
 *
 * Identidades verificadas (CSV 2026-11-17; API 2026-12-22):
 *   cuenta corriente + cuenta capital y financiera + concepto no informado = variación de reservas por transacciones;
 *   variación por transacciones + ajuste por tipo de pase y valuación = variación contable de reservas;
 *   bienes + servicios + ingreso primario + ingreso secundario = cuenta corriente cambiaria.
 */
import type { Measure, Period, SeriesDef } from '../types';

const base = {
  topic: 'cambiario', frequency: 'M', geography: 'Total país', seasonalAdjustment: 'original', status: 'verificado', currency: 'USD corrientes',
} as const;
const UNIT = 'Millones de USD';
const NOTE = 'Balance cambiario del BCRA: operaciones cursadas en el mercado de cambios y movimientos de reservas (base caja). No equivale a la balanza de pagos del INDEC. Fuente: API Indicadores Cambiarios del BCRA (versión vigente, con las revisiones del BCRA).';
const SIGN = 'Signo publicado: positivo = ingreso neto de divisas; negativo = egreso neto.';

type Row = { id: string; key: string; name: string; short: string; family: string; measure: Measure; notes?: string[]; zeroAsNullBefore?: Period; priority?: 1 | 2 };

const def = (feed: string) => (r: Row): SeriesDef => ({
  ...base,
  id: `cambiario.${r.id}`,
  family: r.family,
  name: r.name,
  shortName: r.short,
  measure: r.measure,
  unit: UNIT,
  priority: r.priority ?? 1,
  source: { kind: 'external', feed, key: r.key, ...(r.zeroAsNullBefore ? { zeroAsNullBefore: r.zeroAsNullBefore } : {}) },
  notes: [NOTE, ...(r.measure === 'balance' ? [SIGN] : []), ...(r.notes ?? [])],
});

const net = (id: string, key: string, name: string, short: string, family: string, extra: Partial<Row> = {}): Row => ({ id, key, name, short, family, measure: 'balance', ...extra });
const gross = (id: string, key: string, name: string, short: string, family: string, extra: Partial<Row> = {}): Row => ({ id, key, name, short, family, measure: 'flow', ...extra });

// ---------------------------------------------------------------- 182.1 Balance cambiario
const BALANCE: Row[] = [
  // Resultado: sus tres componentes suman la variación de reservas por transacciones.
  net('resultado.cuenta_corriente', '1013', 'Cuenta corriente cambiaria', 'Cuenta corriente', 'bc_resultado'),
  net('resultado.capital_financiera', '2003+3014', 'Cuenta capital y financiera cambiaria', 'Cuenta capital y financiera', 'bc_resultado'),
  net('resultado.no_informado', '4001', 'Concepto no informado por el cliente (neto)', 'Concepto no informado', 'bc_resultado', {
    zeroAsNullBefore: '2017-07', notes: ['Concepto vigente desde julio de 2017; antes no existe (vacío).'],
  }),
  // Reservas
  net('reservas.transacciones', '4002', 'Variación de reservas internacionales por transacciones', 'Var. de reservas por transacciones', 'bc_reservas'),
  net('reservas.ajuste', '4004', 'Ajuste de reservas por tipo de pase y valuación', 'Ajuste por pase y valuación', 'bc_reservas'),
  net('reservas.contable', '4003', 'Variación contable de reservas internacionales', 'Var. contable de reservas', 'bc_reservas'),
  // Cuenta corriente por componente (suman la cuenta corriente)
  net('cc.bienes', '1014', 'Cuenta corriente cambiaria: bienes (neto)', 'Bienes', 'bc_cc'),
  net('cc.servicios', '1017', 'Cuenta corriente cambiaria: servicios (neto)', 'Servicios', 'bc_cc'),
  net('cc.ingreso_primario', '1020', 'Cuenta corriente cambiaria: ingreso primario (neto)', 'Ingreso primario', 'bc_cc'),
  net('cc.ingreso_secundario', '1027', 'Cuenta corriente cambiaria: ingreso secundario (neto)', 'Ingreso secundario', 'bc_cc'),
  // Ingresos y egresos brutos de la cuenta corriente
  gross('bienes.cobros', '1015', 'Cobros de exportaciones de bienes', 'Cobros de exportaciones', 'bc_cc_brutos'),
  gross('bienes.pagos', '1016', 'Pagos de importaciones de bienes', 'Pagos de importaciones', 'bc_cc_brutos'),
  gross('servicios.ingresos', '1018', 'Servicios: ingresos', 'Servicios: ingresos', 'bc_cc_brutos'),
  gross('servicios.egresos', '1019', 'Servicios: egresos', 'Servicios: egresos', 'bc_cc_brutos'),
  // Ingreso primario
  net('ip.intereses', '1021', 'Ingreso primario: intereses (neto)', 'Intereses (neto)', 'bc_ingreso_primario'),
  net('ip.utilidades', '1024', 'Ingreso primario: utilidades, dividendos y otras rentas (neto)', 'Utilidades y dividendos (neto)', 'bc_ingreso_primario'),
  gross('ip.intereses_fmi', '69', 'Pagos de intereses al FMI', 'Intereses al FMI', 'bc_ingreso_primario', { priority: 2 }),
  gross('ip.intereses_org_int', '70', 'Pagos de intereses a otros organismos internacionales y bilaterales', 'Intereses a otros org. int.', 'bc_ingreso_primario', { priority: 2 }),
  gross('ip.intereses_gobierno', '72', 'Otros pagos de intereses del Gobierno Nacional', 'Otros intereses del Gobierno', 'bc_ingreso_primario', { priority: 2 }),
  gross('ip.intereses_otros', '71', 'Otros pagos de intereses', 'Otros pagos de intereses', 'bc_ingreso_primario', { priority: 2 }),
  // Cuenta capital y financiera por concepto (todos suman la cuenta capital y financiera)
  net('cf.fae_spnf', '3030', 'Formación de activos externos del sector privado no financiero (neto)', 'FAE sector privado no financiero', 'bc_financiera', {
    notes: ['Negativo = compras netas de activos externos (billetes, depósitos y otros activos) por personas humanas y empresas.', 'El BCRA lo publica como «Compra-venta de billetes y divisas sin fines específicos del sector privado no financiero».'],
  }),
  net('cf.inversion_directa', '3015', 'Inversión directa de no residentes (neto)', 'Inversión directa', 'bc_financiera'),
  net('cf.portafolio', '3018', 'Inversión de portafolio de no residentes (neto)', 'Inversión de portafolio', 'bc_financiera'),
  net('cf.prestamos', '3021', 'Préstamos financieros, títulos de deuda y líneas de crédito (neto)', 'Préstamos y títulos de deuda', 'bc_financiera'),
  net('cf.fmi', '3024', 'Operaciones con el FMI (neto)', 'FMI', 'bc_financiera'),
  net('cf.org_int', '3027', 'Préstamos de otros organismos internacionales y bilaterales (neto)', 'Otros org. internacionales', 'bc_financiera'),
  net('cf.sector_publico', '3037', 'Otras operaciones del sector público (neto)', 'Otras op. del sector público', 'bc_financiera'),
  net('cf.fae_financiero', '3034', 'Formación de activos externos del sector financiero (PGC)', 'FAE sector financiero (PGC)', 'bc_financiera'),
  net('cf.fae_publico', '3035', 'Formación de activos externos del sector público', 'FAE sector público', 'bc_financiera'),
  net('cf.titulos', '3036', 'Compra-venta de títulos valores', 'Compra-venta de títulos', 'bc_financiera'),
  net('cf.canje', '3033', 'Operaciones de canje por transferencias con el exterior', 'Canje', 'bc_financiera'),
  net('cf.otros', '3038', 'Otros movimientos netos', 'Otros movimientos', 'bc_financiera'),
  net('cf.cuenta_capital', '2003', 'Cuenta de capital cambiaria', 'Cuenta de capital', 'bc_financiera'),
  // FAE del sector privado no financiero: ingresos (ventas) y egresos (compras)
  gross('fae.egresos', '3032', 'Formación de activos externos del SPNF: egresos (compras de activos externos)', 'FAE: compras (egresos)', 'bc_fae'),
  gross('fae.ingresos', '3031', 'Formación de activos externos del SPNF: ingresos (ventas de activos externos)', 'FAE: ventas (ingresos)', 'bc_fae'),
];

// ---------------------------------------------------------------- 184.1 Bienes por sector
/** [slug, clave cobros, clave pagos, nombre]. Código de sector de la API (el maestro de sectores no responde; mapeo verificado contra el CSV 184.1). */
const SECTORES: [string, string, string, string][] = [
  ['oleaginosos_cerealeros', '20/1002', '-20/1003', 'Oleaginosos y cerealeros'],
  ['agro', '1/1002', '-1/1003', 'Agricultura, ganadería y otras primarias'],
  ['alimentos', '3/1002', '-3/1003', 'Alimentos, bebidas y tabaco'],
  ['petroleo', '23/1002', '-23/1003', 'Petróleo'],
  ['gas', '10/1002', '-10/1003', 'Gas'],
  ['mineria', '19/1002', '-19/1003', 'Minería'],
  ['automotriz', '12/1002', '-12/1003', 'Industria automotriz'],
  ['quimica', '14/1002', '-14/1003', 'Química, caucho y plástico'],
  ['metales', '18/1002', '-18/1003', 'Metales comunes y su elaboración'],
  ['maquinarias', '17/1002', '-17/1003', 'Maquinarias y equipos'],
  ['otras_manufacturas', '21/1002', '-21/1003', 'Otras industrias manufactureras'],
  ['textil', '15/1002', '-15/1003', 'Textil y curtidos'],
  ['papel', '13/1002', '-13/1003', 'Papel, ediciones e impresiones'],
  ['minerales_no_metalicos', '24/1002', '-24/1003', 'Minerales no metálicos'],
  ['comercio', '4/1002', '-4/1003', 'Comercio'],
  ['electricidad', '7/1002', '-7/1003', 'Electricidad'],
  ['construccion', '6/1002', '-6/1003', 'Construcción'],
  ['transporte', '27/1002', '-27/1003', 'Transporte'],
  ['comunicaciones', '5/1002', '-5/1003', 'Comunicaciones'],
  ['informatica', '16/1002', '-16/1003', 'Informática'],
  ['entidades_financieras', '8/1002', '-8/1003', 'Entidades financieras y cambiarias'],
  ['seguros', '26/1002', '-26/1003', 'Seguros'],
  ['turismo', '28/1002', '-28/1003', 'Turismo y hotelería'],
  ['gastronomia', '11/1002', '-11/1003', 'Gastronomía'],
  ['entretenimiento', '9/1002', '-9/1003', 'Entretenimiento'],
  ['agua', '2/1002', '-2/1003', 'Agua'],
  ['sector_publico', '25/1002', '-25/1003', 'Sector público'],
  ['otros_spnf', '22/1002+29/1002', '-22/1003-29/1003', 'Otros del sector privado no financiero'],
];
const SECTOR_NOTE = 'Sector según la actividad principal declarada ante ARCA por el cliente que opera en el mercado de cambios (no el producto exportado o importado).';
const SECTOR_TOTAL_NOTE = 'Total de la apertura por sector (mercado de cambios, sector 0 de la API). Puede diferir levemente de los cobros y pagos del balance cambiario: en 2005–2012 hay diferencias de hasta decenas de millones de USD.';
const SERV_TOTAL_NOTE = 'Total de la apertura por tipo (mercado de cambios, árbol «mercado» de la API): es la suma de los tipos. Puede diferir de los ingresos y egresos de servicios del balance cambiario (p. ej. ago-2026: egresos 1.909 vs. 1.965 millones de USD).';

const BIENES_SECTOR: Row[] = [
  gross('bienes_sector.cobros.total', '0/1002', 'Cobros de exportaciones de bienes: total', 'Total', 'bc_cobros_sector', { notes: [SECTOR_NOTE, SECTOR_TOTAL_NOTE] }),
  ...SECTORES.map(([slug, key, , name]) => gross(`bienes_sector.cobros.${slug}`, key, `Cobros de exportaciones de bienes: ${name}`, name, 'bc_cobros_sector', { notes: [SECTOR_NOTE], priority: 2 })),
  gross('bienes_sector.pagos.total', '-0/1003', 'Pagos de importaciones de bienes: total', 'Total', 'bc_pagos_sector', { notes: [SECTOR_NOTE, SECTOR_TOTAL_NOTE] }),
  ...SECTORES.map(([slug, , key, name]) => gross(`bienes_sector.pagos.${slug}`, key, `Pagos de importaciones de bienes: ${name}`, name, 'bc_pagos_sector', { notes: [SECTOR_NOTE], priority: 2 })),
];

// ---------------------------------------------------------------- 185.1 Servicios por tipo
/** [slug, clave cobros, clave pagos, nombre, desde (si la apertura empieza después)]. Códigos del árbol «mercado»; egresos con signo negativo. */
const SERVICIOS: [string, string, string, string, Period?][] = [
  ['turismo_viajes', '9', '-25', 'Turismo y viajes'],
  ['empresariales', '10', '-26', 'Empresariales, profesionales y técnicos'],
  ['fletes', '14', '-30', 'Fletes'],
  ['pasajeros', '15', '-31', 'Transporte de pasajeros'],
  ['otros_transporte', '16', '-32', 'Otros servicios de transporte'],
  ['informatica', '21', '-37', 'Información e informática'],
  ['propiedad_intelectual', '12', '-28', 'Cargos por uso de propiedad intelectual'],
  ['comunicaciones', '11', '-27', 'Comunicaciones y telecomunicaciones'],
  ['financieros', '13', '-29', 'Financieros'],
  ['seguros', '17', '-33', 'Seguros'],
  ['comercio', '18', '-34', 'Relacionados con el comercio'],
  ['personales', '22', '-38', 'Personales, culturales y recreativos'],
  ['gobierno', '23', '-39', 'Servicios del gobierno'],
  ['construccion', '19', '-35', 'Construcción'],
  ['arrendamiento', '20', '-36', 'Arrendamiento operativo'],
  ['otros', '24', '-40', 'Otros servicios', '2016-09'],
];

const SERVICIOS_TIPO: Row[] = [
  gross('servicios_tipo.cobros.total', '1005', 'Cobros de servicios: total', 'Total', 'bc_servicios_cobros', { notes: [SERV_TOTAL_NOTE] }),
  ...SERVICIOS.map(([slug, key, , name, from]) => gross(`servicios_tipo.cobros.${slug}`, key, `Cobros de servicios: ${name}`, name, 'bc_servicios_cobros', { priority: 2, ...(from ? { zeroAsNullBefore: from, notes: [`Apertura publicada desde ${from}.`] } : {}) })),
  gross('servicios_tipo.pagos.total', '-1006', 'Pagos de servicios: total', 'Total', 'bc_servicios_pagos', { notes: [SERV_TOTAL_NOTE] }),
  ...SERVICIOS.map(([slug, , key, name, from]) => gross(`servicios_tipo.pagos.${slug}`, key, `Pagos de servicios: ${name}`, name, 'bc_servicios_pagos', { priority: 2, ...(from ? { zeroAsNullBefore: from, notes: [`Apertura publicada desde ${from}.`] } : {}) })),
];

export const CAMBIARIO: SeriesDef[] = [
  ...BALANCE.map(def('bcra.balance_cambiario')),
  ...BIENES_SECTOR.map(def('bcra.mc_sectores')),
  ...SERVICIOS_TIPO.map(def('bcra.mc_conceptos')),
];
