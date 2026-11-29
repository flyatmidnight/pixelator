import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "pixelator",
  description:
    "A fast, browser-based video editing tool for drawing pixelation masks and cutting videos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full overflow-hidden overscroll-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ colorScheme: "dark" }}
      suppressHydrationWarning
    >
      <body
        className="h-full overflow-hidden overscroll-none bg-[#0a0a0a] text-white antialiased [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
