'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const iconProps = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

const navItems: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: '/', label: 'Dashboard',
    icon: <svg {...iconProps}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>,
  },
  {
    href: '/transactions', label: 'Transactions',
    icon: <svg {...iconProps}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>,
  },
  {
    href: '/mapper', label: 'Data Mapper',
    icon: <svg {...iconProps}><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>,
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

  return (
    <>
      {/* Desktop: light sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col border-r border-line-soft bg-white lg:flex">
        <div className="border-b border-line-soft px-5 py-4">
          <Brand />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          {navItems.map(item => {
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
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line-soft bg-white px-2 py-1.5 lg:hidden">
        {navItems.map(item => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`mx-0.5 flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] text-[14px] ${
                active
                  ? 'border-brand bg-brand-tint font-bold text-brand-hover'
                  : 'border-transparent font-medium text-pending-fg'
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
