import type { Metadata, Viewport } from "next";
import { Anek_Bangla, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
});

const anekBangla = Anek_Bangla({
  subsets: ["bengali"],
  variable: "--font-bangla",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-code",
  display: "swap",
});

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
    <html
      lang="bn"
      className={`${plusJakartaSans.variable} ${anekBangla.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-sky-50/60 font-sans text-slate-900 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
