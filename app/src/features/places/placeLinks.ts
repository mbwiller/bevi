import type { Venue } from '@bevi/shared';
import { websiteLink } from '@/lib/venue';

/** Bevi IDs are not Google Place IDs. Route to this branch's pin even if other stores share its name. */
export function placeLinks(venue: Pick<Venue, 'name' | 'lat' | 'lng' | 'address' | 'borough' | 'website'>) {
  const { lat, lng } = venue;
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const point = valid ? `${lat},${lng}` : null;
  const query = venue.address ? [venue.name, venue.address, venue.borough].filter(Boolean).join(', ') : point;
  const base = 'https://www.google.com/maps';
  return {
    directions: point ? `${base}/dir/?api=1&destination=${encodeURIComponent(point)}` : null,
    listing: query ? `${base}/search/?api=1&query=${encodeURIComponent(query)}` : null,
    website: safeWebsite(venue.website),
  };
}

function safeWebsite(value: string | null) {
  const site = websiteLink(value);
  if (!site || /[\s\\]/.test(site.href)) return null;
  try {
    const url = new URL(site.href);
    return url.hostname && !url.username && !url.password ? site.href : null;
  } catch {
    return null;
  }
}
