import type { MenuDrink, VenueHighlight } from '@bevi/shared';
import { formatScore } from '@/lib/format';

export function drinkName(drink: MenuDrink) {
  return [drink.name, drink.brand].filter(Boolean).join(' · ');
}

/** The number describes a specific menu drink. A friend's visit is not a Loved ranking. */
export function pinSummary(row?: VenueHighlight) {
  if (!row) return '';
  const { prediction, savedCount, friendCount } = row;
  return [
    savedCount ? savedCount + ' saved' : '',
    friendCount ? (friendCount === 1 ? '1 friend loved a drink here' : friendCount + ' friends loved drinks here') : '',
    prediction ? 'You might rate ' + prediction.name + ' ' + formatScore(prediction.score) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function badge(row?: VenueHighlight) {
  if (!row || (!row.prediction && !row.savedCount && !row.friendCount)) return null;
  const count = (n: number) => (n > 99 ? '99+' : n > 0 ? String(n) : '');
  return {
    score: row.prediction ? '~' + formatScore(row.prediction.score) : '',
    saved: count(row.savedCount),
    loved: count(row.friendCount),
  };
}

export interface PersonalPick extends MenuDrink {
  saved?: boolean;
  loved?: boolean;
  estimate?: number;
}

/** One destination and one score per drink, even if it matches all three reasons. */
export function placePicks(row: VenueHighlight) {
  const byId = new Map<string, PersonalPick>();
  function add(drink: MenuDrink, fields: Partial<PersonalPick>) {
    byId.set(drink.bevId, { ...drink, ...byId.get(drink.bevId), ...fields });
  }
  for (const saved of row.saved) add(saved, { saved: true });
  if (row.prediction) add(row.prediction, { estimate: row.prediction.score });
  if (row.friendFavorite) add(row.friendFavorite, { loved: true });
  return [...byId.values()];
}
