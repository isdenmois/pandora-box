import type { GameProvider, GameSearchItem } from '@server/domain'
import { env } from '@server/infra/env'
import * as v from 'valibot'
import Wretch from 'wretch'
import QueryStringAddon from 'wretch/addons/queryString'

const api = Wretch(env.RAWG_URL).addon(QueryStringAddon)

const ResultSchema = v.looseObject({
  id: v.pipe(v.number(), v.integer()),
  slug: v.pipe(v.string(), v.nonEmpty()),
  name: v.pipe(v.string(), v.nonEmpty()),
  released: v.optional(v.nullable(v.string())),
  rating: v.optional(v.nullable(v.number())),
  metacritic: v.optional(v.nullable(v.number())),
  background_image: v.optional(v.nullable(v.string())),
  genres: v.optional(v.array(v.looseObject({ name: v.string() })), []),
  platforms: v.optional(v.array(v.looseObject({ platform: v.looseObject({ name: v.string() }) })), []),
})

const SearchSchema = v.object({
  results: v.optional(v.array(ResultSchema), []),
})

/** RAWG uses `null` for unknown dates, ratings and artwork; an empty string means the same. */
const valueOrNull = (value: string | null | undefined) => (value ? value : null)

export const rawgGameProvider: GameProvider = {
  async search(query) {
    const payload = await api
      .url('/games')
      .query({ key: env.RAWG_IO_API_KEY, search: query, page_size: 20 })
      .get()
      .json()
    const { results } = v.parse(SearchSchema, payload)

    return results.map(
      (item) =>
        ({
          rawgId: String(item.id),
          slug: item.slug,
          title: item.name,
          released: valueOrNull(item.released),
          poster: valueOrNull(item.background_image),
          genres: item.genres.map((genre) => genre.name),
          platforms: item.platforms.map(({ platform }) => platform.name),
          rating: item.rating ?? null,
          metacritic: item.metacritic ?? null,
        }) satisfies GameSearchItem,
    )
  },
}
