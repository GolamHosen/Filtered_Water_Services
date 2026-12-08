import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "নাচোল ২০ লিটার জার পানি — অর্ডার ও নিবন্ধন",
  description: "নাচোল, চাঁপাইনবাবগঞ্জে ২০ লিটার জারের বিশুদ্ধ খাবার পানি — নিবন্ধন, অর্ডার ও হোম ডেলিভারি।",
  applicationName: "নাচোল জার পানি",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "নাচোল জার পানি",
  },
};

export const viewport: Viewport = {
  themeColor: "#0284c7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Extensions (e.g., ColorZilla's cz-shortcut-listen) inject attributes onto html/body pre-hydration; shallow flag leaves children checked.
    <html lang="bn" suppressHydrationWarning>
      <body className="min-h-screen bg-sky-50/60 text-slate-900 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
