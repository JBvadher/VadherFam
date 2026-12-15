import type { Metadata, Viewport } from "next";
import { Noto_Sans_Gujarati } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";

const font = Noto_Sans_Gujarati({ subsets: ["gujarati", "latin"], weight: ["400", "600", "700"] });

export const metadata: Metadata = {
  title: "વાઢેર પરિવાર · Vadher Parivar Directory",
  description: "Private family directory. Members only.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#c2410c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="gu">
      <body className={`${font.className} bg-stone-50 text-stone-900 antialiased`}>
        <Nav />
        <main className="mx-auto max-w-5xl px-4 pb-16 pt-4">{children}</main>
      </body>
    </html>
  );
}
