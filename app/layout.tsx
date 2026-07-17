import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Nuage — Comprendre une vidéo en un regard",
  description: "Transformez une vidéo YouTube en nuage de concepts, résumé et carte de preuves GPT‑5.6 reliée aux timestamps.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: { title: "Nuage — Une longue vidéo, quelques mots suffisent", description: "Explorez une vidéo par ses concepts, ses moments et ses preuves GPT‑5.6.", type: "website", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Nuage — Une longue vidéo, quelques mots suffisent" }] },
  twitter: { card: "summary_large_image", title: "Nuage", description: "Voir l’essentiel. Aller au moment juste.", images: ["/og.png"] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
