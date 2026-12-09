import 'dotenv/config';
import { refreshMonetary } from './refresh';
import { MONETARY_CATALOG } from './catalog';
import { refreshCaucion } from './caucion';
import { refreshItcrm } from './itcrm';
import { refreshCcl } from './ccl';

const args = process.argv.slice(2);
const selected = args.find(arg => arg.startsWith('--ids='))?.slice(6).split(',').map(Number);
const soloExternas = args.includes('--solo-externas');
const unknown = args.filter(arg => arg !== '--full' && arg !== '--solo-externas' && !arg.startsWith('--ids='));
if (unknown.length || (selected && soloExternas) || selected?.some(id => !MONETARY_CATALOG.some(def => def.bcraId === id))) {
  console.error('Uso: npm run monetary:refresh -- [--full] [--ids=44,7,...] [--solo-externas]');
  process.exitCode = 1;
} else {
  (async () => {
    if (!soloExternas) {
      const result = await refreshMonetary({ full: args.includes('--full'), ...(selected ? { catalog: MONETARY_CATALOG.filter(def => selected.includes(def.bcraId)) } : {}) });
      console.log(`BCRA: ${result.outcomes.filter(o => o.ok).length}/${result.outcomes.length} series actualizadas; ${result.revisions} revisiones.`);
      if (!result.ok) process.exitCode = 1;
    }
    // Fuentes fuera de la API BCRA v4 (caución A3, ITCRM en planilla, CCL de ArgentinaDatos): independientes
    // entre sí; se actualizan en la corrida completa (no con --ids). Una falla no frena a las demás.
    if (!selected) {
      for (const [label, run] of [['A3 caución', refreshCaucion], ['BCRA ITCRM (planilla)', refreshItcrm], ['ArgentinaDatos CCL', refreshCcl]] as const) {
        try {
          const outcome = await run();
          console.log(`${label}: ${outcome.ok ? 'actualizado' : 'falló; se conserva el último dato'}; ${outcome.revisions} revisiones.`);
          if (!outcome.ok) process.exitCode = 1;
        } catch (error) {
          console.error(`${label}: ${error instanceof Error ? error.message : String(error)}`);
          process.exitCode = 1;
        }
      }
    }
  })().catch(error => { console.error(`Actualización BCRA: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; });
}
