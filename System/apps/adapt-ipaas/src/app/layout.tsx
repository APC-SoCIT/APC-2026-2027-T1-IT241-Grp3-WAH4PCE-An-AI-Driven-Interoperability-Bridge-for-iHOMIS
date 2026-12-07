import type { Metadata } from "next";
import "./globals.css";
import { getHideBatch1Tabs } from "@/lib/batch1";
import { Batch1VisibilityProvider } from "@/components/Batch1VisibilityContext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ADAPT iPaaS — Healthcare Integration Platform",
  description: "Intelligent Healthcare Data Integration Platform as a Service for the Philippine Local Health Information Exchange (LHIE)",
  icons: {
    icon: '/adapt-logo.png',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialHidden = await getHideBatch1Tabs();

  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-canvas text-base text-ink antialiased">
        <Batch1VisibilityProvider initialHidden={initialHidden}>
          <div className="flex min-h-screen flex-col lg:flex-row">
            {children}
          </div>
        </Batch1VisibilityProvider>
      </body>
    </html>
  );
}
