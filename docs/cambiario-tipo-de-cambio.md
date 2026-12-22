# Cambiario → Tipo de cambio

Pestaña `/cambiario` del dashboard (la pestaña `/cambiario/balance` es el Balance cambiario, desde la API Indicadores Cambiarios del BCRA). **Solo dashboard**: nada va a Google Sheets.

## Fuentes y almacenamiento

Las tres series se guardan en `data/monetary` y se actualizan con `npm run monetary:refresh` (tarea diaria). Con `-- --solo-externas` se actualizan solo las fuentes fuera de la API BCRA v4 (caución, ITCRM y CCL).

| Serie | ID | Fuente | Frecuencia | Desde |
|---|---|---|---|---|
| Tipo de cambio mayorista de referencia (Com. A 3500) | `monetario.bcra.5` | API BCRA v4, serie 5 (catálogo monetario, grupo `fx`) | Días hábiles | 04/03/2002 |
| ITCRM diario, base 17/12/2015 = 100 | `monetario.bcra.itcrm` | Planilla `ITCRMSerie.xlsx` del BCRA, hoja «ITCRM y bilaterales» (`src/monetary/itcrm.ts`) | Todos los días del calendario | 01/01/1997 |
| Dólar contado con liquidación, venta | `monetario.ad.ccl` | API ArgentinaDatos `/v1/cotizaciones/dolares/contadoconliqui` (`src/monetary/ccl.ts`) | Días hábiles | 02/01/2013 |

- ITCRM: no está en la API v4. La lectura valida el título de base, el encabezado «ITCRM» y que el 17/12/2015 valga 100; si el BCRA cambia la planilla, la actualización falla y se conserva el último dato. Los últimos meses son provisorios: el BCRA usa la inflación esperada del REM hasta que se publican los IPC, así que se revisan (quedan en `revisions.jsonl`).
- Ante falla de cualquier fuente se conserva el último conjunto válido (marcado «datos anteriores»). Frescura en el encabezado: el ITCRM cuenta como BCRA; ArgentinaDatos es una fuente propia.

## CCL: limpieza de ArgentinaDatos

ArgentinaDatos publica una fila por día del calendario. Al ingerir:

1. Se descartan las filas que repiten exactamente compra y venta de la fila anterior: son copias de fines de semana y feriados. No se arrastran valores. Efecto secundario: también se pierden los días hábiles en los que la fuente no se actualizó (frecuente en 2013 y 2016-2018: entre 10% y 25% de los días hábiles quedan sin CCL).
2. **Desfase desde el 08/09/2026** (`CCL_LAG_FROM` en `src/monetary/fxDefs.ts`): desde esa fecha ArgentinaDatos registra cada cotización con la fecha del día siguiente. Por eso se asigna cada fila al día anterior.
   - Evidencia (verificada el 2026-12-09 con el «mayorista» de la misma API frente al A3500): la variación diaria correlaciona 0,79 con el A3500 del mismo día entre jun-2025 y ago-2026 y 0,08 con el del día anterior. Desde sep-2026 correlaciona 0,40 con el del mismo día y 0,80 con el del día anterior.
   - Desde la semana del 07/09/2026 las cotizaciones de ArgentinaDatos cambian los sábados (CCL y mayorista), algo que no había pasado nunca antes, salvo una vez en 2024.
   - Control: si en las últimas 8 semanas ningún sábado trae una cotización nueva, `monetary:refresh` imprime un aviso. En ese caso la fuente probablemente corrigió el desfase y hay que revisar `CCL_LAG_FROM`.
3. Se descartan sábados y domingos y se guarda el precio de venta.

Dato de la fuente que se conserva: el 12/08/2019 (lunes posterior a las PASO) el CCL de ArgentinaDatos queda por debajo del oficial (brecha −17%).

## Cálculos propios (`src/monetary/fx.ts`)

Se calculan en el navegador a partir de las series almacenadas, para no duplicar datos en la página. El Laboratorio los incluye.

- **Brecha** (%) = 100 × (CCL_t / A3500_t − 1), solo en fechas con ambas cotizaciones. Sus cambios se expresan en puntos porcentuales.
- **Fecha ancla («hoy»)** = última fecha con ITCRM y A3500 publicados. Hoy es el último ITCRM, con unos dos meses de rezago. El ITCRM no se extiende más allá de su último dato.
- **TCRM a precios de hoy, base oficial** = A3500_ancla × ITCRM_t / ITCRM_ancla. Es el tipo de cambio oficial que, en la fecha ancla, daría el mismo tipo de cambio real multilateral que en t. Abarca toda la historia del ITCRM (desde 1997).
- **TCRM a precios de hoy, base CCL** = TCRM base oficial_t × CCL_t / A3500_t. Equivale a recalcular el ITCRM con el CCL en lugar del oficial (ITCRM_t × CCL_t / A3500_t) y llevarlo a pesos CCL de la fecha ancla. Requiere ITCRM, A3500 y CCL del mismo día (desde 2013).
- En la fecha ancla, las dos series coinciden con el A3500 y el CCL de ese día.

## Gráficos

Los gráficos usan `MonetaryChartPanel`, con frecuencia diaria o mensual (promedio o cierre), variaciones, base 100, CSV, PNG y SVG. En vista diaria, las series con calendarios distintos (el ITCRM incluye fines de semana; el CCL tiene días sin dato) se unen entre sus propias fechas (`connectGaps`). Esto afecta solo al trazo: la tabla y el CSV muestran los días sin dato vacíos.
