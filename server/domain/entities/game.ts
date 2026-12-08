import { sql } from 'drizzle-orm'
import { blob, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { user } from './user'

/** One finished playthrough. The last appended play is the current one. */
export interface Play {
  /** YYYY-MM-DD */
  date: string
  /** 0-10 */
  rating: number
  comment: string
}

/**
 * A video game in one user's library. There is no `private` column: every row is owned by
 * `createdBy`, so a shared game cannot be represented. Manual rows have `extId = null`; RAWG rows
 * carry the RAWG numeric id. `released` is the day RAWG reported (drives Upcoming), `year` is the
 * filter value and is derived from `released` by the repository whenever both are present.
 */
export const game = sqliteTable(
  'game',
  {
    id: text().primaryKey(),
    extId: text('ext_id'),
    provider: text(),
    title: text().notNull(),
    /** Same-origin path served by nginx, e.g. `/images/<id>.jpg`. */
    poster: text(),
    /** Remote origin the local file is downloaded from; kept for retry and fallback. */
    posterSource: text('poster_source'),
    year: integer(),
    /** YYYY-MM-DD; null for a TBA title. */
    released: text(),
    genres: blob({ mode: 'json' }).$type<string[]>(),
    platforms: blob({ mode: 'json' }).$type<string[]>(),
    /** Your rating, 1-10. The RAWG community rating lives in `extra.rawgRating`. */
    rating: real(),
    reason: text(),
    /** The last play's date, a denormalized copy of `plays.at(-1)`. */
    played: text(),
    /** The last play's rating, a denormalized copy of `plays.at(-1)`. */
    playedRating: integer(),
    /** The last play's comment, a denormalized copy of `plays.at(-1)`. */
    playedComment: text(),
    /** Every playthrough, oldest first. Written only by `appendPlay` / `clearPlays`. */
    plays: blob({ mode: 'json' }).$type<Play[]>(),
    tags: blob({ mode: 'json' }).$type<string[]>(),
    /** The account that added the row. Set from the session, never from the request body. */
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    /** UTC ISO-8601 moment the row was added. Set from the server, never from the request body. */
    createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    /** `{ rawgRating, metacritic, slug }` for RAWG rows; free-form for manual ones. */
    extra: blob({ mode: 'json' }),
  },
  (table) => [
    index('game_created_by_idx').on(table.createdBy),
    // SQLite treats NULLs as distinct, so manual duplicates stay possible; RAWG ones do not.
    uniqueIndex('game_creator_ext_id').on(table.createdBy, table.extId),
  ],
)

export type Game = typeof game.$inferSelect

/** Create payload: `poster` is the source URL, mapped to `posterSource` by the repository. */
export type GameCreate = Omit<
  Game,
  | 'id'
  | 'createdBy'
  | 'createdAt'
  | 'plays'
  | 'played'
  | 'playedRating'
  | 'playedComment'
  | 'poster'
  | 'posterSource'
  | 'provider'
> & {
  provider: 'rawg' | 'manual'
  poster: string | null
}

export type GameUpdate = Pick<
  Game,
  'title' | 'year' | 'released' | 'genres' | 'platforms' | 'rating' | 'reason' | 'tags' | 'extra'
> & {
  poster?: string | null
}
