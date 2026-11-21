import type { GameSearchItem } from '@/shared/api'

/** Two decimals kill binary-float noise without throwing away the provider's precision. */
const toHundredth = (value: number) => Math.round(value * 100) / 100

/**
 * The game `rating` column is 0-10. RAWG's community score is 0-5 and Metacritic is 0-100, so a
 * fresh row needs a conversion before it can be sorted against played games. Prefer the community
 * score; fall back to Metacritic when RAWG has none. Zero means "not rated" on both sources.
 */
export function ratingFromRawg({ rating, metacritic }: Pick<GameSearchItem, 'rating' | 'metacritic'>): number | null {
  if (rating !== null && rating > 0) {
    return toHundredth(rating * 2)
  }

  if (metacritic !== null && metacritic > 0) {
    return toHundredth(metacritic / 10)
  }

  return null
}
