import { ImageResponse } from "next/og";
import { logoDataUrl } from "@/lib/logo-data";

/** Home-screen icon for iPhone/iPad (Add to Home Screen). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  const src = await logoDataUrl();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0a1222" }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" width={150} height={150} style={{ objectFit: "contain" }} />
        ) : (
          <span style={{ color: "#d8b45f", fontSize: 110, fontWeight: 700 }}>U</span>
        )}
      </div>
    ),
    size,
  );
}
