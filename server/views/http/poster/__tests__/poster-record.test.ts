import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@server/infra', () => ({
  gameRepository: { byId: vi.fn() },
  movieRepository: { byId: vi.fn() },
  seriesRepository: { byId: vi.fn() },
}))

const { gameRepository, movieRepository, seriesRepository } = await import('@server/infra')
const { findPosterRow } = await import('../poster-record')

const MOVIE = {
  id: 'movie-1',
  title: 'A Movie',
  poster: '/images/movie-1.jpg',
  posterSource: 'https://cdn.test/movie-1.jpg',
  private: false,
  createdBy: 'reader',
}
const SERIES = {
  id: 'series-1',
  title: 'A Series',
  poster: '/images/series-1.png',
  posterSource: null,
  private: true,
  createdBy: 'someone-else',
}
const GAME = {
  id: 'game-1',
  title: 'A Game',
  poster: '/images/game-1.webp',
  posterSource: 'https://cdn.test/game-1.webp',
  createdBy: 'game-owner',
}

describe('findPosterRow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(movieRepository.byId).mockResolvedValue(null)
    vi.mocked(seriesRepository.byId).mockResolvedValue(null)
    vi.mocked(gameRepository.byId).mockResolvedValue(null)
  })

  it('returns the movie row and does not look up series when the id is a movie', async () => {
    // arrange
    vi.mocked(movieRepository.byId).mockResolvedValue(MOVIE as never)

    // act
    const row = await findPosterRow(MOVIE.id)

    // assert
    expect(row).toEqual({
      poster: MOVIE.poster,
      posterSource: MOVIE.posterSource,
      private: MOVIE.private,
      createdBy: MOVIE.createdBy,
    })
    expect(movieRepository.byId).toHaveBeenCalledExactlyOnceWith(MOVIE.id)
    expect(seriesRepository.byId).not.toHaveBeenCalled()
  })

  it('falls back to the series row when no movie matches', async () => {
    // arrange
    vi.mocked(seriesRepository.byId).mockResolvedValue(SERIES as never)

    // act
    const row = await findPosterRow(SERIES.id)

    // assert
    expect(row).toEqual({
      poster: SERIES.poster,
      posterSource: SERIES.posterSource,
      private: SERIES.private,
      createdBy: SERIES.createdBy,
    })
    expect(movieRepository.byId).toHaveBeenCalledExactlyOnceWith(SERIES.id)
    expect(seriesRepository.byId).toHaveBeenCalledExactlyOnceWith(SERIES.id)
  })

  it('falls back to the game row when no movie or series matches', async () => {
    // arrange
    vi.mocked(gameRepository.byId).mockResolvedValue(GAME as never)

    // act
    const row = await findPosterRow(GAME.id)

    // assert
    // Every game is private-only, so the bare poster route must check the creator too.
    expect(row).toEqual({
      poster: GAME.poster,
      posterSource: GAME.posterSource,
      private: true,
      createdBy: GAME.createdBy,
    })
    expect(movieRepository.byId).toHaveBeenCalledExactlyOnceWith(GAME.id)
    expect(seriesRepository.byId).toHaveBeenCalledExactlyOnceWith(GAME.id)
    expect(gameRepository.byId).toHaveBeenCalledExactlyOnceWith(GAME.id)
  })

  it('returns null when no table holds the id', async () => {
    // arrange
    // act
    const row = await findPosterRow('missing')

    // assert
    expect(row).toBeNull()
    expect(movieRepository.byId).toHaveBeenCalledExactlyOnceWith('missing')
    expect(seriesRepository.byId).toHaveBeenCalledExactlyOnceWith('missing')
    expect(gameRepository.byId).toHaveBeenCalledExactlyOnceWith('missing')
  })

  it('carries only the poster fields, not the rest of the record', async () => {
    // arrange
    vi.mocked(seriesRepository.byId).mockResolvedValue(SERIES as never)

    // act
    const row = await findPosterRow(SERIES.id)

    // assert
    expect(row).not.toBeNull()
    expect(Object.keys(row ?? {}).sort()).toEqual(['createdBy', 'poster', 'posterSource', 'private'])
    expect(row).not.toHaveProperty('title')
    expect(row).not.toHaveProperty('id')
  })
})
