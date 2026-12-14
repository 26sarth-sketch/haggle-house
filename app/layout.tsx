import type { Metadata, Viewport } from "next";
import { Barlow, Geist_Mono, Patua_One } from "next/font/google";
import "./globals.css";

// Patua One: a sturdy slab, like painted shop signs and price tags. Barlow: plain, clear body text.
const geistSans = Barlow({
  weight: ["500", "600", "700", "800"],
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const display = Patua_One({
  variable: "--font-sign",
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
  viewportFit: "cover", // draw behind the notch; each scene keeps its buttons clear of it
  themeColor: "#0f0906",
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
