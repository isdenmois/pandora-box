import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@server/infra/env', () => ({
  env: { RAWG_URL: 'https://rawg.test/api', RAWG_IO_API_KEY: 'test-key' },
}))

const { rawgGameProvider } = await import('../game-catalog/rawg-game-provider')

const fetchMock = vi.fn()

function requestedUrl(index = 0): URL {
  const input = fetchMock.mock.calls[index]?.[0] as Request | URL | string | undefined

  return new URL(input instanceof Request ? input.url : String(input))
}

const respond = (payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

const result = {
  id: 3498,
  slug: 'grand-theft-auto-v',
  name: 'Grand Theft Auto V',
  released: '2013-09-17',
  rating: 4.46,
  metacritic: 92,
  background_image: 'https://media.rawg.io/gta-v.jpg',
  genres: [
    { id: 4, name: 'Action', slug: 'action' },
    { id: 51, name: 'Indie', slug: 'indie' },
  ],
  platforms: [{ platform: { id: 187, name: 'PlayStation 5', slug: 'playstation5' } }],
}

describe('rawgGameProvider.search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends the key, query and page size and maps the results', async () => {
    // arrange
    fetchMock.mockResolvedValue(respond({ count: 1, results: [result] }))

    // act
    const items = await rawgGameProvider.search('gta')

    // assert
    const url = requestedUrl()

    expect(url.origin + url.pathname).toBe('https://rawg.test/api/games')
    expect(url.searchParams.get('key')).toBe('test-key')
    expect(url.searchParams.get('search')).toBe('gta')
    expect(url.searchParams.get('page_size')).toBe('20')
    expect(items).toEqual([
      {
        rawgId: '3498',
        slug: 'grand-theft-auto-v',
        title: 'Grand Theft Auto V',
        released: '2013-09-17',
        poster: 'https://media.rawg.io/gta-v.jpg',
        genres: ['Action', 'Indie'],
        platforms: ['PlayStation 5'],
        rating: 4.46,
        metacritic: 92,
      },
    ])
  })

  it('keeps a TBA release date and missing metadata null', async () => {
    // arrange
    fetchMock.mockResolvedValue(
      respond({
        results: [
          {
            ...result,
            released: null,
            rating: null,
            metacritic: null,
            background_image: null,
          },
        ],
      }),
    )

    // act
    const [item] = await rawgGameProvider.search('tba')

    // assert
    expect(item).toMatchObject({ released: null, rating: null, metacritic: null, poster: null })
  })

  it('preserves absent genres and platforms as empty arrays', async () => {
    // arrange
    fetchMock.mockResolvedValue(respond({ results: [{ ...result, genres: undefined, platforms: undefined }] }))

    // act
    const [item] = await rawgGameProvider.search('sparse')

    // assert
    expect(item?.genres).toEqual([])
    expect(item?.platforms).toEqual([])
  })

  it('answers an empty list when RAWG returns no results', async () => {
    // arrange
    fetchMock.mockResolvedValue(respond({ count: 0 }))

    // act
    const items = await rawgGameProvider.search('nothing')

    // assert
    expect(items).toEqual([])
  })

  it('rejects a malformed payload', async () => {
    // arrange
    fetchMock.mockResolvedValue(respond({ results: [{ id: 1, slug: 'broken' }] }))

    // act
    const search = rawgGameProvider.search('broken')

    // assert
    await expect(search).rejects.toThrow()
  })
})
