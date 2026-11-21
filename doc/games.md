# Games

Design record for the games feature: a private-only list of video games, added from
[RAWG](https://rawg.io/apidocs), living on its own page (`/games`) with local genre and year filters.

Status: **implemented.** This document remains the source of truth for the feature.

---

## 1. Scope

In:

- A dedicated `/games` page, reachable from the navbar. Games never appear on the home page.
- Private-only rows: a game belongs to the account that added it and to nobody else.
- Add by searching RAWG (server-proxied, key never reaches the browser) or by hand.
- Track want-to-play, a rating seeded from RAWG and editable, played state with replays, tags and a reason.
- Filters by genre and release year, plus search, sort, played toggle and an upcoming chip.

Out (deliberately):

- Any shared or admin-visible game. No `private` column, no attribution page, no admin override.
- Platform, developer, publisher or store filters. Platforms are stored and displayed only.
- RAWG genre/platform discovery browsing.
- Import from legacy JSON (games have no legacy source). Backup/restore does include games.

## 2. Glossary

| Term            | Meaning in this codebase                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Game**        | One row in `game`: a title the session user wants to play, is playing, or has played. Always owned by exactly one user.                       |
| **RAWG game**   | A game whose `provider` is `'rawg'` and whose `extId` is the RAWG numeric id. Created from a search result.                                   |
| **Manual game** | A game whose `provider` is `'manual'` and whose `extId` is `null`. Typed in by the user; never fetched, never deduplicated.                   |
| **Play**        | One finished playthrough: `{ date, rating, comment }`. A game has zero or more. The last appended play is the current one.                    |
| **Rating**      | The 0–10 score in `game.rating`. A RAWG game is seeded on add (community ×2, else Metacritic ÷10, one decimal) and the user may overwrite it. |
| **Played**      | `plays.length > 0`. The row also carries `played`/`playedRating`/`playedComment`, a denormalized copy of the last play.                       |
| **Upcoming**    | Derived, never stored: `released` exists and is later than today. Games without a release date are never upcoming.                            |
| **Library**     | The set of games owned by the session user: `WHERE created_by = :userId`.                                                                     |

## 3. Decisions

| #   | Decision                                                                                                   | Rationale                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | No `private` column; every row is owner-scoped                                                             | The illegal state ("a shared game") becomes unrepresentable. Reads filter on `createdBy`, others get `404`, admins included.                                                                                                                            |
| 2   | Games are added from search results, not fetched again on create                                           | Search already returns title, year, release date, genres, platforms, rating, Metacritic, slug and artwork. One request per add, no quota spent twice.                                                                                                   |
| 3   | A manual add path exists                                                                                   | Keeps the feature usable when `RAWG_IO_API_KEY` is unset or RAWG lacks the title, and gives games no-search equivalent for odd entries.                                                                                                                 |
| 4   | `RAWG_IO_API_KEY` is optional; only `GET /game/search` answers `503`                                       | Manual add and all CRUD stay functional without a key. The name matches the variable already present in `.env`.                                                                                                                                         |
| 5   | New `GameProvider` domain interface instead of widening `SearchProvider`                                   | OMDB's contract is movie/series-shaped and its type union is closed. Games get one honest interface, one implementation, and the movie path is untouched.                                                                                               |
| 6   | Posters go through the existing local pipeline                                                             | `poster` holds `/images/<id>.<ext>`, `posterSource` holds the RAWG URL, the first view downloads it. Offline copies, nginx-served, same guardrails and orphan sweep as movies/series.                                                                   |
| 7   | Duplicate protection is `(createdBy, extId)` only                                                          | Prevents accidentally adding the same RAWG game twice for one user. Manual rows have `extId = null`, and SQLite treats NULLs as distinct, so manual duplicates stay possible. Enforced by a controller check (`409`) with a unique index as a backstop. |
| 8   | Replays are a JSON array plus denormalized latest-play columns                                             | No history table, but replays are representable today. The denormalized columns keep selection, sorting and the card cheap; both are written together in one repository call.                                                                           |
| 9   | `year` and `released` are separate columns; the repository derives `year` from `released` when both arrive | A manual game may know only a year; the Upcoming rule needs a day. The derivation rule lives in one place so the two columns cannot disagree for RAWG games.                                                                                            |
| 10  | Filters are client-side and single-select                                                                  | The library is loaded whole, like movies/series. Chips derive from the saved games, so a genre or year with no games never appears.                                                                                                                     |
| 11  | Game UI lives in `entities/game/ui`, not in `shared/ui`                                                    | The shared `Details`/`EditForm`/`MarkAsViewed` are hard-typed to `Movie \| Series` by design. Reusing the context-free primitives (`ItemAdaptive`, `RatingInput`, `TagsInput`, `Dialog`, `useConfirm`) keeps one consumer per component.                |
| 12  | The games page uses the same 2:3 card as movies                                                            | Consistency with Home; RAWG's 16:9 art is centre-cropped by `object-cover`.                                                                                                                                                                             |
| 13  | Sort order is rating → year → title                                                                        | Chosen over the Home cycle: the games list is discovery-oriented, so "what would I rate highest, newest first" is the default question.                                                                                                                 |
| 14  | Upcoming is a chip, not a separate section                                                                 | The game stays in the main list; the chip narrows to unreleased titles. No `scheduled` column and no manual override.                                                                                                                                   |
| 15  | `rating` is seeded from RAWG on add: community ×2, else Metacritic ÷10, rounded to one decimal             | Unplayed games had no sortable score, so rating sorting only reflected played titles. The provider value gives every added game a 0–10 starting point, and the user may still overwrite it. One decimal matches movies/series presentation.             |

## 4. RAWG API facts (verified against the live API)

- Base URL `https://api.rawg.io/api`. Every request needs `?key=`. There is **no `year` parameter**;
  date filtering is `dates=YYYY-MM-DD,YYYY-MM-DD` (comma-separated ranges, `.` between ranges).
- `GET /games?search=<q>&page_size=20` returns
  `{ count, next, previous, results: [{ id, slug, name, released, rating, metacritic, background_image, genres: [{id,name,slug}], platforms: [{platform:{id,name,slug}}], ... }] }`.
  `released` is `null` for TBA titles. `rating` is the community rating on a 0–5 scale.
- `GET /genres` returns 19 fixed genres (Action, Indie, Adventure, RPG, Strategy, Shooter, Casual,
  Simulation, Puzzle, Arcade, Platformer, Massively Multiplayer, Racing, Sports, Fighting, Family,
  Board Games, Card, Educational). We do not call it: genres arrive with each game.
- A missing key answers `401 { "error": "The key parameter is not provided" }`.
- Terms of use require attribution and an active hyperlink from every page that shows their data.
  The games page and the search dialog therefore carry a `Powered by RAWG` link to `https://rawg.io`.
- Free personal tier is 20 000 requests/month. One request per search and zero per add keeps usage
  negligible.

## 5. Data model

`server/domain/entities/game.ts`:

```ts
export interface Play {
  date: string // YYYY-MM-DD
  rating: number // 0-10
  comment: string
}

export const game = sqliteTable(
  'game',
  {
    id: text().primaryKey(),
    extId: text('ext_id'), // RAWG id as text; null for manual rows
    provider: text(), // 'rawg' | 'manual'
    title: text().notNull(),
    poster: text(), // same-origin path `/images/<id>.<ext>`
    posterSource: text('poster_source'), // remote origin, kept for retry and fallback
    year: integer(), // release year, the filter value
    released: text(), // YYYY-MM-DD, drives derived Upcoming
    genres: blob({ mode: 'json' }).$type<string[]>(),
    platforms: blob({ mode: 'json' }).$type<string[]>(),
    rating: real(), // 0-10, one decimal; seeded from RAWG on add, editable afterwards
    reason: text(),
    played: text(), // last play date (denormalized)
    playedRating: integer(), // last play rating (denormalized)
    playedComment: text(), // last play comment (denormalized)
    plays: blob({ mode: 'json' }).$type<Play[]>(),
    tags: blob({ mode: 'json' }).$type<string[]>(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    extra: blob({ mode: 'json' }), // { rawgRating, metacritic, slug }
  },
  (table) => [
    index('game_created_by_idx').on(table.createdBy),
    uniqueIndex('game_creator_ext_id').on(table.createdBy, table.extId),
  ],
)
```

Types: `Game = typeof game.$inferSelect`, `GameCreate` (omits `id`, `createdBy`, `plays`,
`played`, `playedRating`, `playedComment`, `poster`, `posterSource`; `poster` is the remote URL;
`provider: 'rawg' | 'manual'`), `GameUpdate` (`Pick` of the editable fields plus `poster?`).

Invariants:

- `createdBy` always comes from the session; the create contract drops it if a client sends one.
- `provider === 'manual' ⇒ extId === null`; `provider === 'rawg' ⇒ extId !== null`.
- `released !== null ⇒ year === Number(released.slice(0, 4))`. Applied by the repository on create
  and update; a submitted `year` is ignored when `released` is present.
- `plays` and the three `played*` columns are only written by `appendPlay` / `clearPlays`.
- No row-level access helper is needed: ownership is a filter, not a predicate.

`game` is registered in `table` **and** `toBackup` in `server/domain/entities/index.ts`, so DB
backup, offsite backup and restore carry it with no extra code.

## 6. API — `/api/v1/game`

Singular, matching `/movie` and `/series`. Controller under `requireAuth`, one chained expression.

| Method | Path          | Body / query                | Answers                                                                                              |
| ------ | ------------- | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| GET    | `/`           | –                           | `200 Game[]` — the caller's library, no paging                                                       |
| GET    | `/search`     | `q` (min 3 chars)           | `200 GameSearchItem[]` (20), `422` for short queries, `503` when unconfigured, `502` when RAWG fails |
| POST   | `/`           | `GameCreate`                | `200 Game`, `409` when this user already owns that `extId`, `422`                                    |
| GET    | `/:id`        | –                           | `200 Game`, `404` when unknown or not yours                                                          |
| PATCH  | `/:id`        | partial `GameUpdate`        | `200 Game`, `404`                                                                                    |
| DELETE | `/:id`        | –                           | `200` empty body, `404`                                                                              |
| PATCH  | `/:id/poster` | multipart `data` + `file`   | `200 Game`, reuses `createPosterUploadHandler`                                                       |
| POST   | `/:id/play`   | `{ date, rating, comment }` | `200 Game` with the appended play                                                                    |
| DELETE | `/:id/play`   | –                           | `200 Game` with plays cleared                                                                        |

`/search` is registered before `/:id`. Every handler passes an explicit status.

`GameSearchItem` (shared with the domain provider, so the client type comes from `GameAppType`):

```ts
export interface GameSearchItem {
  rawgId: string
  slug: string
  title: string
  released: string | null
  poster: string | null
  genres: string[]
  platforms: string[]
  rating: number | null // RAWG community rating, 0-5
  metacritic: number | null
}
```

Create payload from a search result:

```json
{
  "extId": "3498",
  "provider": "rawg",
  "title": "Grand Theft Auto V",
  "poster": "https://media.rawg.io/media/games/20a/20aa03a10cda45239fe22d035c0ebe64.jpg",
  "year": 2013,
  "released": "2013-09-17",
  "genres": ["Action"],
  "platforms": ["PlayStation 5", "Xbox One"],
  "rating": 8.92,
  "extra": { "rawgRating": 4.46, "metacritic": 92, "slug": "grand-theft-auto-v" }
}
```

`rating` is seeded on add by `ratingFromRawg`: the RAWG community score (0–5) × 2, falling back to
Metacritic ÷ 10 when RAWG has no score, rounded to one decimal. Both raw values also stay in `extra`
for provenance. The user can overwrite the seeded rating in the edit form.

## 7. Provider contract

`server/domain/game-provider/game-provider.ts`:

```ts
export interface GameProvider {
  search(query: string): Promise<GameSearchItem[]>
}
```

No `getById`: nothing fetches game details a second time, so the interface does not pretend to.

`server/infra/repositories/game-catalog/rawg-game-provider.ts` implements it with `wretch` +
`valibot` (the OMDB provider's stack), reading `RAWG_URL` and `RAWG_IO_API_KEY` from `env` and
parsing the response into `GameSearchItem[]`.

`server/infra/repositories/game-catalog/instance.ts` exports `gameCatalog: GameProvider | null`,
`null` when `env.RAWG_IO_API_KEY` is unset. The controller answers `503 unavailable` on `null`, so
the env knowledge stays in `infra` and no other module tests for the key.

## 8. Backend files

New:

```
server/domain/entities/game.ts
server/domain/game-provider/{game-provider.ts,index.ts}
server/infra/repositories/game.repository.ts
server/infra/repositories/game-catalog/{rawg-game-provider.ts,index.ts,instance.ts}
server/views/http/game/{game.contract.ts,game.controller.ts,index.ts}
drizzle/00XX_games.sql            (generated, plus meta journal entry)
```

Edited:

```
server/domain/entities/index.ts        table, toBackup, `export type *`
server/domain/index.ts                 export the game-provider module
server/infra/env/index.ts              RAWG_IO_API_KEY, RAWG_URL
server/infra/repositories/index.ts     game repository + catalog exports
server/views/http/app-type.ts          GameAppType
server/views/http/app.ts               .route('/api/v1/game', gameController)
server/views/http/poster/poster-record.ts        findPosterRow includes games
server/views/http/image/image.controller.ts      setPosterPath includes games
server/views/http/admin/admin.controller.ts      knownPosterIds includes games
server/infra/repositories/backup-fields.ts       localize game posters; never inject private/recommendedBy
server/infra/repositories/__tests__/db-fixtures.ts    insertGame + resetDatabase
server/e2e/support/api.ts             resetDatabase
.env.example, docker-compose.yml      document/pass RAWG_IO_API_KEY
```

Repository surface (`object literal`, mirrors `series.repository.ts` so `this` stays bound):

```ts
gameRepository = {
  create(data, creatorId): Promise<Game>
  getAll(userId): Promise<Game[]>
  byId(id): Promise<Game | null>
  allIds(): Promise<string[]>
  existsByExtId(extId, creatorId): Promise<boolean>
  update(id, data, filePoster?): Promise<Game | null>
  setPosterPath(id, path): Promise<void>
  delete(id): Promise<void>
  appendPlay(id, play): Promise<Game | null>
  clearPlays(id): Promise<Game | null>
}
```

`update` reuses `recordUpdateFor`-style poster mapping (`posterUpdateFor`) but **not**
`recordUpdateFor` itself, because that helper injects `private`/ownership handling games don't have.

Backup notes:

- `withLocalPoster` must include `'game'` so old rows with a remote `poster` are localized on restore.
- `withOwnership` must **not** run for `'game'`: it would add `private` and `recommendedBy` columns
  that the table does not have and the insert would fail. A game row has `createdBy` already.
- Foreign keys are declarative (`PRAGMA foreign_keys = OFF`), so restore order is not a concern.

Excluded on purpose: `attribution.repository.ts` (no global games) and
`import.repository.ts` (no legacy game source).

## 9. Client files

New:

```
client/shared/api/game-api.ts
client/entities/game/index.ts
client/entities/game/model/{index.ts,game.ts,__tests__/game.test.ts}
client/entities/game/ui/{index.ts,game-item.vue,game-details.vue,game-edit.vue,game-played.vue}
client/pages/games/{index.ts,games-page.vue,search-dialog.vue,add-manual-dialog.vue,
                    details-dialog.vue,edit-dialog.vue,played-dialog.vue,
                    model/{index.ts,games-filters.ts,__tests__/games-filters.test.ts},
                    __tests__/*}
client/shared/ui/icons/game.svg
```

Edited: `client/shared/api/index.ts` (`api.games`, `export type *`), `client/app/router.ts`,
`client/app/ui/navbar.vue`, `client/shared/ui/icons/index.ts`.

Store `useGames` mirrors `useSeries` minus season/view-history:

```ts
all, isLoading,
refresh(), create(data), byId(id), delete(id), update(id, data, file?),
redownloadPoster(id), markPlayed(id, play), clearPlays(id)
```

`markPlayed` and `clearPlays` replace the row in `all` with the server's answer, because the server
owns both `plays` and the denormalized columns.

### Page structure

Route `/games` is a page slice with dialog children, so the page stays mounted:

```
/games                    games-page.vue
/games/search             search-dialog.vue       (RAWG query, click a result to add)
/games/add/manual         add-manual-dialog.vue
/games/details/:id        details-dialog.vue
/games/edit/:id           edit-dialog.vue
/games/played/:id         played-dialog.vue
```

There is no `/games/add/:id` confirm step: unlike OMDB search, a RAWG search result already carries
every field, so selecting a result posts it directly. A `409` surfaces as "Already in your library".

Toolbar, top to bottom:

1. Sort button (`by rating` → `by year` → `by title`), local title search, New/Played toggle,
   Upcoming chip, add-game button.
2. Genre chips (alphabetical) and year chips (newest first), both single-select, both cleared by
   clicking the active chip.
3. The game grid, plus the `Powered by RAWG` attribution link.

Filter store `client/pages/games/model/games-filters.ts`:

```ts
search: ref('')          // title contains, trimmed, case-insensitive
genre: ref<string|null>  // game.genres includes genre
year: ref<number|null>   // game.year === year
played: ref(false)       // false = unplayed; true = played (plays.length > 0)
upcoming: ref(false)     // game.released > today
sort: ref<'rating'|'year'|'title'>('rating')

genres  = computed(() => sorted union of all game genres)
years   = computed(() => distinct years, descending)
games   = computed(() => filtered + sorted)
```

Sorting uses `compare` from `shared/lib`: `-rating`, then `-year`, then title. Games without a year
sort after dated ones; games without a rating after rated ones (both via `|| 0` negation).

Tag suggestions for `GameEdit` come from the games page's own list. The `useTags` store lives in
`pages/home/model`, and an entity may not import a page slice.

### Components

- `GameItem` — `ItemAdaptive` with `description = year ⸱ genres[0]`, rating = `playedRating ?? rating`,
  test id `game-<id>`.
- `GameDetails` — poster, title, year, genres, platforms, rating, played state and every play
  (date, rating, comment), reason, tags; `Edit`, `Played`, `View on RAWG` (via `extra.slug`).
- `GameEdit` — title, released date and year, genres and platforms as `TagsInput` fields, rating,
  reason, tags, poster URL or upload; uses `useConfirm` for delete.
- `GamePlayed` — date, play rating, comment via the shared `MarkAsViewed`-style form; when plays exist
  the action reads "Played again" and appends, and a clear action removes all plays.

## 10. Config

`server/infra/env/index.ts`:

```ts
RAWG_IO_API_KEY: v.optional(v.pipe(v.string(), v.nonEmpty())),
RAWG_URL: v.optional(v.pipe(v.string(), v.url()), 'https://api.rawg.io/api'),
```

Both optional. `RAWG_IO_API_KEY` is already present in `.env`, so local development works once the
schema reads it. Document it in `.env.example`, pass it through in `docker-compose.yml`
(compose's empty-string-means-absent rule already handles unset). Tests stub the provider or mock
`@server/infra/env`; nothing needs a real key.

## 11. Attribution

RAWG's terms require stating the source and linking it from every page that shows their data.
The games page and the search dialog each render an active `Powered by RAWG` link to
`https://rawg.io`. This is a requirement, not decoration.

## 12. Test plan

Server:

| Test                                                  | Proves                                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rawg-game-provider.test.ts`                          | Query params, result mapping, null `released`, missing genres preserved as `[]`, malformed payload rejected                                                                                                                                                |
| `game.repository.test.ts`                             | `create` sets the creator and localizes the poster; `getAll` is owner-only; `year` derived from `released`; duplicate `extId` rejected; `appendPlay` writes both the array and the columns; `clearPlays` resets all four; `delete` removes the poster file |
| `game.controller.test.ts`                             | `404` for another user's row, `409` duplicate, `503` without a key, `502` on provider failure, `422` validation, `createdBy` ignored from the body                                                                                                         |
| `server/e2e/__tests__/games.test.ts`                  | Real requests: the library is per-user, a second user gets `404` on every route, the poster round-trips                                                                                                                                                    |
| `backup-fields.test.ts` / `backup.repository.test.ts` | A game survives backup → restore with its poster localized, and no `private` column is injected                                                                                                                                                            |
| `poster`/`image`/`admin` controller tests             | A game id resolves for bare poster routes, image misses patch the row, orphan sweep keeps live game posters                                                                                                                                                |

Client:

| Test                                                | Proves                                                                                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `games-api.test.ts`                                 | URLs, methods, multipart poster call, play payloads                                                                                                   |
| `pages/games/model/__tests__/rawg-rating.test.ts`   | Community ×2 rounded to one decimal, Metacritic ÷10 fallback, zero treated as absent                                                                  |
| `entities/game/model/__tests__/game.test.ts`        | refresh/loading, create appends, `markPlayed` and `clearPlays` take the server row                                                                    |
| `pages/games/model/__tests__/games-filters.test.ts` | Single-select chips, year/genre derivation, played and upcoming filters, rating → year → title order, chips hide games with no year                   |
| `pages/games/__tests__/*`                           | Search result click posts once and closes; `409` shows "Already in your library"; manual add payload; edit saves edited genres; played dialog appends |

Playwright: one path on `/games` — open the page, filter by a genre and a year, open details, add a
play, reload and see the played state persisted.

## 13. Implementation units (one commit each)

1. `feat(domain): add game entity` — schema, types, `table`/`toBackup` registration, migration.
   Prove: `db:generate` produces one migration, `typecheck:server` passes.
2. `feat(server): add RAWG game provider` — interface, RAWG implementation, catalog instance, env
   keys. Prove: provider tests with a stubbed fetch.
3. `feat(server): add game repository` — repository, `existsByExtId`, plays, poster handling.
   Prove: repository tests against the migrated `:memory:` database.
4. `feat(server): add game routes` — contract, controller, `AppType`, mounting.
   Prove: controller tests plus the server e2e access rules.
5. `fix(server): serve and back up game posters` — the enumeration points, backup normalization.
   Prove: poster/image/admin/backup tests.
6. `feat(client): add games api and store` — `game-api.ts`, `useGames`.
   Prove: API and store tests.
7. `feat(client): add games page` — page, layout, `useGamesFilters`, navbar and route.
   Prove: filter and page tests.
8. `feat(client): add game dialogs` — search, manual add, details, edit, played.
   Prove: dialog tests plus the Playwright path.
9. `docs: record the games design` — this document, final links from `AGENTS.md`.

Final gate: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:pw`.

## 14. Future, deliberately not now

- RAWG genre/platform discovery browsing, and search filters inside the dialog.
- Platform and developer filtering once the library is large enough to need it.
- A "played twice" badge on the card and a per-play edit/delete.
- Refreshing a RAWG game's metadata (a `/refresh` route mirroring the OMDB one).
- Game recommendations (`recommendedBy`) if games ever become shareable.

## 15. Decision log

| Action                                                                                                                                                                                                                              | Reason                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Read `AGENTS.md`, `server/domain`, `server/views`, `client/entities`, `client/pages/home`, `client/shared`                                                                                                                          | Ground every question in the real pattern instead of inventing one                                              |
| Fetched the RAWG OpenAPI document at `https://api.rawg.io/docs/?format=openapi`                                                                                                                                                     | The HTML docs are client-rendered; the spec gave the exact `/games` parameters and definitions                  |
| Called `/api/games`, `/api/games/3498` and `/api/genres` with the key from `.env`                                                                                                                                                   | Verified the key works, the response fields, the 19 genres, and that `year` does not exist as a parameter       |
| Asked for privacy model, fields, filter source, selection mode, provider abstraction, poster handling, env strictness, duplicates/backup, navigation, plays shape, date shape, card style, played toggle, edit scope, search paging | Each answer changes the schema, the API or the layer boundary; none was safe to assume                          |
| Chose a separate `GameProvider` over widening `SearchProvider`                                                                                                                                                                      | Keeps OMDB's closed `'movie' \| 'series'` union honest and gives games one contract                             |
| Chose no `private` column                                                                                                                                                                                                           | The user asked for a private-only list; removing the flag removes the leak                                      |
| Chose repository-side `year` derivation from `released`                                                                                                                                                                             | Keeps the two date columns from contradicting each other for RAWG games                                         |
| Chose `502` for RAWG failures                                                                                                                                                                                                       | Matches the existing `upstream()` helper and the offsite backup precedent; `500` conveys nothing                |
| Seeded `rating` from RAWG on add                                                                                                                                                                                                    | Unplayed games had no sortable score; community ×2 / Metacritic ÷10, rounded to one decimal, user can overwrite |
| Rounded the seeded rating to one decimal                                                                                                                                                                                            | Matches how movies and series present their ratings                                                             |
| Deferred all code                                                                                                                                                                                                                   | The request was for the design record first                                                                     |
