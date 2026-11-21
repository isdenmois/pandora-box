import { admin } from './admin-api'
import { auth } from './auth-api'
import { game as games } from './game-api'
import { movie } from './movie-api'
import { poster } from './poster-api'
import { type SearchItem, type SearchItemDetails, search } from './search-api'
import { series } from './series-api'
import { type User, type UserSummary, user } from './user-api'

export type * from './admin-api'
export type * from './game-api'
export type * from './movie-api'
export type * from './poster-api'
export type * from './series-api'
export type { SearchItem, SearchItemDetails, User, UserSummary }

export const api = {
  auth,
  admin,
  games,
  movie,
  poster,
  search,
  series,
  user,
}
