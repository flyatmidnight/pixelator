import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "pixelator",
  description:
    "A fast, browser-based video editing tool for drawing pixelation masks and cutting videos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
