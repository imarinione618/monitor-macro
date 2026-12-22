# Fuentes externas, Fiscal, Balance cambiario, agregados/PIB y Laboratorio

_Incorporado el 2026-11-06. Todo lo de este documento es **solo dashboard**: nada se escribe en Google Sheets._

## Fuentes y cómo se leen

| Feed (`src/core/feeds.ts`) | Productor | Archivo | Frecuencia | Sección |
|---|---|---|---|---|
| `sspm.oyd_constantes` / `oyd_corrientes` / `oyd_desest` / `oyd_deflactores` | INDEC | CSV datos.gob.ar 4.2, 4.4, 3.2, 25.2 | Trimestral | Actividad (PIB, oferta y demanda) |
| `sspm.vab_constantes` / `vab_corrientes` | INDEC | CSV 6.2, 8.2 | Trimestral | Actividad (VAB por letra) |
| `sspm.supermercados` / `mayoristas` / `shoppings` | INDEC | CSV 455.1, 456.1, 458.1 | Mensual | Actividad (consumo) |
| `sspm.imig` | Secretaría de Hacienda | CSV 452.3 (IMIG) | Mensual | Fiscal |
| `sspm.aif` | Secretaría de Hacienda | CSV 379.9 (AIF, metodología 2017) | Mensual | Reservado (no usado aún) |
| `bcra.balance_cambiario` / `mc_sectores` / `mc_conceptos` | BCRA | API Indicadores Cambiarios v1 (`balance`, `sectores`, `mercado`) | Mensual | Balance cambiario |
| IPC online (`src/ipconline/`) | Consultatio Asset Management (propio) | CSV local `serie_diaria_gba.csv` | Diaria | Precios (IPC online, GBA) |
| `idecba.ipcba` | IDECBA | XLSX del banco de datos (URL resuelta por slug) | Mensual | Precios (IPCBA) |
| `idecba.restaurantes` | IDECBA | XLSX `EE_indice_actividad_restaurante` | Mensual | Actividad (restaurantes CABA) |
| Combustibles (`src/combustibles/`) | Secretaría de Energía | Res. 314/2016 (diaria) y Res. 1104/04 (mensual) | Diaria / mensual | Precios — ver [combustibles.md](combustibles.md) |

- **Por qué CSV y no la API JSON de Series de Tiempo:** la API devuelve vacías o atrasadas varias series que el CSV de distribución trae completas (p. ej. subsidios a la energía, exportaciones a precios corrientes, VAB salud) y el CSV suele tener un mes más. Los IDs de la API se conservan como `apiId` para trazabilidad.
- **Ingesta:** dentro de `npm run data:refresh` (después de la API INDEC). `-- --solo-externas` saltea INDEC; `-- --feed <id,...>` limita feeds. Misma normalización estricta, revisiones en `data/store/revisions.jsonl`, conservación del último dato válido (`stale`) y estado por feed en `manifest.feeds`.
- **IDECBA:** lector XLSX propio sin dependencias (`src/external/xlsx.ts`), validaciones de layout, títulos y variaciones publicadas (`src/external/idecba.ts`).
- **Sheets:** `sheetsSeriesByTopic` excluye series externas, sus derivadas y el tema Fiscal. Probado en `tests/ingest/external.test.ts`.

## Cuidados por serie

- **PIB y componentes:** niveles trimestrales **anualizados** (el anual es el promedio de 4 trimestres, no la suma). t/t solo sobre desestacionalizada. Discrepancia estadística: ceros previos a 2024-T1 → null. Shoppings: la metadata dice «miles», los valores están en millones.
- **IPCBA:** base 2021=100; nivel general empalmado desde 2012-07; 13 divisiones COICOP 2018 (no 1:1 con el IPC INDEC).
- **Restaurantes CABA:** índice de volumen (cubiertos), solo restaurantes tradicionales, sin desestacionalizar (usar i.a.), sin dato abr–oct 2020.

## Balance cambiario (BCRA)

- **Fuente:** API Indicadores Cambiarios v1 del BCRA ([documentación](https://www.bcra.gob.ar/documentacion-apis/?fileName=indicadorescambiarios-v1)), desde 2026-12-22. Antes: CSV 182.1/184.1/185.1 de datos.gob.ar (un mes más de rezago y una versión anterior de la historia). [Metodología del BCRA](https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/Metodologia-del-balance-cambiario.pdf).
- **Árboles y claves:** `balance` (millones de USD, brutos en positivo), `mercado` (millones, egresos negativos; servicios por tipo = códigos 9–24 ingresos y 25–40 egresos) y `sectores` (USD; se pide el concepto 1001: 1002 cobros y 1003 pagos de bienes por sector; sector 0 = total). `source.key` = suma con signo de códigos (`2003+3014`, `-0/1003`, `22/1002+29/1002`). Mes sin publicar: montos en 0 (o `[]`); se corta en el último mes con datos. Caché en `data/cache/bcra-cambiario` (últimos 24 meses se refrescan cada 12 h; el resto con `--full`).
- **Sectores sin maestro:** `/sectores/maestro` responde HTTP 500; el código de cada sector se mapeó contra el CSV 184.1 (coincidencia exacta 2003–2026; «Otros del SPNF» = sectores 22 + 29).
- **Qué mide:** operaciones cursadas en el mercado de cambios y movimientos de reservas, base caja. **No es la balanza de pagos del INDEC** (devengado, todas las transacciones con el exterior); en particular, cobros/pagos de bienes ≠ exportaciones/importaciones.
- **Signos:** los publicados (positivo = ingreso neto de divisas). Saldos → `measure: 'balance'` (diferencias absolutas); cobros y pagos brutos → `flow`. Pagos y egresos brutos se guardan en positivo (como los publica el BCRA); solo en los gráficos que mezclan ingresos y egresos se muestran con signo negativo (`asOutflow` en `src/app/cambiario/balance/page.tsx`, con nota al pie). Los rankings por sector quedan en positivo.
- **Identidades** (verificadas en toda la historia): cuenta corriente + cuenta capital y financiera + concepto no informado = variación de reservas por transacciones; + ajuste por tipo de pase y valuación = variación contable; bienes + servicios + ingreso primario + ingreso secundario = cuenta corriente; los 12 conceptos financieros + cuenta de capital = cuenta capital y financiera (redondeo de la API ≤ 5,2 millones; jul-2022); compras y ventas de FAE; servicios por tipo = total de la apertura.
- **Ceros:** son datos publicados (meses sin operaciones, p. ej. FMI), no faltantes. «Concepto no informado» empieza en jul-2017 y «Otros servicios» en sep-2016: los ceros previos se tratan como vacío (`zeroAsNullBefore`).
- **Sectores:** actividad principal del cliente declarada ante ARCA, no el producto.

## IPC online propio (alimentos, GBA)

- **Fuente:** índice diario de precios online de alimentos y bebidas no alcohólicas elaborado por Consultatio Asset Management (repositorio «IPC online»). El pipeline deja cada día `data/indice/serie_diaria_gba.csv` (columna `01 ALIMENTOS Y BEB. NO ALCOH.` y 11 clases). `npm run ipconline:refresh` lo normaliza en `data/ipc-online/gba.json`; carpeta de origen en `IPC_ONLINE_DIR` (`.env`).
- **Gráficos (Precios):** variación semanal (promedio de la semana del mes / semana anterior − 1) y variación de la media móvil de 30 días corridos al último día de cada semana, con el IPC INDEC Alimentos y bebidas no alcohólicas GBA m/m (`precios.ipc.div.alimentos.gba`) en la última semana de cada mes. Semanas: días 1–7, 8–14, 15–21, 22–28, 29–fin. La semana en curso se muestra más clara. Media móvil solo con la ventana anterior completa.
- **No es el IPC oficial:** estimación propia de alta frecuencia. Solo dashboard.

## Fiscal

- **Fuente:** IMIG base caja (Sector Público Nacional no financiero), metodología vigente de Hacienda: excluye rentas del BCRA y rentas del FGS por títulos del propio sector público; intereses netos de los intrasector público; intereses capitalizados no son gasto (criterio caja).
- **Subtotales:** sumas de partidas publicadas (`src/core/registry/fiscal.ts`). Columnas con cero estructural (combustibles desde 2020, desarrollo social, Fondo Federal Solidario, déficit operativo de empresas en el IMIG) quedan como auxiliares: entran en las sumas, no se muestran solas.
- **Identidades verificadas (129 meses, exactas):** ingresos totales − gasto primario = resultado primario; resultado primario − intereses = resultado financiero. Septiembre 2026: primario 1.427.640 y financiero 977.173 millones de $ (`tests/validation/fiscal-identities.test.ts`).
- **Valores reales («precios de hoy»):** `x × IPC(base) / IPC(t)` con IPC nacional nivel general del INDEC y base = último mes con IPC (`atConstantPrices` en `src/core/transforms.ts`). Sin IPC (antes de dic-2016 o meses sin publicar) → vacío.
- **Variaciones:** partidas → var. % i.a. nominal y real; resultados primario y financiero → **diferencia i.a. en niveles a precios de hoy** (no %). Mes o acumulado del año.

## Agregados monetarios como % del PIB (Monetario → Variables)

- **Oficial (línea continua):** promedio de los saldos diarios publicados en el trimestre ÷ PIB corriente promedio de los últimos 4 trimestres (PIB anual móvil) × 100. BM = serie BCRA 15; M1, M2, M3 = totales de cálculo propio.
- **Estimado (línea punteada):** trimestres posteriores al último PIB publicado: promedio de los saldos disponibles en ese trimestre ÷ último PIB anual móvil. El trimestre en curso es parcial y se marca. Se reemplaza al publicarse el PIB.
- Implementación: `src/web/lib/aggregatesGdp.ts`.

## Laboratorio (`/laboratorio`)

- Catálogo de todas las variables del monitor (registro INDEC + datos.gob.ar + IDECBA, BCRA y caución). **Combustibles excluido** por decisión del usuario. Cada serie se publica como JSON estático en `lab-data/<id>.json` y se descarga a demanda.
- Conversión de frecuencia solo hacia frecuencias más bajas (promedio, último o suma); mensual→trimestral/anual exige períodos completos; diaria→mensual usa lo publicado y marca el último período como posiblemente parcial.
- Precios constantes por IPC nacional convertido a la frecuencia elegida por promedio, base = último período.
- Transformaciones (núcleo de `src/core/transforms.ts` para M/Q/S/A): nivel, var. % vs período anterior, var. % i.a., diferencias, base 100, logaritmo, suma móvil 12 meses / 4 trimestres, acumulado del año. Escalas × 100, ÷ 1.000, ÷ 10⁶, ÷ 10⁹. Dos ejes, escala logarítmica por eje, línea / barras / área.
- Ratios y cálculos (A ÷ B, A × B, A − B, A + B, opcional × 100) sobre períodos comunes, después de convertir y deflactar y antes de transformar.
- La selección se guarda en el navegador del visitante (localStorage). Exporta CSV, PNG y SVG.

## Formato de fuente de todos los gráficos

`Fuente: Consultatio Asset Management en base a <organismos>.` (p. ej. «INDEC», «Secretaría de Hacienda y INDEC», «BCRA y A3 Mercados»). Implementación: `SOURCE_PREFIX` en `src/core/source.ts` y `sourceLineFor` en `src/web/lib/meta.ts`.
