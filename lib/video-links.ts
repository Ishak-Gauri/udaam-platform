import type { Video } from "./udaan-data";

/**
 * Link that plays a video in the player at the top of its course page, so every course
 * looks and works the same as the library home page.
 */
export function watchHref(video: Pick<Video, "slug"> & { category?: string }) {
  return video.category ? `/videos/${video.category}?v=${video.slug}#player` : `/videos?v=${video.slug}#player`;
}
