/**
 * npm run ipconline:refresh [-- --archivo <ruta al CSV>]
 * Copia y normaliza serie_diaria_gba.csv del pipeline del IPC online en data/ipc-online.
 * La carpeta de origen se configura con IPC_ONLINE_DIR (.env); ver src/ipconline/store.ts.
 * Código de salida 1 si no se pudo actualizar (se conservan los datos anteriores).
 */
import 'dotenv/config';
import { refreshIpcOnline } from './store';

const args = process.argv.slice(2);
const i = args.indexOf('--archivo');
const sourceFile = i >= 0 ? args[i + 1] : undefined;
if (args.some((a, k) => a.startsWith('--') && a !== '--archivo') || (i >= 0 && !sourceFile)) {
  console.error('Uso: npm run ipconline:refresh [-- --archivo <ruta al CSV>]');
  process.exitCode = 1;
} else {
  try {
    const r = refreshIpcOnline({ sourceFile });
    if (r.ok) console.log(`IPC online GBA: actualizado · ${r.message} · días nuevos: ${r.newDates} · revisiones: ${r.revisions}`);
    else { console.error(`IPC online GBA: falló (${r.message}); se conserva el último dato${r.lastDate ? ` (hasta ${r.lastDate})` : ''}.`); process.exitCode = 1; }
  } catch (e) {
    console.error(`IPC online GBA: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  }
}
