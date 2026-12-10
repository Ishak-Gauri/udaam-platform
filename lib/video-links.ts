import type { Video } from "./udaan-data";

/** Link that opens a video in the featured player on the library page. */
export function watchHref(video: Pick<Video, "slug">) {
  return `/videos?v=${video.slug}#player`;
}
