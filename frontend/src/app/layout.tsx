import type { Metadata, Viewport } from "next";
// Fonts are bundled from npm (no download from Google at build time).
import "@fontsource/noto-sans-gujarati/400.css";
import "@fontsource/noto-sans-gujarati/600.css";
import "@fontsource/noto-sans-gujarati/700.css";
import "@fontsource/noto-serif-gujarati/500.css";
import "@fontsource/noto-serif-gujarati/700.css";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { LANG_KEY } from "@/lib/langKey";
import { LangDom } from "@/lib/lang";


const api = process.env.NEXT_PUBLIC_API_URL || "";

export const metadata: Metadata = {
  title: "રાજપૂત નાડોદા પરિવાર · Rajput Nadoda Parivar",
  description: "Private community directory. Members only.",
  robots: { index: false, follow: false },
  // Other sites see only this site's address, never the page (links carry one-time tokens).
  // OpenStreetMap's map tiles need at least that much.
  referrer: "strict-origin-when-cross-origin",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#8f1d0e" };

// Set the chosen language before the page paints, so it doesn't flicker (see lib/lang.tsx).
// Only "gu" or "en"; an old saved "both" becomes Gujarati.
const langScript = `try{document.documentElement.dataset.lang=localStorage.getItem("${LANG_KEY}")==="en"?"en":"gu"}catch(e){document.documentElement.dataset.lang="gu"}`;

// Limits what the page may load or talk to (the site is static, so this is set here rather than as a header).
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src 'self' ${api}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="gu" data-lang="gu" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: langScript }} />
        {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={csp} />}
      </head>
      <body className="min-h-screen font-sans text-ink antialiased">
        <Nav />
        <main className="mx-auto max-w-5xl px-4 pb-20 pt-6">{children}</main>
        <Footer />
        <LangDom />
      </body>
    </html>
  );
}
