'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navItems = [
  { href: '/', shortLabel: 'Home', label: 'Dashboard', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg> },
  { href: '/save', shortLabel: 'New record', label: 'New Patient Record', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg> },
  { href: '/records', shortLabel: 'Records', label: 'Records', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg> },
  { href: '/wahtermelon', shortLabel: 'Wahtermelon', label: 'Send to Wahtermelon', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg> },
  { href: '/request', shortLabel: 'Request', label: 'Request Data', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> },
  { href: '/incoming-requests', shortLabel: 'Incoming', label: 'Incoming Requests', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"/></svg> },
  { href: '/inbox', shortLabel: 'Received', label: 'Received Records', icon: <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l3 3 3-3"/></svg> },
];

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

/** Selected: soft tinted fill, crisp border, bold text. */
const stateClass = (active: boolean) =>
  active
    ? 'border-accent bg-accent-tint font-bold text-accent-hover'
    : 'border-transparent font-medium text-[#374151] hover:bg-[#f3f4f6]';

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-white">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-[16px] font-bold leading-tight text-text-primary">iHOMIS</p>
        <p className="text-[14px] leading-tight text-text-secondary">IHOMIS-001 · HL7 v2</p>
      </div>
    </div>
  );
}

/** Desktop sidebar, plus a top header and bottom tab bar below the `lg` breakpoint. */
export default function PortalSidebar() {
  const pathname = usePathname();
  const bottomNavRef = useRef<HTMLElement>(null);

  // The tab bar scrolls sideways on narrow phones, so keep the current tab in view.
  useEffect(() => {
    const nav = bottomNavRef.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  return (
    <>
      {/* Desktop: light sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col border-r border-border bg-white lg:flex">
        <div className="border-b border-border px-5 py-4">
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
                className={`flex min-h-[44px] shrink-0 items-center gap-3 rounded-lg border-[1.5px] px-3 text-[15px] ${stateClass(active)}`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile: compact top bar */}
      <header className="sticky top-0 z-30 flex min-h-[56px] items-center border-b border-border bg-white px-4 py-2 lg:hidden">
        <Brand />
      </header>

      {/* Mobile: bottom navigation */}
      <nav ref={bottomNavRef} aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-border bg-white px-2 py-1.5 lg:hidden">
        {navItems.map(item => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`flex min-h-[56px] min-w-[72px] flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border-[1.5px] px-2 text-[14px] leading-tight focus-visible:outline-offset-[-2px] ${stateClass(active)}`}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
