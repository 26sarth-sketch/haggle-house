import type { Metadata, Viewport } from "next";
import { Geist_Mono, Lilita_One, Nunito } from "next/font/google";
import "./globals.css";

// Nunito: rounded, friendly body text. Lilita One: chunky cartoon font for titles and numbers.
const geistSans = Nunito({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const display = Lilita_One({
  variable: "--font-display",
  weight: "400",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Haggle House",
  description: "A pawn-shop haggling game where every customer is an AI agent.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2a1d14",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
