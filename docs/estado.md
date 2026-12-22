# Estado del proyecto

_Última actualización: 2026-12-22_

## Operativo y verificado contra servicios reales

| Componente | Estado |
|---|---|
| **Ingesta API INDEC** | 14 datasets. 142 series (137 de la API + 5 derivadas); 3 series del IPI minero incorporadas y verificadas el 2026-11-04. |
| **Google Sheets** | **Fuera de uso desde 2026-12-22** (decisión del usuario: no los usa). La actualización diaria ya no corre `sheets:sync`; los 4 documentos quedan con los datos de su última sincronización. El código (`src/sheets/`, `npm run sheets:*`) sigue en el repositorio. |
| **Dashboard** | Sitio estático (`out/`) con datos reales; secciones con pestañas en Monetario (tres) y Cambiario (tipo de cambio y balance cambiario); subruta y escaneo de secretos OK. Publicación mediante GitHub Pages. |
| **BCRA / Monetario** | 85 series oficiales, 440.224 observaciones reales; ingesta y catálogo independientes de Sheets. Incluye Otros198 y cálculos con componentes vigentes para resúmenes discontinuados en mayo. |
| **Validación** | Más de 50 cifras contrastadas con informes del INDEC y con variaciones publicadas por la API: coinciden dentro del redondeo. Hallazgos A1, A3, A4 y B2 corregidos; A2 documentado. Ver `docs/validacion.md`. |
| **Pruebas** | 663 pruebas aprobadas y 6 omitidas en CI (run 41902449530, 2026-11-04): core, ingest, monetary, sheets, web, validation; build estático y TypeScript OK. |

### Documentos de Google Sheets (fuera de uso)
Los 4 documentos (Actividad, Mercado laboral, Precios, Comercio exterior) están en Mi unidad del usuario. Sus IDs y links están en `config/sheets.local.json`, archivo local que no se publica.

### Dashboard publicado
https://imarinione618.github.io/monitor-macro/ (GitHub Pages, repositorio público `imarinione618/monitor-macro`).

### Ampliación monetaria — 2026-11-04

- Tres pestañas: Tasas; Depósitos y Préstamos; Variables Monetarias. Tarjetas monetarias en Resumen y estado BCRA en Fuentes.
- Frecuencia diaria/mensual, promedio/cierre, nominal/real ARS, base100, variaciones por calendario, ratios y composición con fechas comunes. Tasas en p.p./pb, sin convertir convenciones.
- Exportaciones CSV/PNG/SVG comparten datos visibles; PNG4800×2700 comprobado en navegador e inspeccionado visualmente, SVG probado mediante render real. Fondo blanco y convención/fuente incorporadas.
- Actualización independiente con caché, lock, conservación ante falla y revisiones históricas. Script Windows publica `data/store` y `data/monetary`; Sheets conserva únicamente su integración INDEC anterior. No se escribió en la planilla de referencia ni en otros Sheets durante esta ampliación.
- Pendientes: series992/893 y1494 con metadata inconsistente; composición pública USD y cuasimonedas2003/04. Los derivados y cortes incompletos están identificados.
- Ver [validación](monetario-validacion.md), [catálogo](monetario-catalogo.md), [metodología](monetario-metodologia.md), [instrumentos elegibles](monetario-instrumentos.md) y [auditoría de referencias](monetario-referencias.md).
- No se disparó la tarea diaria completa ampliada porque incluye escrituras Sheets preexistentes. Se verificaron por separado ingesta BCRA real, fallas/revisiones simuladas, sintaxis de scripts y build.

### Base monetaria + instrumentos con Repo BCRA (v2) — 2026-11-04

- Commits `e44fa24` (rótulo «Repo BCRA» para la serie 198 «Otros», selección de instrumentos simplificada) y `f3e644a` (Repo incluido en total y composición).
- Definición: 1248 + 1258 + 1260 + 1262 hasta el 14/07/2025; desde el 15/07/2025 se suma la 198. Antes de esa fecha Repo aporta cero por exclusión de cobertura, no por saldo observado. Detalle en [instrumentos elegibles](monetario-instrumentos.md).
- Último total con Repo: **48.892.144,28 millones ARS al 30/10/2026** (última fecha común de los componentes).
- Publicado y verificado en el sitio (`/monetario/` muestra Repo BCRA) el 2026-11-04 a las 17:02 (hora de Buenos Aires).
- **Incidente de publicación:** el run [41896612896](https://github.com/imarinione618/monitor-macro/actions/runs/41896612896) (`f3e644a`) falló dos veces en `deploy`: Pages quedó en `updating_pages` y `deploy-pages` cortó a los 10 min. El build y las pruebas estaban bien, el artefacto pesaba 8 MB (igual que antes) y GitHub no tenía incidentes declarados. Se resolvió con un run manual nuevo ([41902449530](https://github.com/imarinione618/monitor-macro/actions/runs/41902449530), `0e9b7a9`), que desplegó en 33 s. Procedimiento en [despliegue §4](despliegue.md#4-dashboard-publicado-github-pages).
- La copia duplicada `one618-logo-asset-management.svg` subida a la raíz en el commit `0e9b7a9` se borró; el sitio usa `public/one618-logo-asset-management.svg`.

Publicación inicial completada el 2026-11-04:
- Repositorio público creado y rama `main` sincronizada con GitHub.
- [Primer despliegue de GitHub Actions](https://github.com/imarinione618/monitor-macro/actions/runs/41866798897) finalizado correctamente: pruebas, exportación estática, escaneo y publicación.
- Verificación local: TypeScript sin errores y 608/608 pruebas aprobadas; build con `SITE_BASE_PATH=/monitor-macro`.
- Verificación del sitio público: las 6 rutas y los 17 recursos JS/CSS referenciados responden HTTP 200. No se realizó una nueva inspección visual interactiva (el navegador automatizado no estaba disponible).
- Los archivos versionados se comprobaron contra las credenciales locales y los IDs de Sheets: sin coincidencias. No se subieron secretos a GitHub.

### Fuentes externas, Fiscal, agregados/PIB y Laboratorio — 2026-11-06

- **Solo dashboard** (nada en Google Sheets). Detalle en [fuentes externas](fuentes-externas.md) y [combustibles](combustibles.md).
- **Actividad:** PIB (constante original y desestacionalizado, corriente, deflactor), oferta y demanda (constantes, corrientes, desestacionalizadas), VAB por letra (constante y corriente), hasta 2026-T2; supermercados, mayoristas y shoppings (índices y M$), hasta ago-2026; restaurantes CABA (IDECBA), hasta sep-2026. Fuente: CSV de datos.gob.ar (más completos que la API JSON) y XLSX del IDECBA.
- **Precios:** IPCBA (nivel general empalmado desde 2012-07, bienes/servicios, estacionales/regulados/resto, 13 divisiones), hasta oct-2026. Combustibles: mediana diaria en surtidor (Res. 314, desde 2018, hasta 02/11/2026) con quiebre de cobertura desde jul-2025 (YPF casi no informa) y promedio mensual ponderado por volumen (Res. 1104, desde 2016, hasta sep-2026).
- **Fiscal (sección nueva):** IMIG base caja, partidas y subtotales, nominal y a precios de hoy (IPC nacional); var. i.a. nominal y real por partida; resultados como diferencia i.a. en niveles reales. Identidades contables exactas en 129 meses; sep-2026 coincide con lo publicado.
- **Monetario:** BM, M1, M2 y M3 como % del PIB corriente (promedio trimestral ÷ PIB anual móvil) con línea punteada estimada para los trimestres posteriores al último PIB (hoy 2026-T3 completo y 2026-T4 en curso).
- **Laboratorio (pestaña nueva):** 409 variables (sin combustibles), conversión de frecuencia, deflactado por IPC, transformaciones, escalas, dos ejes, ratios y exportación.
- **Fuente de todos los gráficos:** «Fuente: Consultatio Asset Management en base a …» (desde el 2026-12-11; antes, «one618 en base a»). Se define en `src/core/source.ts`.
- **Actualización diaria:** `data:refresh` incluye las fuentes externas; se agregó `combustibles:refresh` a la tarea de Windows (`scripts/update.ps1`, código de salida 5 si falla), a `scripts/update.mjs`, al workflow opcional y al disparador de Pages (`data/combustibles/**`).
- Publicado (commit `12dc979`) y verificado en el sitio el 2026-11-06: las 7 rutas y los JSON del Laboratorio responden 200. El primer deploy cortó por timeout de Pages (`syncing_files`); un run manual nuevo desplegó bien. Ver [despliegue §4](despliegue.md#4-dashboard-publicado-github-pages).
- Validación: 1274 pruebas aprobadas, TypeScript y build estático con subruta OK; exportaciones de los gráficos nuevos inspeccionadas visualmente. Sitio comprimido ≈13 MB (la página Monetario ya pesaba ~25 MB de HTML antes de estos cambios).

### Caución A3 + gráfico Repo/caución/TAMAR — 2026-11-06

- Nueva fuente de mercado: tasa de caución a 1 día de **A3 Mercados** (índice I.CAUCION), desde el endpoint público que usa la función de Apps Script `TasaCaucion1DiaHistoricas`. 482 cierres diarios (07/11/2024 → 05/11/2026). Módulo `src/monetary/caucion.ts`; serie `monetario.a3.caucion` en `data/monetary`. Descarga completa en cada corrida, revisiones en `revisions.jsonl`, conservación ante falla. Se actualiza dentro de `npm run monetary:refresh` (tarea diaria incluida, sin cambios en scripts).
- Tasas → «Tasas pasivas, de mercado y de referencia»: caución agregada y seleccionada por defecto.
- Tasas → nuevo segundo gráfico «Repo BCRA, tasa de caución y TAMAR»: Repo 198 en área (eje izq., billones de ARS = millones ÷ 10⁶), caución y TAMAR en líneas (eje der., % TNA). Eje temporal: cada serie en sus propias fechas, sin completar días. Vista inicial: desde el 1/1 del año del último dato; CSV/PNG/SVG y tabla con el mismo modelo.
- Validación: 682 pruebas aprobadas (incluye las nuevas de caución y del gráfico combinado), TypeScript y build estático OK; exportación con datos reales inspeccionada visualmente. No se tocó Google Sheets.

### Formato de gráficos descargados (PNG/SVG) — 2026-11-17

- Pedido del usuario, «como si estuviera armado en Excel»: **12,7 × 7,62 cm**, sin bordes ni líneas internas (sin grilla; en apiladas, sin separador blanco), **Arial**, título 12 pt (sin negrita), subtítulo 10 pt, resto 7 pt (ejes, leyenda, etiquetas, fuente), títulos centrados. Leyenda centrada; trazos de 1,5 pt.
- Implementación única en `src/web/lib/exportStyle.ts`, usada por los 6 constructores (series INDEC, cortes, Monetario, Repo/caución/TAMAR, Laboratorio, Combustibles, Agregados/PIB). Lienzo 480 × 288 px a 96 px/pulg. → los pt coinciden con Office.
- PNG a 300 dpi (1500 × 900 px) con la resolución grabada en el archivo (chunk pHYs): se inserta en Word/PowerPoint directo con 12,7 × 7,62 cm. SVG de 480 × 288 px (mismo tamaño en Office).
- Subtítulo corto en la descarga (pedido del usuario): solo medida, unidad y moneda (p. ej. «% TNA · ARS»; Repo/tasas: «Saldo en billones de ARS y tasas en % TNA»; INDEC: «Var. % interanual» o la unidad si es nivel). Los detalles (ajuste estacional, base, frecuencia, sector, nominal, período cubierto, método) van al pie como «Nota: …», antes de la fuente. No se aclara el eje: ya está en la leyenda. En cortes por período el mes queda en el subtítulo. Pantalla, tabla y CSV conservan el subtítulo completo.
- Margen derecho de 28 px en el área de trazado: la última fecha del eje X ya no se corta.
- La vista en pantalla no cambia. Validación: 1280 pruebas aprobadas, TypeScript y build estático OK; exportaciones renderizadas e inspeccionadas visualmente (líneas, apiladas, corte, doble eje, título largo en dos líneas).

### Rango de fechas personalizado — 2026-11-17

- Todos los gráficos de series (INDEC, Fiscal, consumo, Balance cambiario…) suman «Personalizado» a los botones de rango y dos selectores **Desde / Hasta** con cualquier período de la historia disponible para la transformación elegida. Muestran el tramo visible; al cambiarlos el rango pasa a «Personalizado». Lo mismo en Agregados/PIB (trimestres) y Combustibles (fechas).
- Solo cambia la ventana: los valores son los de «Todo» (las transformaciones se calculan sobre la serie completa, p. ej. la suma de 12 meses del primer mes visible usa los 11 anteriores). Implementación: `visibleWindow`/`availablePeriods` en `src/web/lib/chartModel.ts`, control `PeriodRange` en `src/web/components/controls.tsx`. Pruebas en `tests/web/custom-range.test.ts`.

### Balance cambiario (BCRA vía datos.gob.ar) — 2026-11-17

- Nueva sección `/cambiario` (menú «Balance cambiario»). Fuente: CSV del catálogo SSPM de datos.gob.ar, datasets **182.1** (balance cambiario), **184.1** (cobros y pagos por bienes por sector) y **185.1** (cobros y pagos por tipo de servicio). Mensual, millones de USD, desde enero de 2003; último dato publicado en datos.gob.ar: agosto de 2026. 127 series (`src/core/registry/cambiario.ts`, tema `cambiario`), dentro de `npm run data:refresh` como las demás fuentes externas. **Solo dashboard** (no va a Sheets).
- Contenido: cuadro de mes / acumulado / 12 meses con diferencia interanual; resultado (cuenta corriente + capital y financiera + no informado = variación de reservas por transacciones, apiladas); variación de reservas (transacciones, ajuste por pase y valuación, contable); cuenta corriente por componente; cobros y pagos brutos; cuenta capital y financiera por concepto; FAE de personas humanas y empresas (compras, ventas y neto); intereses, utilidades y dividendos; cortes por sector (bienes) y por tipo (servicios) con evolución.
- Signos publicados por el BCRA (positivo = ingreso neto de divisas). Ceros publicados (meses sin operaciones) se conservan como dato; «Concepto no informado» existe desde jul-2017 y «Otros servicios» desde sep-2016 (antes, vacío).
- Identidades verificadas en toda la historia (`tests/validation/cambiario-identities.test.ts`). El total de la apertura por sector (184.1) difiere levemente del cobro/pago del balance (182.1) en 2003–2012 y en oct-2025: se aclara en la nota de la serie.
- Gráficos que mezclan ingresos y egresos (FAE, cobros y pagos, evolución por sector/tipo): pagos y egresos con signo negativo, solo en la visualización.

### Incidencia en la inflación por división (IPC) — 2026-11-17

- Precios incorpora un gráfico **cascada** «Incidencia en la inflación general por división»: aporte en p.p. de las 12 divisiones COICOP a la variación mensual del IPC nacional, de mayor a menor, cada una desde el acumulado previo, cerrando en la inflación del mes; selector de mes y 2 decimales (`src/web/lib/ipcWaterfall.ts`, `IpcWaterfallPanel`).
- Fórmula pedida por el usuario: `100 × ponderación × (IPCdivisión_t − IPCdivisión_t−1) / IPCgeneral_t−1`. Ponderaciones nacionales de dic-2016 (archivo del usuario `ponderadores_ipc.xls`, columna Nacional = ponderaciones regionales × peso de cada región; suman 0,9999955). Estimación propia, no incidencia publicada.
- Verificado con el store real: la suma de las 12 incidencias reproduce la variación mensual del nivel general con diferencias ≤ 0,08 p.p. desde 2017 (≤ 0,02 p.p. en los últimos 12 meses) (`tests/web/ipc-division-incidence.test.ts`). Se calcula al generar el dashboard: sin nueva ingesta ni cambios en Sheets.
- Pendiente opcional: la API publica `Incidencia_m` del IPC; comparar con las publicadas si están para el total nacional por división.

### Estacionalidad de la demanda de dinero (Monetario) — 2026-11-17

- Monetario → Variables Monetarias: «Estacionalidad de la demanda de dinero». Barras por mes calendario con la **variación % mensual real promedio del M2 privado** (cálculo propio BCRA 17 + 69 + 94 + 95), deflactado por el IPC nacional del INDEC.
- Controles: últimos 3 / 5 / 10 años (los N valores más recientes de cada mes), todos, o rango de años Desde/Hasta; saldo promedio mensual o de fin de mes; año de comparación (por defecto el último). Tabla, CSV, PNG y SVG.
- Usa `prepareSeries` (misma lógica de Monetario: meses parciales excluidos, sin imputar). Historia real desde ene-2017 (el IPC base dic-2016 no permite antes): nov y dic promedian 9 años con «últimos 10». Implementación: `src/web/lib/moneySeasonality.ts`, `src/web/components/MoneySeasonalityPanel.tsx`; pruebas en `tests/web/money-seasonality.test.ts`.

### Cambiario → Tipo de cambio — 2026-12-09

- El menú «Balance cambiario» pasa a llamarse **Cambiario** y tiene dos pestañas (subrutas): **Tipo de cambio** (`/cambiario`, nueva) y **Balance cambiario** (`/cambiario/balance`, mismo contenido que antes). El Resumen suma tarjetas de Cambiario. **Solo dashboard**, nada en Sheets.
- Series nuevas en `data/monetary`, dentro de `monetary:refresh` (tarea diaria, sin cambios en scripts):
  - A3500: serie 5 de la API BCRA v4, desde 2002. 6.066 obs.
  - ITCRM diario: planilla `ITCRMSerie.xlsx` del BCRA, desde 1997. 10.881 obs.; último dato: 16/10/2026.
  - CCL (venta): API de ArgentinaDatos, desde 2013. 3.138 obs.
  - `-- --solo-externas` actualiza solo caución, ITCRM y CCL.
- Gráficos:
  - Nominal: A3500 y CCL.
  - Brecha CCL/oficial: %, cambios en p.p.
  - ITCRM.
  - **ITCRM a precios de hoy, base oficial y base CCL**: ancla en el último ITCRM con A3500. Hoy 16/10/2026: 1.514,57 (oficial) y 1.620,50 (CCL).
  - Todos con diaria/mensual, CSV, PNG y SVG. El Laboratorio incluye las 3 series y las 3 derivadas. ArgentinaDatos aparece como fuente en el encabezado.
- **Hallazgo de datos:** desde el 08/09/2026 ArgentinaDatos fecha cada cotización un día después. Lo confirman la correlación de su «mayorista» con el A3500 del día anterior y que sus cotizaciones cambien los sábados. Se corrige asignando cada fila al día anterior, y el refresh avisa si el patrón desaparece. También se descartan fines de semana y repeticiones exactas (feriados): no se arrastran valores. Detalle en [cambiario-tipo-de-cambio](cambiario-tipo-de-cambio.md).
- Refactor: `refreshCaucion` usa el actualizador genérico `src/monetary/standalone.ts`, compartido con ITCRM y CCL. Monetario excluye las series `fx` (su HTML no crece). `/cambiario` pesa ~1 MB.
- Validación: 1.704 pruebas aprobadas (nuevas en `tests/monetary/fx.test.ts`). TypeScript y build estático OK. Páginas renderizadas en Edge headless e inspeccionadas.

### Balance cambiario desde la API del BCRA — 2026-12-22

- La pestaña **Cambiario → Balance cambiario** deja de leer los CSV 182.1/184.1/185.1 de datos.gob.ar y pasa a la **API Indicadores Cambiarios v1 del BCRA** (`https://api.bcra.gob.ar/indicadorescambiarios/v1`, [documentación](https://www.bcra.gob.ar/documentacion-apis/?fileName=indicadorescambiarios-v1)). Menos rezago: balance y servicios por tipo hasta **sep-2026** y cobros/pagos de bienes por sector hasta **oct-2026** (datos.gob.ar llegaba a ago-2026).
- Tres feeds (`bcra.balance_cambiario`, `bcra.mc_sectores`, `bcra.mc_conceptos`) con cargador propio (`src/external/bcraCambiario.ts`): un pedido por mes y árbol; mes no publicado = todos los montos en 0 (o `[]` en sectores). Caché en `data/cache/bcra-cambiario` (fuera de git): se vuelven a pedir los últimos 24 meses si el caché tiene más de 12 h; el resto, solo con `--full`. Historia completa (desde 2003) en ~30 s.
- **IDs sin cambios** (127 series); cambia `source.key`: suma con signo de códigos de la API (p. ej. capital y financiera = `2003+3014`; pagos del árbol «sectores» = `-0/1003`). El maestro de sectores responde HTTP 500: el código de cada sector se mapeó contra el CSV 184.1 (coincidencia exacta en toda la historia; «Otros del SPNF» = sectores 22 + 29).
- **Diferencias con el CSV anterior** (la API trae la versión vigente del BCRA): sectores idénticos; en el balance, revisiones históricas sobre todo en 2003–2012 y reclasificaciones entre conceptos financieros (canje / otros movimientos / FAE del sector financiero, y en 2024-07, 2025-01 y 2025-07 entre «otras operaciones del sector público» e intereses) con totales de reservas iguales. «Pagos de servicios: total» ahora es la suma de la apertura por tipo (difiere de los egresos de servicios del balance; nota en la serie). Los ~11.600 registros de revisión de este cambio de fuente (casi todos redondeo a 4 decimales) se quitaron de `revisions.jsonl`.
- Identidades verificadas con la API (`tests/validation/cambiario-identities.test.ts`); la cuenta financiera tiene hasta 5,2 millones de USD de redondeo (jul-2022). Tests del cliente en `tests/external/bcra-cambiario.test.ts` con respuestas reales mínimas.
- El encabezado informa estos feeds dentro de «BCRA».

### IPC online propio (alimentos, GBA) en Precios — 2026-12-22

- Dos gráficos nuevos arriba de todo en **Precios**, réplica de la hoja GBA de `Visualización.xlsx` (repositorio «IPC online»): **variación semanal** y **media móvil de 30 días vs. INDEC m/m (cierre de mes)**. Ventanas 13/26/52 semanas/todo (26 por defecto), tabla, CSV, PNG y SVG.
- Datos: `serie_diaria_gba.csv` del pipeline del IPC online (tarea «IPC online diario», 12:00; el CSV queda listo ≈12:55). `npm run ipconline:refresh` lo copia a `data/ipc-online/gba.json` (todas las columnas), registra revisiones en `revisions.jsonl` y conserva el último dato si el CSV falta, tiene otro formato, retrocede o perdió historia. Carpeta de origen: `IPC_ONLINE_DIR` en `.env` (por defecto, la ruta de OneDrive del usuario). **Solo dashboard.**
- Cálculos en `src/core/transforms.ts` (`weeklyAverages`, `weeklyChange`, `movingAverageChange`): semanas del mes 1–7, 8–14, 15–21, 22–28, 29–fin; promedio de los días con dato. Coinciden con el Excel en todas las semanas comparables. Diferencia deliberada: la media móvil exige la ventana anterior de 30 días completa (el Excel calculaba ago Sem 1 con ventana parcial); la primera barra es ago-26 Sem 5.
- Referencia INDEC: serie nueva `precios.ipc.div.alimentos.gba` (API INDEC, familia `ipc_divisiones_regiones`). m/m ago–nov 2026: 1,42 / 2,23 / 1,87 / 0,21 % (el Excel tenía oct y nov redondeados a 1,9 y 0,2).
- Agregado a `scripts/update.ps1` (código de salida 6 si falla), `scripts/update.mjs`, al disparador de Pages (`data/ipc-online/**`), a Fuentes y al encabezado («IPC online»).
- Horario: la tarea del monitor pasó de 12:00 a **13:30** (2026-12-22) para tomar el CSV del día.

### Sin Google Sheets, IPC por categorías corregido y tarea a las 13:30 — 2026-12-22

- **Google Sheets fuera de uso:** `sheets:sync` se quitó de `scripts/update.ps1` (también el parámetro `-SkipSheets`; el código de salida 2 queda sin uso), de `scripts/update.mjs` y de la plantilla `deploy/github-actions/update.yml` (sin secrets de Google). El conector sigue en el repositorio, inactivo.
- **IPC núcleo, regulados y estacionales (nacional):** la tarea del 22/12 terminó con «fallas de ingesta» porque el INDEC renombró el clasificador `Estacional, Núcleo y Regulados` → `Estacionales, Núcleo y Regulados` (historia completa dic-16 a nov-26 con el nombre nuevo; códigos N/R/E y descripciones sin cambios). Selectores corregidos en `src/core/registry/precios.ts` (los IDs no cambian) y en la fixture real `tests/fixtures/real/ipc-nacional.json`. `data:check -- --dataset ipc_nacional`: 26/26 OK. `data:refresh -- --dataset ipc_nacional`: +nov-26 en las tres series, sin revisiones del histórico.
- **Tarea de Windows** «MonitorMacroAR - Actualizacion» reprogramada a las **13:30** (`scripts/schedule-windows.ps1 -Time 13:30`, ahora también el valor por defecto). Próxima: 2026-12-23 13:30.

## Actualización programada
- **Incidente Combustibles 2026-11-27 → 2026-12-22 (corregido el 22/12):** `combustibles:refresh` falló todos los días desde el 27/11 (primero `fetch failed`, desde el 04/12 HTTP 404 en las tres descargas); las 16 series quedaron con el dato del 26/11 (surtidor hasta 23/11, EESS hasta oct-2026) marcadas `stale`, y el workflow de Pages avisaba «falló la última consulta en 16 de 16 componentes».
  - **Causa:** migración del portal datos.energia.gob.ar a CKAN 2.11. Cambiaron los IDs de dataset y de recurso (surtidor `1c181390…` → `ae44cdea…`; vigentes `80ac25de…` → `3805dd67…`; histórico `f8dda0d5…` → `d73d28c3…`; EESS vigente `3cbdd364…` → `8bce8a6b…`, ahora llamado «Precios EESS 2025 ») y los archivos llevan un sufijo numérico (`…_237.csv`). Las URLs estaban fijas en el código. Los slugs de los datasets y el formato de los CSV (columnas, fechas, productos) no cambiaron.
  - **Corrección:** las URLs de surtidor se resuelven en cada corrida con `package_show?id=precios-en-surtidor` (como ya se hacía con la Res. 1104), eligiendo el recurso por ID conocido y, si no está, por nombre (`src/combustibles/ckan.ts`). Si el catálogo no responde se usan las URLs conocidas (actualizadas en `defs.ts`). El vigente EESS se reconoce por ID, por «… desde …» o por ser un «Precios EESS AAAA» posterior a 2024, y nunca se toma como anual. IDs de series sin cambios. Tests nuevos en `tests/combustibles/` (1730/1730 OK en la suite).
  - **Corrida real 22/12:** reconciliación con el histórico (3,38 M filas) + vigentes → surtidor hasta **15/12/2026** (último evento 16/12 08:30; el portal no actualizó vigentes después del 16/12); EESS hasta **nov-2026**. 0 series `stale`. 102 revisiones: 6 de surtidor (cambios intermedios de nov-2026 que solo trae el histórico, ±1 $/l) y 96 de EESS (declaraciones tardías en el vigente republicado, |Δ| ≤ 0,03%, y oct-2026 que estaba incompleto: n 3.415 → 3.785, hasta −0,6%).
- **Incidente BCRA 2026-11-20/24 (corregido el 24/11):** `monetary:refresh` falló todos los días desde el 20/11 (último dato BCRA: 17-19/11; la tarea terminó con código 4) por dos cambios de la API v4 en el catálogo `/monetarias`:
  1. `metadata.resultset.count` pasó a informar las filas **restantes desde el offset** (4037 → 1037 → 37) en vez del total; el cliente exigía el mismo `count` en cada página («Paginación del catálogo BCRA inconsistente»). Ahora acepta ambas semánticas, ancladas al total de la primera página. El endpoint de observaciones sigue informando el total.
  2. El catálogo creció a 4037 variables; 115 nuevas (IDs 1951–4020) traen `ultFechaInformada: null`. Antes una sola fila con fechas inválidas invalidaba todo el catálogo; ahora las fechas se validan solo para las series que se usan (`refresh.ts`). Ninguna de las 85 series propias está afectada.
  - Corrida manual 24/11: BCRA 85/85 (326 revisiones acumuladas), INDEC sin caché 434/434 con 21 períodos nuevos (EMAE sep-2026, publicado después de la corrida de las 12:00) y 996 revisiones (re-estimación del EMAE desestacionalizado/tendencia-ciclo), Sheets OK. Tests en `tests/monetary/ingest.test.ts`.
- **Manual 2026-11-17:** el 16/11 fallaron IDECBA (IPCBA y restaurantes, `fetch failed` en ambos intentos) y Combustibles (surtidor Res. 314, `fetch failed`); se conservaron los últimos datos. Corrida manual completa (`scripts/update.ps1`) el 17/11 a las 09:41: 307/307 series OK, BCRA 85/85, surtidor actualizado hasta 13/11, Sheets OK, push OK — **Fin OK**.
- **Activa y verificada:** tarea de Windows "MonitorMacroAR - Actualizacion", diaria a las **13:30** (hora de Buenos Aires; 12:00 hasta el 2026-12-22).
  - Hace la ingesta (INDEC, externas, BCRA, combustibles, IPC online) y publica: commit y push de `data/` (desde 2026-12-22 ya no sincroniza Sheets), y GitHub Actions regenera el dashboard. La ingesta y Sheets se probaron con un disparo manual el 2026-11-04 a las 11:49: 13/13 datasets, 139/139 series, Sheets OK, resultado 0. La publicación se verificó por separado con el primer despliegue enlazado arriba.
  - La tarea apunta a la nueva carpeta local. Próxima ejecución confirmada al finalizar la publicación: 2026-11-05 a las 12:00.
  - Si un push falla, la siguiente corrida vuelve a intentar los commits pendientes aunque no haya datos nuevos. Los errores de preparación del commit no se ocultan con un push exitoso. Se verificaron 5 escenarios simulados de publicación y fallo sin modificar datos ni Sheets reales.
  - Log en `data/runs/update-AAAA-MM-DD.log`. Estado: `scripts/schedule-windows.ps1 -Status`.
  - **Solo corre con el equipo encendido.** Si estaba apagado a las 13:30, corre al encenderlo.
- **Incidente 2026-11-10/11:**
  - 10/11: la ingesta INDEC terminó con un crash nativo de Node (código -1073740791) al arrancar. Quedó un lock vencido, que la corrida siguiente reemplazó sola.
  - 11/11: la API respondió HTTP 503 PGRST002 (caché de esquema de PostgREST caída) con `Retry-After: 0`. El cliente tomaba ese 0 literal y agotaba los 4 reintentos en milisegundos.
    - Corregido: `Retry-After` ahora es un piso del backoff (`src/ingest/client.ts`, con test).
    - `scripts/update.ps1` reintenta la ingesta una vez a los 10 minutos si falla.
    - Ingesta manual el 11/11 por la tarde: 14/14 OK.
  - 11/11: Sheets devolvió `invalid_grant` en los 4 documentos. El refresh token de OAuth se creó el 04/11 y falló a los 7 días, lo que coincide con una app de OAuth en modo "Prueba" de Google Cloud. **Requiere `npm run sheets:auth`.** Para que no vuelva a vencer, publicar la app ("En producción") en la pantalla de consentimiento de OAuth.
- **Publicación tolerante a fallas (2026-11-11):**
  - Una ingesta fallida ya no frena el deploy de GitHub Pages. El test de invariantes solo avisa.
  - En el workflow, `scripts/check-freshness.ts` emite un `::warning::` por cada fuente con fallas.
  - El encabezado del dashboard muestra la última consulta exitosa **por fuente**: INDEC, datos.gob.ar, IDECBA, BCRA (incluye el balance cambiario), A3 Mercados, Combustibles e IPC online. Si el último intento falló, la fuente aparece en rojo con ⚠ (`src/web/server/freshness.ts`).
- **Lista para activar (no activa):** GitHub Actions (`deploy/github-actions/update.yml`) para actualizar con el equipo apagado. Ver `docs/despliegue.md`.

## Cambios del dashboard — 2026-11-04
- IPI minero incorporado en Actividad con sus tres ajustes; 116 meses por serie (ene-2017 a ago-2026), sin huecos ni nulos. Se incorpora a las próximas actualizaciones automáticas.
- Notas y enlaces metodológicos retirados del pie de los gráficos; las exportaciones tampoco incluyen notas. Se conserva la fuente y la documentación técnica en el repositorio.
- Cortes interanuales (incluidos acumulados interanuales): barras y valores de tabla positivos azules, negativos magenta, cero gris; el nivel general siempre gris. Misma regla en PNG/SVG.
- Logo SVG de one618 Asset Management en el encabezado de todas las páginas, enlazado al resumen, con adaptación al tema oscuro y a pantallas pequeñas. Servido desde `public/` respetando la subruta de GitHub Pages.
- Paleta violeta-rojo: prioridad a magenta `#E32D91`, azul `#1A4CC8` y gris `#969696`, también en exportaciones y minigráficos del resumen.
- Precios incorpora barras apiladas de contribución mensual estimada: núcleo azul, estacionales gris y regulados magenta. Fórmula confirmada por el usuario: `100 × peso × (IPCcategoría_t − IPCcategoría_t−1) / IPCgeneral_t−1` (p.p.).
- Pesos conservados exactamente (0,679236; 0,113209; 0,208047). Se informa que suman 1,000492 y que los aportes estimados pueden diferir de la inflación general; no se presentan como incidencias oficiales.
- Se calcula al generar el dashboard a partir de los índices existentes, con la función compartida de transformaciones. No requiere una nueva ingesta ni modifica los documentos de Sheets.
- Validación: 614 pruebas aprobadas; build estático con subruta y chequeo de tipos correctos; 15 verificaciones posteriores de exportación sin secretos y layout de Sheets aprobadas. Tabla de 24 meses, gráfico y colores comprobados en navegador local.

## Decisiones pendientes del usuario
1. **Actualización con el equipo apagado:** mover la ingesta a GitHub Actions (`deploy/github-actions/update.yml`) si hace falta. Implica guardar el token del INDEC como secret del repositorio; el IPC online propio seguiría dependiendo de este equipo.
2. **Rubros de exportación:** integrar la serie mensual del ICA de datos.gob.ar (fuente INDEC, coincide exactamente con las planillas del INDEC) para tener PP/MOA/MOI/CyE con lo confidencial asignado.

## Ubicación
El proyecto vive en una carpeta local fuera de OneDrive desde el 2026-11-04. La carpeta anterior se conserva como respaldo y ya no se usa para las actualizaciones.

## Limitaciones conocidas
- **No disponibles:** ISAC, utilización de la capacidad instalada, índices de precios y cantidades de comercio, términos del intercambio. (PIB, demanda agregada y encuestas de comercio se toman de datos.gob.ar.)
- **SIPA y RIPTE:** son fuentes oficiales complementarias, no del INDEC, y no están integradas.
- **Rubros de exportación:** en la API no incluyen lo confidencial y difieren de los del informe ICA (A2).
- **Combustibles diarios:** desde jul-2025 la muestra excluye casi toda YPF (sube el nivel por composición); la regla de 90 días reduce la muestra en congelamientos de precios (2020, 2021-22). Ver [combustibles](combustibles.md).
- **Página Monetario:** ~25 MB de HTML por los datos diarios embebidos (preexistente); candidata a carga a demanda como el Laboratorio.
- **Socios comerciales:** las sumas por país subestiman el comercio por el secreto estadístico (`s`).
- **Fecha de publicación:** la API no la expone; las revisiones se detectan comparando corridas.
- **Tamaño de páginas:** el HTML de `/comercio` y `/actividad` pesa ~600 KB porque envía la historia completa.

## Próximos pasos sugeridos
- **Series disponibles todavía no incorporadas:** aperturas del IPI minero, tendencia-ciclo por bloque del IPI manufacturero, subsectores públicos de salarios (121/122), incidencias publicadas del IPC (hoy se estiman), hogares 1 y 3 de las canastas.
- **Fuentes complementarias:** SIPA y RIPTE (datos.gob.ar / MTEySS), como módulo separado.
- **Dashboard:** recortar del lado del servidor la historia enviada al navegador según el rango.
- **Pendientes de baja severidad de la validación:** B3, B4 y B5.
