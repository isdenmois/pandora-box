import * as v from 'valibot'

const title = v.pipe(v.string(), v.minLength(1))
const poster = v.nullable(v.pipe(v.string(), v.minLength(1)))
const year = v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1)))
const released = v.nullable(v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')))
const names = v.nullable(v.array(v.string()))

export const createGameBody = v.object({
  /** RAWG numeric id as text; null for a manual row. */
  extId: v.nullable(v.string()),
  provider: v.picklist(['rawg', 'manual']),
  title,
  /** The remote source URL on create; the repository stores the local path. */
  poster,
  year,
  released,
  genres: names,
  platforms: names,
  rating: v.nullable(v.number()),
  reason: v.nullable(v.string()),
  tags: names,
  extra: v.any(),
})

export const updateGameBody = v.object({
  title,
  poster,
  year,
  released,
  genres: names,
  platforms: names,
  rating: v.nullable(v.number()),
  reason: v.nullable(v.string()),
  tags: names,
  extra: v.any(),
})

export const patchGameBody = v.partial(updateGameBody)

export const searchGamesQuery = v.object({
  q: v.pipe(v.string(), v.minLength(3)),
})

export const playGameBody = v.object({
  date: v.pipe(v.string(), v.minLength(5)),
  rating: v.pipe(v.number(), v.minValue(0), v.maxValue(10)),
  comment: v.string(),
})
