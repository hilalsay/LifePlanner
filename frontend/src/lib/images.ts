const GOOGLE = /^https:\/\/(lh3\.googleusercontent\.com|books\.google\.com|books\.googleusercontent\.com)\//;

/**
 * The address to load a picture from. Google's book covers and profile photos come through our own
 * server (backend/app/routers/images.py), so the browser never contacts Google; other sites are not loaded at all.
 */
export function imageSrc(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("/api/")) return url;
  return GOOGLE.test(url) ? `/api/v1/images?url=${encodeURIComponent(url)}` : undefined;
}
