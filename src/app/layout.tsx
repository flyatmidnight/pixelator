import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";
const SITE_SUBTITLE =
  process.env.NEXT_PUBLIC_SITE_SUBTITLE ??
  "Edit Videos & Images Without Uploading";
const SITE_TITLE = `${SITE_NAME} — ${SITE_SUBTITLE}`;
const SITE_DESCRIPTION =
  process.env.NEXT_PUBLIC_SITE_DESCRIPTION ??
  "Edit videos or images in complete privacy. Pixelate or blur faces, add color masks, crop to any aspect ratio, and cut videos right in your browser on Mac, Windows, Android, and iPhone with zero uploads.";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://pixelator.stream",
  ),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "pixelate image online",
    "pixelate video online",
    "crop image online",
    "crop video online",
    "change video aspect ratio",
    "change image aspect ratio",
    "video aspect ratio converter",
    "image aspect ratio converter",
    "16:9 9:16 1:1 crop",
    "cut video online",
    "trim video online",
    "blur video online",
    "blur image online",
    "video pixelator",
    "image pixelator",
    "privacy media editor",
    "blur faces",
    "color mask",
    "client-side video editor",
    "ffmpeg wasm",
  ],
  openGraph: {
    type: "website",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  colorScheme: "dark",
};

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://pixelator.stream"
).replace(/\/$/, "");

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
  },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript and WebAssembly",
    featureList: [
      "Pixelation masks for videos and images",
      "Solid color and blur masks with adjustable corner roundness",
      "Aspect ratio cropping (16:9, 9:16, 1:1, custom)",
      "Video cutting and trimming on a visual timeline",
      "Save frame snapshots as images",
      "100% client-side processing with zero server uploads",
    ],
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  },
];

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
      <head>
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6854605448027178"
          crossOrigin="anonymous"
        />
      </head>
      <body
        className="h-full overflow-hidden overscroll-none bg-[#0a0a0a] text-white antialiased [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
