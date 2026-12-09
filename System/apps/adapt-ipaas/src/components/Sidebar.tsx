'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useBatch1Visibility } from './Batch1VisibilityContext';

const iconProps = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

interface NavItem {
  href: string;
  label: string;
  mobileLabel?: string;
  icon: ReactNode;
}

const mainNavItems: NavItem[] = [
  {
    href: '/', label: 'Dashboard',
    icon: <svg {...iconProps}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>,
  },
  {
    href: '/transactions', label: 'Transaction Logs', mobileLabel: 'Transactions',
    icon: <svg {...iconProps}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>,
  },
  {
    href: '/mapper', label: 'Data Mapper',
    icon: <svg {...iconProps}><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>,
  },
];

const batch1NavItems: NavItem[] = [
  {
    href: '/providers', label: 'Providers',
    icon: <svg {...iconProps}><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" /></svg>,
  },
  {
    href: '/practitioners', label: 'Practitioners',
    icon: <svg {...iconProps}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
  },
  {
    href: '/apikeys', label: 'API Keys',
    icon: <svg {...iconProps}><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></svg>,
  },
  {
    href: '/logs', label: 'System Logs',
    icon: <svg {...iconProps}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></svg>,
  },
  {
    href: '/settings', label: 'Settings',
    icon: <svg {...iconProps}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>,
  },
];

const logoutIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

async function signOut() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
}

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(href));
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Image src="/adapt-logo.png" alt="" width={compact ? 32 : 40} height={compact ? 32 : 40} className="shrink-0 object-contain" priority />
      <div className="min-w-0">
        <p className="text-[16px] font-bold leading-tight text-ink">ADAPT iPaaS</p>
        {!compact && <p className="text-[14px] leading-tight text-ink-2">Integration Platform</p>}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const { hidden: hideBatch1 } = useBatch1Visibility();
  const visibleItems = hideBatch1 ? mainNavItems : [...mainNavItems, ...batch1NavItems];

  return (
    <>
      {/* Desktop: light sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col border-r border-line-soft bg-white lg:flex">
        <div className="border-b border-line-soft px-5 py-4">
          <Brand />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          {mainNavItems.map(item => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-lg border-[1.5px] px-3 text-[15px] ${
                  active
                    ? 'border-brand bg-brand-tint font-bold text-brand-hover'
                    : 'border-transparent font-medium text-pending-fg hover:bg-[#f3f4f6]'
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}

          {!hideBatch1 && (
            <>
              <div className="my-2 border-t border-line-soft pt-3">
                <p className="px-3 pb-1 text-[12px] font-bold uppercase tracking-wider text-ink-2">
                  Gateway (Batch 1)
                </p>
              </div>
              {batch1NavItems.map(item => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[44px] items-center gap-3 rounded-lg border-[1.5px] px-3 text-[15px] ${
                      active
                        ? 'border-brand bg-brand-tint font-bold text-brand-hover'
                        : 'border-transparent font-medium text-pending-fg hover:bg-[#f3f4f6]'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </Link>
                );
              })}
            </>
          )}
        </nav>
        <div className="border-t border-line-soft p-3">
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-danger-bd hover:bg-danger-bg"
          >
            {logoutIcon}
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile: compact top bar */}
      <header className="sticky top-0 z-30 flex min-h-[56px] items-center justify-between border-b border-line-soft bg-white px-4 lg:hidden">
        <Brand compact />
        <button
          type="button"
          onClick={signOut}
          className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-[14px] font-medium text-danger-bd hover:bg-danger-bg"
        >
          {logoutIcon}
          Sign out
        </button>
      </header>

      {/* Mobile: bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-line-soft bg-white px-2 py-1.5 lg:hidden">
        {visibleItems.map(item => {
          const active = isActive(pathname, item.href);
          const mobileText = item.mobileLabel ?? item.label;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[56px] min-w-[74px] flex-1 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-[1.5px] px-1 text-center ${
                active
                  ? 'border-brand bg-brand-tint font-bold text-brand-hover'
                  : 'border-transparent font-medium text-pending-fg'
              }`}
            >
              {item.icon}
              <span className="w-full truncate text-[11px] leading-tight">{mobileText}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
