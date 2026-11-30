import { ImageResponse } from "next/og";

export const dynamic = "force-static";

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? "Pixelator";
const SITE_SUBTITLE =
  process.env.NEXT_PUBLIC_SITE_SUBTITLE ??
  "Edit Videos & Images Without Uploading";

export const alt = `${SITE_NAME} — ${SITE_SUBTITLE}`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        backgroundColor: "#0a0a0a",
        color: "#ffffff",
        fontFamily: "sans-serif",
        backgroundImage:
          "radial-gradient(circle at 85% 20%, rgba(37, 99, 235, 0.22), transparent 45%), radial-gradient(circle at 15% 85%, rgba(59, 130, 246, 0.14), transparent 40%)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "16px",
        }}
      >
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "12px",
            backgroundColor: "#2563eb",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "26px",
            fontWeight: 700,
          }}
        >
          P
        </div>
        <span
          style={{
            fontSize: "28px",
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: "#e5e7eb",
          }}
        >
          pixelator
        </span>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          maxWidth: "920px",
        }}
      >
        <div
          style={{
            fontSize: "64px",
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.03em",
          }}
        >
          {SITE_SUBTITLE}
        </div>
        <div
          style={{
            fontSize: "28px",
            lineHeight: 1.4,
            color: "#9ca3af",
          }}
        >
          Pixelate or blur faces, apply color masks, crop to any aspect ratio,
          cut clips, and save snapshots locally—zero server uploads.
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "16px",
        }}
      >
        {[
          "100% Client-Side",
          "Pixel & Color Masks",
          "Crop & Trim",
          "Save Snapshot",
        ].map((label) => (
          <div
            key={label}
            style={{
              padding: "10px 20px",
              borderRadius: "9999px",
              backgroundColor: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.14)",
              fontSize: "20px",
              color: "#e5e7eb",
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
    },
  );
}
