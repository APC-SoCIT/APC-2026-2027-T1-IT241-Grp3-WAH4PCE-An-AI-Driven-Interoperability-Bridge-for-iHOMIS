import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ADAPT iPaaS — Healthcare Integration Platform",
  description: "Intelligent Healthcare Data Integration Platform as a Service for the Philippine Local Health Information Exchange (LHIE)",
  icons: {
    icon: '/adapt-logo.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-canvas text-base text-ink antialiased">
        <div className="flex min-h-screen flex-col lg:flex-row">
          {children}
        </div>
      </body>
    </html>
  );
}
