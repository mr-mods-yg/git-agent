import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GitAgent",
  description: "Your Personal AI GitHub Assistant",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Allow content to extend into notch/home-indicator areas; the UI pads
  // those regions with env(safe-area-inset-*) where it matters.
  viewportFit: "cover",
  themeColor: "#0d0d0f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col overflow-x-clip">{children}</body>
    </html>
  );
}
