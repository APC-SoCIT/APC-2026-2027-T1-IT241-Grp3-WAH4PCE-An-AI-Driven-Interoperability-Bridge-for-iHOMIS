import type { ReactNode } from 'react';
import Sidebar from './Sidebar';

/** Navigation + main content area shared by every signed-in page. */
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold"
      >
        Skip to main content
      </a>
      <Sidebar />
      <main id="main" className="min-w-0 flex-1 p-4 pb-20 sm:p-6 sm:pb-20 lg:pb-6">
        {children}
      </main>
    </>
  );
}
