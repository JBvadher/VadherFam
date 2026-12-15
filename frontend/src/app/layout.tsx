import type { Metadata, Viewport } from "next";
import { Noto_Sans_Gujarati, Noto_Serif_Gujarati } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";

const sans = Noto_Sans_Gujarati({ subsets: ["gujarati", "latin"], weight: ["400", "600", "700"], variable: "--font-sans-gu" });
const serif = Noto_Serif_Gujarati({ subsets: ["gujarati", "latin"], weight: ["500", "700"], variable: "--font-serif-gu" });

const api = process.env.NEXT_PUBLIC_API_URL || "";

export const metadata: Metadata = {
  title: "વાઢેર પરિવાર · Vadher Parivar",
  description: "Private family directory. Members only.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#5e171c" };

// Limits what the page may load or talk to (the site is static, so this is set here rather than as a header).
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self' ${api}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="gu" className={`${sans.variable} ${serif.variable}`}>
      <head>
        {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={csp} />}
      </head>
      <body className="min-h-screen font-sans text-ink antialiased">
        <Nav />
        <main className="mx-auto max-w-5xl px-4 pb-20 pt-6">{children}</main>
        <footer className="border-t border-gold-300/50 py-6 text-center text-xs text-muted">
          <div className="font-serif text-sm text-gold-700">❖ વાઢેર પરિવાર ❖</div>
          Private family directory · Only for approved family members · Every search is recorded
        </footer>
      </body>
    </html>
  );
}
