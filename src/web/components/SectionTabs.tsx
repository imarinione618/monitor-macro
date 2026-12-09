import Link from 'next/link';

interface Tab { href: string; label: string }

/** Pestañas de una sección con subrutas (una página por pestaña, para no cargar los datos de todas). */
export function SectionTabs({ label, tabs, active }: { label: string; tabs: Tab[]; active: string }) {
  return (
    <nav className="section-tabs" aria-label={label}>
      <ul>
        {tabs.map((t) => (
          <li key={t.href}>
            <Link href={t.href} aria-current={t.href === active ? 'page' : undefined} className={t.href === active ? 'is-active' : undefined}>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export const CAMBIARIO_TABS: Tab[] = [
  { href: '/cambiario', label: 'Tipo de cambio' },
  { href: '/cambiario/balance', label: 'Balance cambiario' },
];
