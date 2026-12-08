import { beforeEach, describe, expect, it, vi } from 'vitest'

// Poster files live on disk; these tests assert the decision, not the file store.
vi.mock('../poster.instance', () => ({
  posterRepository: { remove: vi.fn() },
}))

const { gameRepository, posterRepository } = await import('@server/infra')
const { insertGame, resetDatabase } = await import('./db-fixtures')

const gameCreate = (overrides = {}) => ({
  extId: '3498',
  provider: 'rawg' as const,
  title: 'Grand Theft Auto V',
  released: '2013-09-17',
  year: 2013,
  genres: ['Action'],
  platforms: ['PlayStation 5'],
  rating: null,
  reason: null,
  tags: null,
  extra: { rawgRating: 4.46, metacritic: 92, slug: 'grand-theft-auto-v' },
  poster: 'https://media.rawg.io/gta-v.jpg',
  ...overrides,
})

describe('game repository', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await resetDatabase()
  })

  it('creates a row for the session user, localizes the poster and derives the year', async () => {
    // arrange
    const before = Date.now()

    // act
    const created = await gameRepository.create(gameCreate({ year: 1999 }), 'creator')

    // assert
    expect(created).toMatchObject({
      title: 'Grand Theft Auto V',
      createdBy: 'creator',
      provider: 'rawg',
      poster: `/images/${created.id}.jpg`,
      posterSource: 'https://media.rawg.io/gta-v.jpg',
      year: 2013,
      plays: null,
    })
    expect(Date.parse(created.createdAt)).toBeGreaterThanOrEqual(before)
    expect(new Date(created.createdAt).toISOString()).toBe(created.createdAt)
  })

  it('never changes createdAt on update', async () => {
    // arrange
    const created = await gameRepository.create(gameCreate(), 'creator')

    // act
    const saved = await gameRepository.update(created.id, { title: 'Renamed' })

    // assert
    expect(saved?.createdAt).toBe(created.createdAt)
  })

  it('keeps a manual year when there is no release day', async () => {
    // act
    const created = await gameRepository.create(
      gameCreate({ provider: 'manual', extId: null, released: null, year: 1999 }),
      'creator',
    )

    // assert
    expect(created).toMatchObject({ year: 1999, released: null, extId: null })
  })

  it('lists only the caller’s library', async () => {
    // arrange
    const mine = await insertGame({ createdBy: 'reader' })
    const theirs = await insertGame({ createdBy: 'other' })

    // act
    const rows = await gameRepository.getAll('reader')

    // assert
    expect(rows.map((row) => row.id)).toEqual([mine])
    expect(rows.map((row) => row.id)).not.toContain(theirs)
  })

  it('answers whether this user already owns a RAWG id', async () => {
    // arrange
    await insertGame({ createdBy: 'creator', extId: '3498', provider: 'rawg' })

    // act + assert
    expect(await gameRepository.existsByExtId('3498', 'creator')).toBe(true)
    expect(await gameRepository.existsByExtId('3498', 'other')).toBe(false)
    expect(await gameRepository.existsByExtId('1', 'creator')).toBe(false)
  })

  it('rejects a second RAWG row with the same creator and extId', async () => {
    // arrange
    await gameRepository.create(gameCreate(), 'creator')

    // act + assert
    await expect(gameRepository.create(gameCreate({ title: 'Duplicate' }), 'creator')).rejects.toThrow()
  })

  it('derives the year from released on update and ignores the submitted one', async () => {
    // arrange
    const id = await insertGame({ createdBy: 'creator', year: 2013, released: '2013-09-17' })

    // act
    const saved = await gameRepository.update(id, { released: '2015-04-14', year: 1999 })

    // assert
    expect(saved?.year).toBe(2015)
    expect(saved?.released).toBe('2015-04-14')
  })

  it('appends a play to the array and the denormalized columns', async () => {
    // arrange
    const id = await insertGame({ createdBy: 'creator', plays: null })
    const play = { date: '2026-11-18', rating: 9, comment: 'Finished it' }

    // act
    const saved = await gameRepository.appendPlay(id, play)

    // assert
    expect(saved).toMatchObject({
      plays: [play],
      played: '2026-11-18',
      playedRating: 9,
      playedComment: 'Finished it',
    })
  })

  it('keeps earlier plays and makes the last one current', async () => {
    // arrange
    const first = { date: '2020-01-01', rating: 7, comment: 'First run' }
    const second = { date: '2026-11-18', rating: 9, comment: 'Replayed' }
    const id = await insertGame({ createdBy: 'creator', plays: [first] })

    // act
    const saved = await gameRepository.appendPlay(id, second)

    // assert
    expect(saved?.plays).toEqual([first, second])
    expect(saved).toMatchObject({ played: '2026-11-18', playedRating: 9, playedComment: 'Replayed' })
  })

  it('clears every play column', async () => {
    // arrange
    const id = await insertGame({
      createdBy: 'creator',
      plays: [{ date: '2026-11-18', rating: 9, comment: 'Done' }],
      played: '2026-11-18',
      playedRating: 9,
      playedComment: 'Done',
    })

    // act
    const saved = await gameRepository.clearPlays(id)

    // assert
    expect(saved).toMatchObject({ plays: [], played: null, playedRating: null, playedComment: null })
  })

  it('deletes the row and its stored file', async () => {
    // arrange
    const id = await insertGame({ createdBy: 'creator' })

    // act
    await gameRepository.delete(id)

    // assert
    expect(await gameRepository.byId(id)).toBeNull()
    expect(posterRepository.remove).toHaveBeenCalledExactlyOnceWith(id)
  })

  it('leaves the stored file when a patch only replays the local poster path', async () => {
    // arrange
    const id = await insertGame({
      createdBy: 'creator',
      poster: '/images/game-1.png',
      posterSource: 'https://cdn.example.com/a.png',
    })

    // act
    const saved = await gameRepository.update(id, { poster: '/images/game-1.png' })

    // assert
    expect(saved?.poster).toBe('/images/game-1.png')
    expect(posterRepository.remove).not.toHaveBeenCalled()
  })
})
