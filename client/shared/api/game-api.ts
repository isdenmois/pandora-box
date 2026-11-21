import type { GameAppType } from '@server/views/http/app-type'
import type { Game, GameCreate, GameUpdate, Play } from '@/server/entities'
import type { GameSearchItem } from '@/server/game-provider'
import { createClient } from './client'
import { ensure, unwrap } from './request'

export type { Game, GameCreate, GameSearchItem, GameUpdate, Play }

const games = createClient<GameAppType>('/api/v1/game')

export const game = {
  create: async (body: GameCreate) => unwrap(await games.index.$post({ json: body })),
  getAll: async () => unwrap(await games.index.$get()),
  byId: async (id: string) => unwrap(await games[':id'].$get({ param: { id } })),
  delete: async (id: string) => {
    await ensure(await games[':id'].$delete({ param: { id } }))
  },
  // The server returns the stored row, which is how the localized `poster` path reaches the client.
  patch: async (id: string, data: Partial<GameUpdate>) =>
    unwrap(await games[':id'].$patch({ param: { id }, json: data })),
  /** Fields and a picked image file in one request; the file wins over `data.poster`. */
  savePoster: async (id: string, data: Partial<GameUpdate>, file: File) =>
    unwrap(
      await games[':id'].poster.$patch({
        param: { id },
        form: { data: JSON.stringify(data), file },
      }),
    ),
  /** RAWG search; answers `503` when no key is configured. */
  search: async (q: string) => unwrap(await games.search.$get({ query: { q } })),
  appendPlay: async (id: string, play: Play) => unwrap(await games[':id'].play.$post({ param: { id }, json: play })),
  clearPlays: async (id: string) => unwrap(await games[':id'].play.$delete({ param: { id } })),
}
