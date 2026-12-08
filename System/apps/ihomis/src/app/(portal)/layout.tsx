'use client';
import PortalSidebar from '@/components/Sidebar';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Skip link: kept `fixed` so Next.js does not focus it after a page change */}
      <a href="#main" className="fixed left-3 top-3 z-50 -translate-y-[200%] rounded-lg border border-border-strong bg-white px-4 py-3 font-semibold text-text-primary focus:translate-y-0">
        Skip to main content
      </a>
      <PortalSidebar />
      <main id="main" className="min-w-0 flex-1 overflow-x-auto pb-20 lg:pb-0">
        <div className="p-4 sm:p-6">{children}</div>
      </main>
    </div>
  );
}
