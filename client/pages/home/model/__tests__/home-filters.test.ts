import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readonly } from 'vue'
import { useMovies } from '@/entities/movie'
import { useSeries } from '@/entities/series'
import type { Movie, Series } from '@/shared/api'
import { useHome } from '../home-filters'

vi.mock('@/entities/movie', () => {
  return {
    useMovies: vi.fn().mockReturnValue({ all: [] }),
  }
})

vi.mock('@/entities/series', () => {
  return {
    useSeries: vi.fn().mockReturnValue({ all: [] }),
  }
})

describe('useHome store', () => {
  let moviesMock: ReturnType<typeof useMovies>
  let seriesMock: ReturnType<typeof useSeries>

  beforeEach(() => {
    setActivePinia(createPinia())

    moviesMock = useMovies()
    seriesMock = useSeries()
  })

  describe('initial sort', () => {
    it('should sort movies by rating by default', () => {
      // arrange
      const a = { id: 'a', rating: 5 } as Movie
      const b = { id: 'b', rating: 3 } as Movie
      const c = { id: 'c', rating: 7 } as Movie

      moviesMock.all = readonly([a, b, c])

      // act
      const store = useHome()

      // assert
      expect(store.movies).toEqual([c, a, b])
    })

    it('should sort series by rating by default', () => {
      // arrange
      const a = { id: 'a', rating: 5 } as Series
      const b = { id: 'b', rating: 3 } as Series
      const c = { id: 'c', rating: 7 } as Series

      seriesMock.all = readonly([a, b, c])

      // act
      const store = useHome()

      // assert
      expect(store.series).toEqual([c, a, b])
    })
  })

  describe('"for me" filter', () => {
    const a = { id: 'a', rating: 5, private: true } as Movie
    const b = { id: 'b', rating: 3 } as Movie
    const c = { id: 'c', rating: 7 } as Movie

    beforeEach(() => {
      moviesMock.all = readonly([a, b, c])
    })

    it('should filter out private movies by default', () => {
      // arrange + act
      const store = useHome()

      // assert
      expect(store.forMe).toBe(false)
      expect(store.movies).toEqual([c, b])
    })

    it('should filter by private when toggle "for me"', () => {
      // arrange
      const store = useHome()

      // act
      store.toggleForMe()

      // assert
      expect(store.forMe).toBe(true)
      expect(store.movies).toEqual([a])
    })
  })

  describe('creator filter', () => {
    const a = { id: 'a', rating: 5, createdBy: 'user-1' } as Movie
    const b = { id: 'b', rating: 3, createdBy: 'user-2' } as Movie

    beforeEach(() => {
      moviesMock.all = readonly([a, b])
    })

    it('should filter by creator', () => {
      // arrange
      const store = useHome()

      // act
      store.toggleCreator('user-2')

      // assert
      expect(store.creator).toBe('user-2')
      expect(store.movies).toEqual([b])
    })

    it('should clear the creator filter when entering "for me"', () => {
      // arrange
      const store = useHome()
      store.toggleCreator('user-1')

      // act
      store.toggleForMe()

      // assert
      expect(store.creator).toBeNull()
    })
  })

  describe('sort mode', () => {
    const a = { title: 'a', rating: 5 } as Movie
    const b = { title: 'b', rating: 3 } as Movie
    const c = { title: 'c', rating: 7 } as Movie
    const d = { title: 'd', rating: 4 } as Movie

    beforeEach(() => {
      moviesMock.all = readonly([a, c, b, d])
    })

    it('should sort by rating by default', () => {
      // arrange + act
      const store = useHome()

      // assert
      expect(store.sort).toBe('season')
      expect(store.movies).toEqual([c, a, d, b])
    })

    it('should sort by title when toggle "sort"', () => {
      // arrange
      const store = useHome()

      // act
      store.toggleSort()

      // assert
      expect(store.sort).toBe('title')
      expect(store.movies).toEqual([a, b, c, d])
    })
  })

  describe('add date sort', () => {
    const older = { title: 'older', createdAt: '2024-01-01T00:00:00.000Z' } as Movie
    const newer = { title: 'newer', createdAt: '2024-01-03T00:00:00.000Z' } as Movie
    const middle = { title: 'middle', createdAt: '2024-01-02T00:00:00.000Z' } as Movie

    beforeEach(() => {
      moviesMock.all = readonly([older, newer, middle])
    })

    it('should cycle to add date after rating and put the newest first', () => {
      // arrange
      const store = useHome()

      // act
      store.toggleSort()
      store.toggleSort()
      store.toggleSort()

      // assert
      expect(store.sort).toBe('added')
      expect(store.movies).toEqual([newer, middle, older])
    })

    it('should cycle back to season after add date', () => {
      // arrange
      const store = useHome()

      // act
      store.toggleSort()
      store.toggleSort()
      store.toggleSort()
      store.toggleSort()

      // assert
      expect(store.sort).toBe('season')
    })
  })
})
