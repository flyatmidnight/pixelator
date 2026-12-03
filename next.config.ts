import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NODE_ENV === "production" ? "export" : undefined,
  images: { unoptimized: true },
  ...(process.env.NODE_ENV === "development"
    ? {
        async headers() {
          return [
            {
              source: "/editor",
              headers: [
                {
                  key: "Cross-Origin-Opener-Policy",
                  value: "same-origin",
                },
                {
                  key: "Cross-Origin-Embedder-Policy",
                  value: "credentialless",
                },
              ],
            },
            {
              source: "/editor/:path*",
              headers: [
                {
                  key: "Cross-Origin-Opener-Policy",
                  value: "same-origin",
                },
                {
                  key: "Cross-Origin-Embedder-Policy",
                  value: "credentialless",
                },
              ],
            },
            {
              source: "/_next/:path*",
              headers: [
                {
                  key: "Cross-Origin-Embedder-Policy",
                  value: "credentialless",
                },
              ],
            },
            {
              source: "/ffmpeg/:path*",
              headers: [
                {
                  key: "Cross-Origin-Embedder-Policy",
                  value: "credentialless",
                },
              ],
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
