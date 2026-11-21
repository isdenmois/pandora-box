import { describe, expect, it } from 'vitest'
import { ratingFromRawg } from '../rawg-rating'

describe('ratingFromRawg', () => {
  it('doubles the RAWG community rating onto the 0-10 scale, rounded to one decimal', () => {
    // act + assert
    expect(ratingFromRawg({ rating: 4.46, metacritic: 92 })).toBe(8.9)
    expect(ratingFromRawg({ rating: 3.81, metacritic: 73 })).toBe(7.6)
    expect(ratingFromRawg({ rating: 5, metacritic: null })).toBe(10)
  })

  it('falls back to Metacritic divided by ten when RAWG has no score', () => {
    // act + assert
    expect(ratingFromRawg({ rating: null, metacritic: 73 })).toBe(7.3)
    expect(ratingFromRawg({ rating: null, metacritic: 100 })).toBe(10)
  })

  it('treats a zero community score as absent and uses Metacritic', () => {
    // act + assert
    expect(ratingFromRawg({ rating: 0, metacritic: 73 })).toBe(7.3)
  })

  it('answers null when neither source has a score', () => {
    // act + assert
    expect(ratingFromRawg({ rating: null, metacritic: null })).toBeNull()
    expect(ratingFromRawg({ rating: 0, metacritic: 0 })).toBeNull()
  })
})
