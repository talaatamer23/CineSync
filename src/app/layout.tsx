import type { Metadata } from "next";
import "./globals.css";
import "./stained-glass.css";

export const metadata: Metadata = {
  title: "CineSync — Real-Time Watch Party",
  description:
    "Watch movies, shows, HLS streams, and YouTube videos together in real-time sync.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full dark antialiased">
      <body className="min-h-full flex flex-col bg-[#07070a] text-zinc-100 selection:bg-rose-500/30 selection:text-rose-100">
        {children}
      </body>
    </html>
  );
}
