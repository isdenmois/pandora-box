import type { Game, GameSearchItem } from '@/shared/api'

export const makeGame = (overrides: Partial<Game> = {}): Game => ({
  id: 'game-1',
  extId: '1',
  provider: 'rawg',
  title: 'The Witcher 3',
  poster: null,
  posterSource: null,
  year: 2015,
  released: '2015-05-19',
  genres: ['Action', 'RPG'],
  platforms: ['PC'],
  rating: null,
  reason: null,
  played: null,
  playedRating: null,
  playedComment: null,
  plays: null,
  tags: null,
  createdBy: 'user-1',
  createdAt: '2026-01-02T03:04:05.000Z',
  extra: { slug: 'the-witcher-3-wild-hunt' },
  ...overrides,
})

export const makeGameSearchItem = (overrides: Partial<GameSearchItem> = {}): GameSearchItem => ({
  rawgId: '3328',
  slug: 'the-witcher-3-wild-hunt',
  title: 'The Witcher 3: Wild Hunt',
  released: '2015-05-18',
  poster: 'https://media.rawg.io/witcher.jpg',
  genres: ['Action', 'RPG'],
  platforms: ['PC'],
  rating: 4.66,
  metacritic: 93,
  ...overrides,
})
