import { describe, expect, it } from 'vitest'
import { normalizeRow } from '../backup-fields'

const OLD_ROW = {
  id: 'movie-1',
  title: 'Old Movie',
  poster: 'https://cdn.example.com/poster.jpg',
  userId: 'user-1',
  private: null,
}

describe('backup row normalization', () => {
  it('maps a legacy userId to createdBy and drops the old key', () => {
    // act
    const row = normalizeRow('movie', OLD_ROW, 'admin-id')

    // assert
    expect(row).toMatchObject({ createdBy: 'user-1', private: false })
    expect(row).not.toHaveProperty('recommendedBy')
    expect(row).not.toHaveProperty('userId')
  })

  it('strips a retired recommender and keeps a createdAt from a new backup', () => {
    // arrange
    const row = normalizeRow(
      'movie',
      { ...OLD_ROW, recommendedBy: 'user-2', createdAt: '2025-06-01T10:20:30.400Z' },
      'admin-id',
    )

    // assert
    expect(row).not.toHaveProperty('recommendedBy')
    expect(row).toMatchObject({ createdAt: '2025-06-01T10:20:30.400Z' })
  })

  it('assigns an ownerless row to the fallback creator', () => {
    // act
    const row = normalizeRow('movie', { ...OLD_ROW, userId: null }, 'admin-id')

    // assert
    expect(row).toMatchObject({ createdBy: 'admin-id' })
  })

  it('keeps a createdBy written by the new version', () => {
    // act
    const row = normalizeRow('movie', { ...OLD_ROW, createdBy: 'new-id', userId: 'old-id' }, 'admin-id')

    // assert
    expect(row).toMatchObject({ createdBy: 'new-id' })
  })

  it('localizes a pre-split remote poster', () => {
    // act
    const row = normalizeRow('movie', OLD_ROW, 'admin-id')

    // assert
    expect(row).toMatchObject({
      poster: '/images/movie-1.jpg',
      posterSource: 'https://cdn.example.com/poster.jpg',
    })
  })

  it('refuses to restore an ownerless row without a fallback', () => {
    // act + assert
    expect(() => normalizeRow('movie', { ...OLD_ROW, userId: null }, null)).toThrow(
      'Backup contains rows without an owner',
    )
  })

  it('localizes a game poster without injecting movie columns', () => {
    // arrange
    const oldGame = {
      id: 'game-1',
      title: 'Old Game',
      poster: 'https://cdn.example.com/game.webp',
      createdBy: 'user-1',
    }

    // act
    const row = normalizeRow('game', oldGame, 'admin-id')

    // assert
    expect(row).toMatchObject({
      createdBy: 'user-1',
      poster: '/images/game-1.webp',
      posterSource: 'https://cdn.example.com/game.webp',
    })
    expect(row).not.toHaveProperty('private')
    expect(row).not.toHaveProperty('recommendedBy')
  })
})
