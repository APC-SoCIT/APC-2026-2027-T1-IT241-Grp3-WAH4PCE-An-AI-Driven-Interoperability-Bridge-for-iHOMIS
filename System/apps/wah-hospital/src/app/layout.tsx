import type { Metadata } from "next";
import "./globals.css";
import WAHSidebar from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "WAH Hospital — Wireless Access for Health",
  description: "WAH Hospital Prototype System using PH Core HL7 FHIR R4 for the ADAPT LHIE Healthcare Data Exchange",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased">
        <div className="flex min-h-screen flex-col lg:flex-row">
          {/* Skip link: kept `fixed` so Next.js does not focus it after a page change */}
          <a href="#main" className="fixed left-3 top-3 z-50 -translate-y-[200%] rounded-lg border border-border-strong bg-white px-4 py-3 font-semibold text-text-primary focus:translate-y-0">
            Skip to main content
          </a>
          <WAHSidebar />
          <main id="main" className="min-w-0 flex-1 overflow-x-auto pb-20 lg:pb-0">
            <div className="p-4 sm:p-6">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
