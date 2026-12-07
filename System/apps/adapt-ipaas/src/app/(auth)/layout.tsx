import React from "react";
import Image from "next/image";

/**
 * Split-screen shell for /login and /register.
 * Desktop: ~40% brand panel (top: brand, then hero + copy centred in the remaining height) / ~60% form.
 * Below lg the two panes stack in one column and the large hero mark is hidden.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full flex-col lg:flex-row">
      {/* Brand panel */}
      <aside className="flex flex-col gap-8 bg-cream px-6 py-8 lg:w-[40%] lg:shrink-0 lg:px-12 lg:py-12">
        {/* Top: brand */}
        <div className="flex items-center gap-3">
          <Image src="/adapt-logo.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 object-contain" priority />
          <p className="text-2xl font-bold text-ink">
            ADAPT <span className="text-brand">iPaaS</span>
          </p>
        </div>

        {/* Hero mark + headline + description, centred between the brand row and the panel bottom */}
        <div className="flex flex-1 flex-col justify-center gap-4">
          <Image
            src="/adapt-logo.png"
            alt=""
            width={192}
            height={192}
            className="mb-4 hidden h-48 w-48 object-contain lg:block"
            priority
          />
          <h2 className="text-2xl font-bold leading-tight text-ink lg:text-[28px]">
            One bridge for every health record.
          </h2>
          <p className="max-w-md text-[16px] text-ink-2">
            Move patient data safely between iHOMIS and WAH Hospital, with every transfer logged and checked.
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center bg-surface px-6 py-8 lg:px-16">
        <div className="auth-form w-full max-w-[480px]">{children}</div>
      </main>
    </div>
  );
}
