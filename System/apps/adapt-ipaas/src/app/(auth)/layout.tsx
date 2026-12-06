import React from "react";
import Image from "next/image";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full flex-col lg:flex-row">
      {/* Brand panel: warm cream, stacks above the form on phones */}
      <aside className="flex flex-col justify-center gap-4 bg-cream px-6 py-8 lg:w-1/2 lg:px-16 lg:py-12">
        <div className="flex items-center gap-3">
          <Image src="/WAH_logo.png" alt="" width={40} height={40} className="shrink-0 object-contain" priority />
          <p className="text-[18px] font-bold text-ink">ADAPT iPaaS</p>
        </div>
        <Image
          src="/WAH_logo.png"
          alt=""
          width={160}
          height={160}
          className="hidden h-40 w-40 object-contain lg:block"
          priority
        />
        <h2 className="text-2xl font-bold text-ink lg:text-3xl">One bridge for every health record.</h2>
        <p className="max-w-md text-[16px] text-ink-2">
          Move patient data safely between iHOMIS and WAH Hospital, with every transfer logged and checked.
        </p>
        <span className="w-fit rounded-full border border-line-strong bg-white px-3 py-1 text-[14px] font-medium text-ink">
          Authorized staff only
        </span>
      </aside>

      {/* Form panel */}
      <main className="flex flex-1 items-center justify-center bg-white px-6 py-8 lg:px-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
