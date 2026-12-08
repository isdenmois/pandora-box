import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readonly } from 'vue'
import { useGames } from '@/entities/game'
import type { Game } from '@/shared/api'
import { useGamesFilters } from '../games-filters'

vi.mock('@/entities/game', () => ({
  useGames: vi.fn().mockReturnValue({ all: [] }),
}))

const makeGame = (overrides: Partial<Game> = {}): Game => ({
  id: 'game-1',
  extId: '1',
  provider: 'rawg',
  title: 'Some Game',
  poster: null,
  posterSource: null,
  year: 2013,
  released: '2013-09-17',
  genres: ['Action'],
  platforms: [],
  rating: null,
  reason: null,
  played: null,
  playedRating: null,
  playedComment: null,
  plays: null,
  tags: null,
  createdBy: 'user-1',
  createdAt: '2026-01-02T03:04:05.000Z',
  extra: {},
  ...overrides,
})

describe('useGamesFilters store', () => {
  let gamesMock: ReturnType<typeof useGames>

  beforeEach(() => {
    setActivePinia(createPinia())
    gamesMock = useGames()
  })

  it('sorts by rating, then year, then title by default', () => {
    // arrange
    const a = makeGame({ id: 'a', title: 'A', rating: 5, year: 2010 })
    const b = makeGame({ id: 'b', title: 'B', rating: 8, year: 2000 })
    const c = makeGame({ id: 'c', title: 'C', rating: 8, year: 2020 })
    gamesMock.all = readonly([a, b, c])

    // act
    const store = useGamesFilters()

    // assert
    expect(store.sort).toBe('rating')
    expect(store.games.map((game) => game.id)).toEqual(['c', 'b', 'a'])
  })

  it('counts the last play rating as the rating to sort by', () => {
    // arrange
    const rated = makeGame({ id: 'rated', rating: 3, playedRating: 9 })
    const unplayed = makeGame({ id: 'unplayed', rating: 8 })
    gamesMock.all = readonly([rated, unplayed])

    // act
    const store = useGamesFilters()

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['rated', 'unplayed'])
  })

  it('sorts unrated and undated games last', () => {
    // arrange
    const rated = makeGame({ id: 'rated', rating: 5, year: 2010, title: 'Rated' })
    const unratedNoYear = makeGame({ id: 'unknown', rating: null, year: null, title: 'Unknown' })
    gamesMock.all = readonly([unratedNoYear, rated])

    // act
    const store = useGamesFilters()

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['rated', 'unknown'])
  })

  it('cycles the sort rating → year → title → add date → rating', () => {
    // arrange
    const store = useGamesFilters()

    // act + assert
    expect(store.sort).toBe('rating')
    store.toggleSort()
    expect(store.sort).toBe('year')
    store.toggleSort()
    expect(store.sort).toBe('title')
    store.toggleSort()
    expect(store.sort).toBe('added')
    expect(store.sortLabel).toBe('add date')
    store.toggleSort()
    expect(store.sort).toBe('rating')
  })

  it('sorts by add date newest first with the title as tie-breaker', () => {
    // arrange
    const older = makeGame({ id: 'older', title: 'Older', createdAt: '2024-01-01T00:00:00.000Z' })
    const newer = makeGame({ id: 'newer', title: 'Newer', createdAt: '2024-01-03T00:00:00.000Z' })
    const sameDayA = makeGame({ id: 'same-a', title: 'Alpha', createdAt: '2024-01-02T00:00:00.000Z' })
    const sameDayB = makeGame({ id: 'same-b', title: 'Beta', createdAt: '2024-01-02T00:00:00.000Z' })
    gamesMock.all = readonly([older, sameDayB, newer, sameDayA])
    const store = useGamesFilters()

    // act
    store.toggleSort()
    store.toggleSort()
    store.toggleSort()

    // assert
    expect(store.sort).toBe('added')
    expect(store.games.map((game) => game.id)).toEqual(['newer', 'same-a', 'same-b', 'older'])
  })

  it('sorts by year descending when selected', () => {
    // arrange
    const older = makeGame({ id: 'older', year: 2001, rating: 9 })
    const newer = makeGame({ id: 'newer', year: 2020, rating: 1 })
    gamesMock.all = readonly([older, newer])
    const store = useGamesFilters()

    // act
    store.toggleSort()

    // assert
    expect(store.sort).toBe('year')
    expect(store.games.map((game) => game.id)).toEqual(['newer', 'older'])
  })

  it('filters by title, case-insensitively and trimmed', () => {
    // arrange
    const witcher = makeGame({ id: 'witcher', title: 'The Witcher 3' })
    const other = makeGame({ id: 'other', title: 'Hades' })
    gamesMock.all = readonly([witcher, other])
    const store = useGamesFilters()

    // act
    store.search = '  WITCHER '

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['witcher'])
  })

  it('single-selects a genre and clears it on a second click', () => {
    // arrange
    const action = makeGame({ id: 'action', genres: ['Action'] })
    const rpg = makeGame({ id: 'rpg', genres: ['RPG'] })
    gamesMock.all = readonly([action, rpg])
    const store = useGamesFilters()

    // act
    store.toggleGenre('Action')

    // assert
    expect(store.genre).toBe('Action')
    expect(store.games.map((game) => game.id)).toEqual(['action'])

    // act
    store.toggleGenre('Action')

    // assert
    expect(store.genre).toBeNull()
    expect(store.games).toHaveLength(2)
  })

  it('switches the genre filter instead of combining it', () => {
    // arrange
    const action = makeGame({ id: 'action', genres: ['Action'] })
    const rpg = makeGame({ id: 'rpg', genres: ['RPG'] })
    gamesMock.all = readonly([action, rpg])
    const store = useGamesFilters()

    // act
    store.toggleGenre('Action')
    store.toggleGenre('RPG')

    // assert
    expect(store.genre).toBe('RPG')
    expect(store.games.map((game) => game.id)).toEqual(['rpg'])
  })

  it('single-selects a year and clears it on a second click', () => {
    // arrange
    const old = makeGame({ id: 'old', year: 1999 })
    const modern = makeGame({ id: 'modern', year: 2020 })
    gamesMock.all = readonly([old, modern])
    const store = useGamesFilters()

    // act
    store.toggleYear(2020)

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['modern'])

    // act
    store.toggleYear(2020)

    // assert
    expect(store.year).toBeNull()
    expect(store.games).toHaveLength(2)
  })

  it('shows unplayed games by default and played ones after the toggle', () => {
    // arrange
    const unplayed = makeGame({ id: 'unplayed', plays: null })
    const played = makeGame({
      id: 'played',
      plays: [{ date: '2026-11-18', rating: 9, comment: '' }],
      played: '2026-11-18',
    })
    gamesMock.all = readonly([unplayed, played])
    const store = useGamesFilters()

    // assert
    expect(store.played).toBe(false)
    expect(store.games.map((game) => game.id)).toEqual(['unplayed'])

    // act
    store.togglePlayed()

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['played'])
  })

  it('keeps only titles released after today while Upcoming is on', () => {
    // arrange
    const future = makeGame({ id: 'future', released: '2999-01-01' })
    const past = makeGame({ id: 'past', released: '2000-01-01' })
    const tba = makeGame({ id: 'tba', released: null })
    gamesMock.all = readonly([future, past, tba])
    const store = useGamesFilters()

    // act
    store.toggleUpcoming()

    // assert
    expect(store.games.map((game) => game.id)).toEqual(['future'])

    // act
    store.toggleUpcoming()

    // assert
    expect(store.upcoming).toBe(false)
    expect(store.games).toHaveLength(3)
  })

  it('derives genre chips from the library, sorted and without duplicates', () => {
    // arrange
    gamesMock.all = readonly([
      makeGame({ id: 'a', genres: ['RPG', 'Action'] }),
      makeGame({ id: 'b', genres: ['Action', 'Indie'] }),
      makeGame({ id: 'c', genres: null }),
    ])

    // act
    const store = useGamesFilters()

    // assert
    expect(store.genres).toEqual(['Action', 'Indie', 'RPG'])
  })

  it('derives year chips newest first and hides games with no year', () => {
    // arrange
    gamesMock.all = readonly([
      makeGame({ id: 'a', year: 2013 }),
      makeGame({ id: 'b', year: 2020 }),
      makeGame({ id: 'c', year: 2013 }),
      makeGame({ id: 'd', year: null }),
    ])

    // act
    const store = useGamesFilters()

    // assert
    expect(store.years).toEqual([2020, 2013])
  })
})
