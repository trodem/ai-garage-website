/**
 * Store URLs for the two store badges in the download section.
 * Leave NEXT_PUBLIC_* empty until the app is published — the badges render with
 * an empty href and start opening the store as soon as the URLs are set.
 */
export function getStoreUrls(): { appStoreUrl: string; playStoreUrl: string } {
  return {
    appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL?.trim() ?? "",
    playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL?.trim() ?? "",
  };
}
