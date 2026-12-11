/**
 * Video links (instead of an uploaded file): YouTube, Vimeo, Google Drive, or a direct
 * .mp4/.webm/.mov/.m4v URL. We only accept https links from these hosts and turn them
 * into a safe embed URL. The original link is never sent to members without access.
 */
export type VideoProvider = "youtube" | "vimeo" | "gdrive" | "direct";

export interface ParsedVideoLink {
  provider: VideoProvider;
  /** Normalised link we store */
  url: string;
  id?: string;
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseVideoLink(raw: string): ParsedVideoLink | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "").toLowerCase();

  // YouTube: watch?v=ID, youtu.be/ID, /embed/ID, /shorts/ID, /live/ID
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be" || host === "music.youtube.com") {
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
    else if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
    if (!id || !YT_ID.test(id)) return null;
    return { provider: "youtube", id, url: `https://www.youtube.com/watch?v=${id}` };
  }

  // Vimeo: vimeo.com/123456789 (optionally /hash for unlisted), player.vimeo.com/video/123
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = u.pathname.match(/(?:\/video)?\/(\d{6,12})(?:\/([a-f0-9]{6,20}))?/);
    if (!m) return null;
    const hash = m[2] ?? u.searchParams.get("h") ?? undefined;
    return { provider: "vimeo", id: hash ? `${m[1]}:${hash}` : m[1], url: `https://vimeo.com/${m[1]}${hash ? `/${hash}` : ""}` };
  }

  // Google Drive: /file/d/ID/view, /open?id=ID, /uc?id=ID  (file must be shared "Anyone with the link")
  if (host === "drive.google.com") {
    const m = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    const id = m?.[1] ?? u.searchParams.get("id");
    if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;
    return { provider: "gdrive", id, url: `https://drive.google.com/file/d/${id}/view` };
  }

  // Direct video file
  if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) {
    return { provider: "direct", url: u.toString() };
  }
  return null;
}

/** What the website player should load. `start` (seconds) jumps to a chapter where the provider allows it. */
export function playbackFor(link: ParsedVideoLink, start = 0) {
  const s = Math.max(0, Math.floor(start));
  switch (link.provider) {
    case "youtube":
      return {
        kind: "embed" as const,
        provider: link.provider,
        seekable: true,
        embedUrl: `https://www.youtube-nocookie.com/embed/${link.id}?rel=0&modestbranding=1&playsinline=1&autoplay=1${s ? `&start=${s}` : ""}`,
      };
    case "vimeo": {
      const [vid, hash] = (link.id ?? "").split(":");
      return {
        kind: "embed" as const,
        provider: link.provider,
        seekable: true,
        embedUrl: `https://player.vimeo.com/video/${vid}?autoplay=1&dnt=1${hash ? `&h=${hash}` : ""}${s ? `#t=${s}s` : ""}`,
      };
    }
    case "gdrive":
      // Drive's player can't start at a given time.
      return { kind: "embed" as const, provider: link.provider, seekable: false, embedUrl: `https://drive.google.com/file/d/${link.id}/preview` };
    default:
      return { kind: "file" as const, provider: link.provider, seekable: true, url: link.url };
  }
}

export const VIDEO_LINK_HELP = "Paste a YouTube, Vimeo or Google Drive link, or a direct https link to an .mp4/.webm file";
