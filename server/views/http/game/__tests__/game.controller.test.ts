import type { GameProvider } from '@server/domain'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// `gameCatalog` is a nullable instance chosen at import time; the getter lets each test pick one.
const catalog = vi.hoisted(() => ({ current: null as GameProvider | null }))

vi.mock('@server/infra', () => ({
  env: { IMAGE_MAX_BYTES: 5 * 1024 * 1024 },
  gameRepository: {
    create: vi.fn(),
    getAll: vi.fn(),
    byId: vi.fn(),
    existsByExtId: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    appendPlay: vi.fn(),
    clearPlays: vi.fn(),
  },
  posterRepository: { save: vi.fn(), remove: vi.fn() },
  get gameCatalog() {
    return catalog.current
  },
}))

vi.mock('@server/views/auth', async () => {
  const { createMiddleware } = await import('hono/factory')

  return {
    requireAuth: createMiddleware(async (c, next) => {
      c.set('user', { id: 'reader', role: 'user', username: 'reader' })
      await next()
    }),
  }
})

const { gameRepository, posterRepository } = await import('@server/infra')
const { gameController } = await import('../game.controller')

const OWN_ROW = {
  id: 'game-1',
  title: 'Mine',
  createdBy: 'reader',
  poster: null,
  posterSource: null,
}

const BODY = {
  extId: '3498',
  provider: 'rawg',
  title: 'Grand Theft Auto V',
  poster: null,
  year: 2013,
  released: '2013-09-17',
  genres: ['Action'],
  platforms: ['PlayStation 5'],
  rating: null,
  reason: null,
  tags: null,
  extra: { rawgRating: 4.46, metacritic: 92, slug: 'grand-theft-auto-v' },
}

const handle = (request: Request) => gameController.request(request)

const request = (path: string, method = 'GET', body?: unknown) =>
  new Request(`http://localhost${path || '/'}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })

/** A 1x1 png; it carries the IEND marker the server checks for truncation. */
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
  (char) => char.charCodeAt(0),
)

function upload(id: string, data: unknown = { title: 'Renamed' }) {
  const form = new FormData()

  form.append('data', JSON.stringify(data))
  form.append('file', new File([PNG], 'p.png', { type: 'image/png' }))

  return new Request(`http://localhost/${id}/poster`, { method: 'PATCH', body: form })
}

describe('game ownership rules', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    catalog.current = null
    vi.mocked(gameRepository.create).mockResolvedValue(OWN_ROW as never)
    vi.mocked(gameRepository.getAll).mockResolvedValue([])
    vi.mocked(gameRepository.byId).mockResolvedValue(OWN_ROW as never)
    vi.mocked(gameRepository.existsByExtId).mockResolvedValue(false)
    vi.mocked(gameRepository.update).mockResolvedValue(OWN_ROW as never)
    vi.mocked(gameRepository.delete).mockResolvedValue()
    vi.mocked(gameRepository.appendPlay).mockResolvedValue(OWN_ROW as never)
    vi.mocked(gameRepository.clearPlays).mockResolvedValue(OWN_ROW as never)
    vi.mocked(posterRepository.save).mockResolvedValue('game-1.png')
    vi.mocked(posterRepository.remove).mockResolvedValue()
  })

  it('sets the creator from the session, never from the body', async () => {
    // act
    const response = await handle(request('', 'POST', { ...BODY, createdBy: 'attacker' }))

    // assert
    expect(response.status).toBe(200)
    expect(gameRepository.create).toHaveBeenCalledExactlyOnceWith(
      expect.not.objectContaining({ createdBy: 'attacker' }),
      'reader',
    )
    expect(gameRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Grand Theft Auto V' }),
      'reader',
    )
  })

  it('answers 409 when the caller already owns that RAWG id', async () => {
    // arrange
    vi.mocked(gameRepository.existsByExtId).mockResolvedValue(true)

    // act
    const response = await handle(request('', 'POST', BODY))

    // assert
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: { code: 'conflict', message: 'Already in your library' } })
    expect(gameRepository.existsByExtId).toHaveBeenCalledExactlyOnceWith('3498', 'reader')
    expect(gameRepository.create).not.toHaveBeenCalled()
  })

  it('rejects a manual row that carries a RAWG id', async () => {
    // act
    const response = await handle(request('', 'POST', { ...BODY, provider: 'manual' }))

    // assert
    expect(response.status).toBe(422)
    expect(gameRepository.create).not.toHaveBeenCalled()
  })

  it('rejects a RAWG row without an id', async () => {
    // act
    const response = await handle(request('', 'POST', { ...BODY, extId: null }))

    // assert
    expect(response.status).toBe(422)
    expect(gameRepository.create).not.toHaveBeenCalled()
  })

  it('answers 422 for a body that fails the contract', async () => {
    // act
    const response = await handle(request('', 'POST', { ...BODY, title: '' }))

    // assert
    expect(response.status).toBe(422)
    expect(gameRepository.create).not.toHaveBeenCalled()
  })

  it('lists only the session user’s library', async () => {
    // act
    const response = await handle(request(''))

    // assert
    expect(response.status).toBe(200)
    expect(gameRepository.getAll).toHaveBeenCalledExactlyOnceWith('reader')
  })

  it('answers 404 when another user asks for a row', async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue({ ...OWN_ROW, createdBy: 'someone-else' } as never)

    // act
    const response = await handle(request('/game-2'))

    // assert
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: { code: 'not_found', message: 'Not found' } })
  })

  it('answers 200 when the owner asks for their row', async () => {
    // act
    const response = await handle(request('/game-1'))

    // assert
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(OWN_ROW)
  })

  it('answers 404 to a foreign edit and never writes', async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue({ ...OWN_ROW, createdBy: 'someone-else' } as never)

    // act
    const response = await handle(request('/game-2', 'PATCH', { title: 'Hijacked' }))

    // assert
    expect(response.status).toBe(404)
    expect(gameRepository.update).not.toHaveBeenCalled()
  })

  it('updates my own row', async () => {
    // act
    const response = await handle(request('/game-1', 'PATCH', { title: 'Renamed', genres: ['RPG'] }))

    // assert
    expect(response.status).toBe(200)
    expect(gameRepository.update).toHaveBeenCalledExactlyOnceWith('game-1', { genres: ['RPG'], title: 'Renamed' })
  })

  it('answers 404 to a foreign delete and keeps the row', async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue({ ...OWN_ROW, createdBy: 'someone-else' } as never)

    // act
    const response = await handle(request('/game-2', 'DELETE'))

    // assert
    expect(response.status).toBe(404)
    expect(gameRepository.delete).not.toHaveBeenCalled()
  })

  it('deletes my own row with an empty 200', async () => {
    // act
    const response = await handle(request('/game-1', 'DELETE'))

    // assert
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('')
    expect(gameRepository.delete).toHaveBeenCalledExactlyOnceWith('game-1')
  })

  it('appends a play on my own row', async () => {
    // arrange
    const body = { date: '2026-11-18', rating: 9, comment: 'Finished it' }

    // act
    const response = await handle(request('/game-1/play', 'POST', body))

    // assert
    expect(response.status).toBe(200)
    expect(gameRepository.appendPlay).toHaveBeenCalledExactlyOnceWith('game-1', body)
  })

  it('answers 404 when another user appends a play', async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue({ ...OWN_ROW, createdBy: 'someone-else' } as never)

    // act
    const response = await handle(request('/game-2/play', 'POST', { date: '2026-11-18', rating: 9, comment: '' }))

    // assert
    expect(response.status).toBe(404)
    expect(gameRepository.appendPlay).not.toHaveBeenCalled()
  })

  it('clears plays on my own row', async () => {
    // act
    const response = await handle(request('/game-1/play', 'DELETE'))

    // assert
    expect(response.status).toBe(200)
    expect(gameRepository.clearPlays).toHaveBeenCalledExactlyOnceWith('game-1')
  })

  it("refuses a poster upload to another user's row", async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue({ ...OWN_ROW, createdBy: 'someone-else' } as never)

    // act
    const response = await handle(upload('game-2'))

    // assert
    expect(response.status).toBe(404)
    expect(posterRepository.save).not.toHaveBeenCalled()
    expect(gameRepository.update).not.toHaveBeenCalled()
  })

  it('stores an uploaded poster on my own row', async () => {
    // act
    const response = await handle(upload('game-1'))

    // assert
    expect(response.status).toBe(200)
    expect(posterRepository.save).toHaveBeenCalledExactlyOnceWith('game-1', 'png', expect.any(Uint8Array))
    expect(gameRepository.update).toHaveBeenCalledWith('game-1', { title: 'Renamed' }, '/images/game-1.png', 'reader')
  })
})

describe('GET /search', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    catalog.current = null
  })

  it('answers 503 while no RAWG key is configured', async () => {
    // act
    const response = await handle(request('/search?q=witcher'))

    // assert
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: { code: 'unavailable', message: 'Game search is not configured' } })
  })

  it('answers 422 for a query shorter than three characters', async () => {
    // arrange
    const search = vi.fn()
    catalog.current = { search }

    // act
    const response = await handle(request('/search?q=ab'))

    // assert
    expect(response.status).toBe(422)
    expect(search).not.toHaveBeenCalled()
  })

  it('maps the provider results', async () => {
    // arrange
    const items = [
      {
        rawgId: '1',
        slug: 'a',
        title: 'A',
        released: null,
        poster: null,
        genres: [],
        platforms: [],
        rating: null,
        metacritic: null,
      },
    ]
    const search = vi.fn().mockResolvedValue(items)
    catalog.current = { search }

    // act
    const response = await handle(request('/search?q=witcher'))

    // assert
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(items)
    expect(search).toHaveBeenCalledExactlyOnceWith('witcher')
  })

  it('answers 502 when RAWG fails', async () => {
    // arrange
    catalog.current = { search: vi.fn().mockRejectedValue(new Error('boom')) }

    // act
    const response = await handle(request('/search?q=witcher'))

    // assert
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: { code: 'upstream', message: 'Game search failed' } })
  })
})
