import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "../globals.css";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = { title: "Estimate", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#1f3a5f", width: "device-width", initialScale: 1 };

/** Client pages (quote, change order, invoice). The language follows the contractor's setting, set on load. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-ivory"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
