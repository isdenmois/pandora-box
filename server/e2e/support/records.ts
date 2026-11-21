/** Create payloads for the two record routes; they differ only where the domain does. */
export function moviePayload(overrides: Record<string, unknown> = {}) {
  return {
    extId: null,
    provider: 'manual',
    title: 'A Movie',
    poster: null,
    year: 2024,
    rating: null,
    language: null,
    genre: null,
    reason: null,
    recommendedBy: null,
    private: false,
    scheduled: null,
    tags: null,
    extra: {},
    ...overrides,
  }
}

export function seriesPayload(overrides: Record<string, unknown> = {}) {
  return { ...moviePayload(overrides), season: 1, ...overrides }
}

/** Games have no visibility or recommender; every row belongs to its creator. */
export function gamePayload(overrides: Record<string, unknown> = {}) {
  return {
    extId: '3498',
    provider: 'rawg',
    title: 'A Game',
    poster: null,
    year: 2013,
    released: '2013-09-17',
    genres: ['Action'],
    platforms: ['PlayStation 5'],
    rating: null,
    reason: null,
    tags: null,
    extra: {},
    ...overrides,
  }
}

export interface RecordResource {
  name: string
  /** Path below `/api`. */
  path: string
  create: (overrides?: Record<string, unknown>) => Record<string, unknown>
}

/** Both routes share the visibility, ownership and view rules, so one scenario table fits both. */
export const resources: RecordResource[] = [
  { name: 'movie', path: '/v1/movie', create: moviePayload },
  { name: 'series', path: '/v1/series', create: seriesPayload },
]
