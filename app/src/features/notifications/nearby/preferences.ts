export type NearbyMode = 'generic' | 'saved';

export interface NearbyPreferences {
  owner: string;
  generic: boolean;
  saved: boolean;
}

// The previous release stored the account ID alone. That consent only covers
// general reminders. Keep both choices in one atomic value per installation.
export function preferences(raw: string | null): NearbyPreferences | null {
  if (!raw) return null;
  if (/^[\w-]+$/.test(raw)) return { owner: raw, generic: true, saved: false };
  try {
    const value = JSON.parse(raw);
    if (
      value?.v !== 1 ||
      typeof value.owner !== 'string' ||
      !value.owner ||
      typeof value.generic !== 'boolean' ||
      typeof value.saved !== 'boolean' ||
      (!value.generic && !value.saved)
    )
      return null;
    return { owner: value.owner, generic: value.generic, saved: value.saved };
  } catch {
    return null;
  }
}
