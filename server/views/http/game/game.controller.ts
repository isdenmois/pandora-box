import type { GameCreate, GameProvider } from '@server/domain'
import { env, gameCatalog, gameRepository, posterRepository } from '@server/infra'
import { type AppEnv, requireAuth } from '@server/views/auth'
import { Hono } from 'hono'
import { conflict, invalid, notFound, unavailable, upstream } from '../error'
import { createPosterUploadHandler, parseJsonPart } from '../poster/poster-upload'
import { posterUploadBody } from '../poster/poster-upload.contract'
import { vform, vjson, vquery } from '../validate'
import { createGameBody, patchGameBody, playGameBody, searchGamesQuery } from './game.contract'

const uploadPoster = createPosterUploadHandler({
  records: gameRepository,
  files: posterRepository,
  parseFields: parseJsonPart(patchGameBody),
  async authorize(id, userId) {
    const row = await gameRepository.byId(id)

    return !!row && row.createdBy === userId
  },
})

/** Every row belongs to exactly one user; a foreign row answers 404, admins included. */
const visible = async (id: string, userId: string) => {
  const row = await gameRepository.byId(id)

  return row && row.createdBy === userId ? row : null
}

/** `provider` and `extId` say the same thing twice; a payload where they disagree is rejected. */
const consistent = (body: Pick<GameCreate, 'provider' | 'extId'>) =>
  body.provider === 'rawg' ? body.extId !== null : body.extId === null

export const gameController = new Hono<AppEnv>()
  .use(requireAuth)
  // `/search` must be registered before `/:id`; Hono matches in registration order.
  .get('/search', vquery(searchGamesQuery), async (c) => {
    const catalog: GameProvider | null = gameCatalog

    if (!catalog) {
      return unavailable(c, 'Game search is not configured')
    }

    try {
      return c.json(await catalog.search(c.req.valid('query').q), 200)
    } catch {
      return upstream(c, 'Game search failed')
    }
  })
  .get('/', async (c) => c.json(await gameRepository.getAll(c.get('user').id), 200))
  .post('/', vjson(createGameBody), async (c) => {
    const body = c.req.valid('json')
    const user = c.get('user')

    if (!consistent(body)) {
      return invalid(c, 'Provider and extId disagree')
    }

    if (body.extId !== null && (await gameRepository.existsByExtId(body.extId, user.id))) {
      return conflict(c, 'Already in your library')
    }

    return c.json(await gameRepository.create(body, user.id), 200)
  })
  .get('/:id', async (c) => {
    const row = await visible(c.req.param('id'), c.get('user').id)

    return row ? c.json(row, 200) : notFound(c)
  })
  // The edit form saves the fields and a picked image file in one request.
  .patch('/:id/poster', vform(posterUploadBody(env.IMAGE_MAX_BYTES)), (c) => uploadPoster(c, c.req.valid('form')))
  .patch('/:id', vjson(patchGameBody), async (c) => {
    const id = c.req.param('id')

    if (!(await visible(id, c.get('user').id))) {
      return notFound(c)
    }

    const updated = await gameRepository.update(id, c.req.valid('json'))

    return updated ? c.json(updated, 200) : notFound(c)
  })
  .post('/:id/play', vjson(playGameBody), async (c) => {
    const id = c.req.param('id')

    if (!(await visible(id, c.get('user').id))) {
      return notFound(c)
    }

    const saved = await gameRepository.appendPlay(id, c.req.valid('json'))

    return saved ? c.json(saved, 200) : notFound(c)
  })
  .delete('/:id/play', async (c) => {
    const id = c.req.param('id')

    if (!(await visible(id, c.get('user').id))) {
      return notFound(c)
    }

    const saved = await gameRepository.clearPlays(id)

    return saved ? c.json(saved, 200) : notFound(c)
  })
  .delete('/:id', async (c) => {
    const id = c.req.param('id')

    if (!(await visible(id, c.get('user').id))) {
      return notFound(c)
    }

    await gameRepository.delete(id)

    return c.body(null, 200)
  })
