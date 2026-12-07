import type { ReactNode } from 'react';
import Sidebar from './Sidebar';

/** Navigation + main content area shared by every signed-in page. */
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      {/*
        Skip link (WCAG 2.4.1). It is `position: fixed` and parked off-screen until a keyboard user tabs to it.
        Do NOT switch it back to `sr-only` (absolute + 1px): after every sign-in redirect or page change Next.js
        focuses the first element that is not fixed/sticky, which was this link, so it popped up visibly in the
        top-left corner. Next skips fixed elements, so focus now moves on to the page content instead.
      */}
      <a
        href="#main"
        className="fixed left-3 top-3 z-50 -translate-y-[200%] rounded-lg border border-line-strong bg-white px-4 py-3 font-semibold text-ink focus:translate-y-0"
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
