import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { DemoBanner, Header } from "@/components/Header";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const space = Space_Grotesk({ variable: "--font-space", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: "PesisirAI · Screen mockups",
  description: "Clickable screen mockups for PesisirAI, a coastal planning decision-support MVP. Demo data only.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${space.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Header />
        <DemoBanner />
        <div className="flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
