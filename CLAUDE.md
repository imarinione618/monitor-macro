# CLAUDE.md — Monitor macro Argentina (API INDEC → Google Sheets + dashboard)

Idioma del proyecto: **español** (UI, docs, mensajes de CLI, nombres de pestañas). Código e identificadores en inglés/español técnico según ya existe.

## Arquitectura (una sola capa de datos)

```
API INDEC (JWT) ─▶ src/ingest (cliente, paginación, normalización, revisiones)
datos.gob.ar CSV / IDECBA XLSX / BCRA API Indicadores Cambiarios ─▶ src/ingest/external.ts (feeds de src/core/feeds.ts; solo dashboard)
BCRA (API v4 + planilla ITCRM) + A3 caución + ArgentinaDatos CCL ─▶ src/monetary → data/monetary · Energía ─▶ src/combustibles → data/combustibles (solo dashboard)
IPC online propio (CSV local serie_diaria_gba.csv) ─▶ src/ipconline → data/ipc-online (solo dashboard)
                     └─▶ data/store (JSON normalizado + manifest + revisions.jsonl)
                            ├─▶ src/sheets  (4 Google Sheets — FUERA DE USO desde 2026-12-22, no se sincroniza)
                            └─▶ src/app + src/web (dashboard Next.js → sitio estático out/ → GitHub Pages)
```

- `src/core/` — **contratos compartidos**. Cambios acá afectan a ingesta, Sheets y dashboard.
  - `types.ts` (modelo), `periods.ts` (períodos canónicos), `transforms.ts` (ÚNICA implementación de transformaciones económicas), `views.ts` (tablas anchas compartidas), `datasets.ts` (endpoints), `registry/` (series), `store.ts` (persistencia).
- El navegador **nunca** recibe el token de INDEC ni credenciales de Google. Nada de `NEXT_PUBLIC_` para secretos. `src/core/store.ts` usa `node:fs`: solo servidor/CLI.

## Reglas económicas (no negociables)

- Período de referencia ≠ fecha de publicación ≠ fecha de consulta (`retrievedAt`).
- Faltante = `null`, nunca 0. No interpolar, no arrastrar, no redondear lo almacenado.
- Comparaciones por calendario (`shiftPeriod`), nunca por posición de fila.
- No mezclar frecuencias, ajustes estacionales ni bases. Sin desestacionalización propia.
- Tasas → diferencias en p.p.; saldos → diferencias absolutas; índices/flujos → %.
- Variación m/m o t/t de **actividad** solo sobre serie desestacionalizada (`allowedTransforms`).
- Ventas/valores nominales no son volumen. Comercio exterior: USD corrientes, X FOB, M CIF.
- EPH = 31 aglomerados urbanos, no total nacional.
- Incidencias: usar las publicadas o la descomposición 100 × ponderación × Δsubíndice / nivel general_t−1 (identificada como estimación propia); nunca ponderador × variación.

## Convenciones

- IDs de serie estables `<tema>.<familia>.<apertura>[.<ajuste>]`: **nunca renombrar** (son claves de columnas en Sheets).
- Período canónico: `2024-03`, `2024-Q1`, `2024-S1`, `2024`. Fecha representativa = primer día del período.
- Selectores del registro = valores exactos de columnas de la API (verificados con `npm run data:check`).
- Fixtures sintéticos solo en `data/store-fixtures/` (`DATA_MODE=fixtures`), siempre marcados `synthetic`.
  Respuestas reales mínimas para tests en `tests/fixtures/real/` (sin credenciales).
- Escrituras de archivos atómicas (`writeJsonAtomic`). Ingesta con lock (`data/.lock`).
- Secretos solo en `.env` / `.secrets/` (gitignored). Nunca loguear tokens ni ponerlos en URLs.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run data:refresh` | Descarga y normaliza INDEC + fuentes externas (incremental + revisiones). `-- --full` reconciliación completa; `-- --solo-externas`, `-- --feed <id>` |
| `npm run monetary:refresh` | BCRA + caución A3 + ITCRM + CCL (data/monetary). `-- --solo-externas` solo caución/ITCRM/CCL |
| `npm run combustibles:refresh` | Precios de combustibles, Secretaría de Energía (data/combustibles). `-- --full` reconstruye |
| `npm run ipconline:refresh` | IPC online propio (alimentos GBA) desde el CSV del pipeline «IPC online» (`IPC_ONLINE_DIR`) a data/ipc-online |
| `npm run data:discover` | Lista dimensiones reales por endpoint (docs/catalogo-dimensiones.md) |
| `npm run data:check` | Verifica que cada selector del registro identifique exactamente 1 serie |
| `npm run sheets:auth` | OAuth de usuario (una vez) |
| `npm run sheets:sync` | Escribe los 4 Google Sheets (fuera de uso: no está en la actualización diaria). `-- --dry-run` genera vista previa local |
| `npm run dev` / `build` / `start` | Dashboard: desarrollo / sitio estático en `out/` / servir `out/` |
| `npm run test` | Vitest |
| `npm run fixtures:generate` | Store sintético para desarrollo |

## Estado y documentación

- Estado vivo del proyecto: `docs/estado.md` (avances, bloqueos, próximos pasos). Actualizar al cerrar cada tarea.
- Cobertura por indicador: `docs/cobertura.md`. Metodología: `docs/metodologia.md`.
- Tipo de cambio (A3500, ITCRM, CCL, brecha, TCRM a precios de hoy; desfase de ArgentinaDatos): `docs/cambiario-tipo-de-cambio.md`.
- Agregar una serie: `docs/agregar-serie.md`. Fuentes externas, Fiscal, agregados/PIB y Laboratorio: `docs/fuentes-externas.md`.
- **Google Sheets está fuera de uso** (2026-12-22): la actualización diaria (`scripts/update.ps1`, 13:30) ya no lo sincroniza. Si se reactivara, solo recibe series de la API INDEC (y derivadas).
- Fuente de gráficos: «Fuente: Consultatio Asset Management en base a <organismos>.» (`SOURCE_PREFIX` en `src/core/source.ts`, `sourceLineFor`).
