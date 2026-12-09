import type { Metadata } from 'next';
import { FxDashboard } from '@/web/components/FxDashboard';
import { PageIntro } from '@/web/components/PageIntro';
import { CAMBIARIO_TABS, SectionTabs } from '@/web/components/SectionTabs';
import { formatDateTimeAR, formatNumber } from '@/web/lib/format';
import { monetaryDate } from '@/web/lib/monetaryChartModel';
import { getFxCards, getFxPageData } from '@/web/server/fx';
import '../monetario/monetary.css';

// Sitio estático: se genera con los datos de data/monetary al momento del build (npm run build).
export const dynamic = 'force-static';
export const metadata: Metadata = { title: 'Cambiario — Tipo de cambio' };

export default function TipoDeCambioPage() {
  const { series, updatedAt, error } = getFxPageData();
  const cards = getFxCards();
  return (
    <>
      <PageIntro title="Cambiario">
        <p>
          Tipo de cambio oficial (mayorista de referencia, Comunicación A 3500 del BCRA), contado con liquidación (ArgentinaDatos), brecha entre ambos y tipo de
          cambio real multilateral del BCRA, también expresado en pesos de hoy. Cada serie conserva sus propias fechas: no se completan días sin cotización.
        </p>
      </PageIntro>
      <SectionTabs label="Pestañas de Cambiario" tabs={CAMBIARIO_TABS} active="/cambiario" />

      {error && <p className="notice notice-stale" role="status">Actualización: {error}. Se muestran los datos disponibles.</p>}

      {cards.length > 0 && (
        <section aria-label="Últimos datos de tipo de cambio" className="block">
          <div className="kpi-grid">
            {cards.map((c) => (
              <article key={c.id} className={`kpi${c.stale ? ' is-stale' : ''}`}>
                <h3 className="kpi-name">{c.label}</h3>
                <p className="kpi-value">{c.value === null ? 'Sin datos' : `${formatNumber(c.value, c.decimals)}${c.unit === '%' ? ' %' : ''}`}</p>
                <p className="kpi-label">{c.unit === '%' ? 'CCL / A3500 − 1' : c.unit} · {c.date ? monetaryDate(c.date) : 'sin fecha'}</p>
                <p className="kpi-foot">{c.org} · Consultado: {formatDateTimeAR(c.retrievedAt)}{c.stale ? ' · Datos anteriores' : ''}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="monetary-dashboard">
        <FxDashboard series={series} asOf={updatedAt ?? undefined} />
      </div>
    </>
  );
}
