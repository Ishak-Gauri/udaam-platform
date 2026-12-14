import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The site logo as a data URL (server only) — used to draw the favicon/app icon. */
export async function logoDataUrl(): Promise<string | null> {
  try {
    const buf = await readFile(join(process.cwd(), "public/images/website-assests/udaan-logo.png"));
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null; // logo missing → icons show a gold "U" instead
  }
}
