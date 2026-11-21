import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { game } from '../game-api'

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit]

const CREATE = {
  extId: '3498',
  provider: 'rawg',
  title: 'Grand Theft Auto V',
  poster: 'https://media.rawg.io/gta-v.jpg',
  year: 2013,
  released: '2013-09-17',
  genres: ['Action'],
  platforms: ['PlayStation 5'],
  rating: null,
  reason: null,
  tags: null,
  extra: { rawgRating: 4.46, metacritic: 92, slug: 'grand-theft-auto-v' },
} as const

describe('game api', () => {
  it('targets the game collection', async () => {
    // arrange
    fetchMock.mockResolvedValue(jsonResponse([]))

    // act
    const rows = await game.getAll()

    // assert
    expect(rows).toEqual([])
    expect(String(lastCall()[0])).toBe('/api/v1/game')
  })

  it('create posts the search result payload', async () => {
    // arrange
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1', ...CREATE }))

    // act
    await game.create(CREATE)

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(CREATE)
  })

  it('byId reads the row url', async () => {
    // arrange
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1' }))

    // act
    await game.byId('game-1')

    // assert
    expect(String(lastCall()[0])).toBe('/api/v1/game/game-1')
  })

  it('patch sends the data object to the row url', async () => {
    // arrange
    const data = { title: 'Renamed', genres: ['RPG'] }
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1', ...data }))

    // act
    await game.patch('game-1', data)

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game/game-1')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual(data)
  })

  it('savePoster sends the fields and the file as multipart form data', async () => {
    // arrange
    const data = { title: 'Some Game' }
    const file = new File([new Uint8Array([1])], 'poster.png', { type: 'image/png' })
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1', ...data }))

    // act
    await game.savePoster('game-1', data, file)

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game/game-1/poster')
    expect(init.method).toBe('PATCH')
    expect(new Headers(init.headers).has('content-type')).toBe(false)

    const body = init.body as FormData

    expect(body).toBeInstanceOf(FormData)
    expect(body.get('data')).toBe(JSON.stringify(data))
    expect(body.get('file')).toBe(file)
  })

  it('delete sends a DELETE to the row url', async () => {
    // arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }))

    // act
    await game.delete('game-1')

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game/game-1')
    expect(init.method).toBe('DELETE')
  })

  it('search sends the query to the static search path', async () => {
    // arrange
    fetchMock.mockResolvedValue(jsonResponse([]))

    // act
    await game.search('witcher')

    // assert
    const [url] = lastCall()

    expect(String(url)).toContain('/api/v1/game/search')
    expect(String(url)).toContain('q=witcher')
  })

  it('appendPlay posts the play to the row play url', async () => {
    // arrange
    const play = { date: '2026-11-18', rating: 9, comment: 'Finished it' }
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1' }))

    // act
    await game.appendPlay('game-1', play)

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game/game-1/play')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(play)
  })

  it('clearPlays deletes the row play url', async () => {
    // arrange
    fetchMock.mockResolvedValue(jsonResponse({ id: 'game-1' }))

    // act
    await game.clearPlays('game-1')

    // assert
    const [url, init] = lastCall()

    expect(String(url)).toBe('/api/v1/game/game-1/play')
    expect(init.method).toBe('DELETE')
  })
})
