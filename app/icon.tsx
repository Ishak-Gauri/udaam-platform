import { ImageResponse } from "next/og";
import { logoDataUrl } from "@/lib/logo-data";

/**
 * Browser-tab icon (favicon) made from the Udaan logo, on the brand navy, for every page.
 * Next.js serves it at /icon and adds the <link rel="icon"> tag automatically.
 * Delete app/favicon.ico if it exists, otherwise browsers may keep showing the old one.
 */
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default async function Icon() {
  const src = await logoDataUrl();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a1222",
          borderRadius: 14,
        }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" width={60} height={60} style={{ objectFit: "contain" }} />
        ) : (
          <span style={{ color: "#d8b45f", fontSize: 44, fontWeight: 700 }}>U</span>
        )}
      </div>
    ),
    size,
  );
}
