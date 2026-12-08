import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, type Game, type GameCreate, type GameUpdate, type Play } from '@/shared/api'
import { useGames } from '../game'

const makeGame = (overrides: Partial<Game> = {}): Game => ({
  id: 'game-1',
  extId: '3498',
  provider: 'rawg',
  title: 'Some Game',
  poster: null,
  posterSource: null,
  year: 2013,
  released: '2013-09-17',
  genres: ['Action'],
  platforms: ['PlayStation 5'],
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

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

describe('useGames store', () => {
  it('refresh loads games and toggles loading', async () => {
    // arrange
    const row = makeGame()
    let resolve!: (rows: Game[]) => void
    const pending = new Promise<Game[]>((done) => {
      resolve = done
    })
    vi.spyOn(api.games, 'getAll').mockReturnValue(pending)

    const store = useGames()

    // act
    const refreshing = store.refresh()

    // assert
    expect(store.isLoading).toBe(true)

    // act
    resolve([row])
    await refreshing

    // assert
    expect(store.isLoading).toBe(false)
    expect(store.all).toEqual([row])
  })

  it('create appends the returned game', async () => {
    // arrange
    const existing = makeGame({ id: 'game-0', title: 'Existing' })
    const created = makeGame({ id: 'game-2', title: 'New Game' })
    vi.spyOn(api.games, 'create').mockResolvedValue(created)

    const store = useGames()
    store.all = [existing]

    // act
    const saved = await store.create({ title: 'New Game' } as unknown as GameCreate)

    // assert
    expect(saved).toEqual(created)
    expect(store.all).toEqual([existing, created])
  })

  it('byId returns a cached row without calling the API', async () => {
    // arrange
    const row = makeGame()
    const byId = vi.spyOn(api.games, 'byId')

    const store = useGames()
    store.all = [row]

    // act
    const result = await store.byId('game-1')

    // assert
    expect(result).toEqual(row)
    expect(byId).not.toHaveBeenCalled()
  })

  it('byId fetches once and caches the row when it is absent', async () => {
    // arrange
    const fetched = makeGame({ id: 'game-2', title: 'Fetched' })
    const byId = vi.spyOn(api.games, 'byId').mockResolvedValue(fetched)

    const store = useGames()

    // act
    await store.byId('game-2')
    await store.byId('game-2')

    // assert
    expect(byId).toHaveBeenCalledExactlyOnceWith('game-2')
    expect(store.all).toEqual([fetched])
  })

  it('delete removes the row and calls the API', async () => {
    // arrange
    const kept = makeGame({ id: 'game-0' })
    const removed = makeGame({ id: 'game-2' })
    vi.spyOn(api.games, 'delete').mockResolvedValue(undefined)

    const store = useGames()
    store.all = [kept, removed]

    // act
    await store.delete('game-2')

    // assert
    expect(store.all).toEqual([kept])
    expect(api.games.delete).toHaveBeenCalledExactlyOnceWith('game-2')
  })

  it('update sends a picked file through the multipart save and takes the server row', async () => {
    // arrange
    const existed = makeGame({ poster: '/images/game-1.jpg', posterSource: 'https://cdn/old.jpg' })
    const revised = makeGame({ poster: '/images/game-1.png', posterSource: null })
    const file = new File([new Uint8Array([1])], 'poster.png', { type: 'image/png' })

    const savePoster = vi.spyOn(api.games, 'savePoster').mockResolvedValue(revised)
    const patch = vi.spyOn(api.games, 'patch')

    const store = useGames()
    store.all = [existed]

    // act
    await store.update('game-1', { title: 'Some Game' } as GameUpdate, file)

    // assert
    expect(savePoster).toHaveBeenCalledExactlyOnceWith('game-1', { title: 'Some Game' }, file)
    expect(patch).not.toHaveBeenCalled()
    expect(store.all[0]).toEqual(revised)
  })

  it('update without a file patches the row and takes the server row', async () => {
    // arrange
    const existed = makeGame({ title: 'Old' })
    const revised = makeGame({ title: 'Edited', genres: ['RPG'] })

    const patch = vi.spyOn(api.games, 'patch').mockResolvedValue(revised)
    const savePoster = vi.spyOn(api.games, 'savePoster')

    const store = useGames()
    store.all = [existed]

    // act
    await store.update('game-1', { title: 'Edited', genres: ['RPG'] })

    // assert
    expect(patch).toHaveBeenCalledExactlyOnceWith('game-1', { title: 'Edited', genres: ['RPG'] })
    expect(savePoster).not.toHaveBeenCalled()
    expect(store.all[0]).toEqual(revised)
  })

  it('redownloadPoster merges the poster fields the route returns', async () => {
    // arrange
    const existed = makeGame({ poster: '/images/game-1.jpg', posterSource: null })
    const saved = {
      poster: '/images/game-1.jpg',
      posterSource: 'https://cdn/poster.jpg',
      private: false,
      createdBy: 'user-1',
    }
    vi.spyOn(api.poster, 'redownload').mockResolvedValue(saved)

    const store = useGames()
    store.all = [existed]

    // act
    await store.redownloadPoster('game-1')

    // assert
    expect(api.poster.redownload).toHaveBeenCalledExactlyOnceWith('game-1')
    expect(store.all[0]).toMatchObject({ poster: saved.poster, posterSource: saved.posterSource })
  })

  it('markPlayed takes the server row with its play columns', async () => {
    // arrange
    const existed = makeGame({ plays: null })
    const play: Play = { date: '2026-11-18', rating: 9, comment: 'Finished it' }
    const revised = makeGame({
      plays: [play],
      played: play.date,
      playedRating: play.rating,
      playedComment: play.comment,
    })
    const appendPlay = vi.spyOn(api.games, 'appendPlay').mockResolvedValue(revised)

    const store = useGames()
    store.all = [existed]

    // act
    await store.markPlayed('game-1', play)

    // assert
    expect(appendPlay).toHaveBeenCalledExactlyOnceWith('game-1', play)
    expect(store.all[0]).toEqual(revised)
    expect(store.all[0].plays).toEqual([play])
  })

  it('clearPlays takes the server row with empty plays', async () => {
    // arrange
    const existed = makeGame({ plays: [], played: '2026-11-18', playedRating: 9, playedComment: 'Done' })
    const revised = makeGame({ plays: [], played: null, playedRating: null, playedComment: null })
    const clearPlays = vi.spyOn(api.games, 'clearPlays').mockResolvedValue(revised)

    const store = useGames()
    store.all = [existed]

    // act
    await store.clearPlays('game-1')

    // assert
    expect(clearPlays).toHaveBeenCalledExactlyOnceWith('game-1')
    expect(store.all[0]).toEqual(revised)
  })
})
