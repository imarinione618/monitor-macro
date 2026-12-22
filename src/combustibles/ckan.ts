/**
 * Recursos del portal CKAN de la Secretaría de Energía (package_show). Sin dependencias de Node.
 *
 * Tras la migración del portal (nov-2026) los IDs de recurso y los nombres de archivo cambiaron; por eso
 * las URLs no se fijan: se eligen del catálogo por ID conocido y, si no está, por nombre del recurso.
 */
import { SURTIDOR_HISTORICO_RESOURCE_IDS, SURTIDOR_VIGENTES_RESOURCE_IDS } from './defs';

export interface CkanResource { id: string; name: string; url: string; last_modified?: string | null }

/** Nombre en minúsculas, sin tildes ni espacios repetidos (para comparar nombres de recursos). */
export const normalizeName = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Primer recurso cuyo ID está en `ids` (en ese orden de preferencia) o, si ninguno, el único que cumple `byName`. */
export function findResource(resources: CkanResource[], ids: readonly string[], byName: (normalized: string) => boolean): CkanResource | null {
  for (const id of ids) {
    const hit = resources.find(r => r.id === id);
    if (hit) return hit;
  }
  const matches = resources.filter(r => byName(normalizeName(r.name)));
  return matches.length === 1 ? matches[0]! : null;
}

/** Recursos «Precios en Surtidor - Resolución 314/2016» (vigentes) y «Precios Historicos». */
export function pickSurtidorResources(resources: CkanResource[]): { vigentes: CkanResource | null; historico: CkanResource | null } {
  return {
    vigentes: findResource(resources, SURTIDOR_VIGENTES_RESOURCE_IDS, n => n.includes('surtidor') && n.includes('314') && !n.includes('historic')),
    historico: findResource(resources, SURTIDOR_HISTORICO_RESOURCE_IDS, n => n.includes('historic')),
  };
}

/** Lee `result.resources` de una respuesta de package_show. */
export function parsePackageShow(body: unknown, label: string): CkanResource[] {
  const b = body as { success?: boolean; result?: { resources?: unknown } } | null;
  const resources = b?.success ? b.result?.resources : undefined;
  if (!Array.isArray(resources)) throw new Error(`${label}: respuesta inesperada`);
  return resources.filter((r): r is CkanResource => !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.url === 'string' && r.url !== '');
}
