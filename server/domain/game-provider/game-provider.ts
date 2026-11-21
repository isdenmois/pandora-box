/** One RAWG search result, already reduced to the fields a game row stores. */
export interface GameSearchItem {
  /** RAWG numeric id as text; the stored `extId` for a RAWG game. */
  rawgId: string
  slug: string
  title: string
  /** YYYY-MM-DD; null for a TBA title. */
  released: string | null
  poster: string | null
  genres: string[]
  platforms: string[]
  /** RAWG community rating, 0-5. Never the user's own rating. */
  rating: number | null
  metacritic: number | null
}

/**
 * Games have their own contract: OMDB's `SearchProvider` is movie/series-shaped and fetches details
 * a second time, while a RAWG search result already carries everything a row needs. There is no
 * `getById` because nothing fetches a game twice.
 */
export interface GameProvider {
  search(query: string): Promise<GameSearchItem[]>
}
