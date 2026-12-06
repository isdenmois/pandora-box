import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { backfillIds } from '@server/app'
import { table } from '@server/domain'
import { db, idBackfillRepository } from '@server/infra'
import { resetDatabase } from '@server/infra/repositories/__tests__/db-fixtures'
import { createPosterRepository } from '@server/infra/repositories/poster.repository'
import { newId } from '@server/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

let dir: string
let posters: ReturnType<typeof createPosterRepository>

const deps = () => ({ store: idBackfillRepository, posters, newId })

beforeEach(async () => {
  await resetDatabase()
  dir = await mkdtemp(join(tmpdir(), 'pandora-backfill-'))
  posters = createPosterRepository({ dir, enabled: false, maxBytes: 1024 })
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

async function seed() {
  await db.insert(table.user).values([
    { id: 'user-a', username: 'a', passwordHash: 'hash' },
    { id: 'user-b', username: 'b', passwordHash: 'hash' },
  ])
  await db.insert(table.session).values({ id: 'session-1', userId: 'user-a', expiresAt: new Date(Date.now() + 60_000) })
  const movieId = await seedMovie({
    id: 'movie-1',
    createdBy: 'user-a',
    recommendedBy: 'user-b',
    poster: '/images/movie-1.jpg',
  })
  const seriesId = await seedSeries({ id: 'series-1', createdBy: 'user-b', poster: null })
  await db.insert(table.game).values({ id: 'game-1', title: 'A Game', provider: 'manual', createdBy: 'user-a' })
  await db
    .insert(table.movieView)
    .values({ id: 'movie-view-1', movieId, userId: 'user-b', date: '2026-01-01', rating: 8 })
  await db
    .insert(table.seriesView)
    .values({ id: 'series-view-1', seriesId, userId: 'user-a', date: '2026-01-02', rating: 7 })
  await writeFile(join(dir, 'movie-1.jpg'), Uint8Array.from([0xff, 0xd8, 0xff, 1]))
}

async function seedMovie(overrides: Partial<typeof table.movie.$inferInsert>) {
  const row = {
    id: 'movie-1',
    title: 'A Movie',
    createdBy: 'user-a',
    private: false,
    ...overrides,
  }

  await db.insert(table.movie).values(row)

  return row.id
}

async function seedSeries(overrides: Partial<typeof table.series.$inferInsert>) {
  const row = {
    id: 'series-1',
    title: 'A Series',
    createdBy: 'user-a',
    private: false,
    season: 1,
    ...overrides,
  }

  await db.insert(table.series).values(row)

  return row.id
}

describe('backfillIds', () => {
  it('dry run reports the work without touching ids or files', async () => {
    await seed()

    const report = await backfillIds(deps(), { write: false })

    expect(report).toMatchObject({
      changed: { users: 2, sessions: 1, movies: 1, series: 1, games: 1, movieViews: 1, seriesViews: 1 },
      posters: { moves: 1, copied: 0, missing: 0 },
    })
    expect((await db.select().from(table.movie))[0]?.id).toBe('movie-1')
    expect(await readdir(dir)).toEqual(['movie-1.jpg'])
  })

  it('rewrites ids, references, sessions and poster files', async () => {
    await seed()

    const report = await backfillIds(deps(), { write: true })

    expect(report.posters).toEqual({ moves: 1, copied: 1, missing: 0 })

    const users = await db.select().from(table.user)
    const byName = new Map(users.map((row) => [row.username, row.id]))
    const userA = byName.get('a') as string
    const userB = byName.get('b') as string

    expect(users.every((row) => UUID_V7.test(row.id))).toBe(true)

    const [movie] = await db.select().from(table.movie)
    expect(UUID_V7.test(movie?.id ?? '')).toBe(true)
    expect(movie?.createdBy).toBe(userA)
    expect(movie?.recommendedBy).toBe(userB)
    expect(movie?.poster).toBe(`/images/${movie?.id}.jpg`)

    const [session] = await db.select().from(table.session)
    expect(session?.id).toBe('session-1')
    expect(session?.userId).toBe(userA)

    const [movieView] = await db.select().from(table.movieView)
    expect(UUID_V7.test(movieView?.id ?? '')).toBe(true)
    expect(movieView?.movieId).toBe(movie?.id)
    expect(movieView?.userId).toBe(userB)

    const [game] = await db.select().from(table.game)
    expect(UUID_V7.test(game?.id ?? '')).toBe(true)
    expect(game?.createdBy).toBe(userA)

    const [seriesView] = await db.select().from(table.seriesView)
    expect(seriesView?.userId).toBe(userA)

    expect(await readdir(dir)).toEqual([`${movie?.id}.jpg`])
  })

  it('is idempotent', async () => {
    await seed()
    await backfillIds(deps(), { write: true })

    const again = await backfillIds(deps(), { write: true })

    expect(again.changed).toEqual({
      users: 0,
      sessions: 0,
      movies: 0,
      series: 0,
      games: 0,
      movieViews: 0,
      seriesViews: 0,
    })
    expect(again.posters).toEqual({ moves: 0, copied: 0, missing: 0 })
  })

  it('keeps an id that is already v7 and only remaps its references', async () => {
    await db.insert(table.user).values({ id: 'user-a', username: 'a', passwordHash: 'hash' })
    const id = newId()
    await seedMovie({ id, createdBy: 'user-a' })

    await backfillIds(deps(), { write: true })

    const [movie] = await db.select().from(table.movie)
    expect(movie?.id).toBe(id)
    expect(movie?.createdBy).not.toBe('user-a')
  })

  it('rewrites the path of a missing poster and reports it', async () => {
    await db.insert(table.user).values({ id: 'user-a', username: 'a', passwordHash: 'hash' })
    await seedMovie({ id: 'movie-1', createdBy: 'user-a', poster: '/images/movie-1.jpg' })

    const report = await backfillIds(deps(), { write: true })

    expect(report.posters).toEqual({ moves: 1, copied: 0, missing: 1 })
    const [movie] = await db.select().from(table.movie)
    expect(movie?.poster).toBe(`/images/${movie?.id}.jpg`)
  })

  it('leaves a poster that names another record alone and warns', async () => {
    await db.insert(table.user).values({ id: 'user-a', username: 'a', passwordHash: 'hash' })
    await seedMovie({ id: 'movie-1', createdBy: 'user-a', poster: '/images/movie-2.jpg' })

    const report = await backfillIds(deps(), { write: true })

    expect(report.posters).toEqual({ moves: 0, copied: 0, missing: 0 })
    expect(report.warnings).toContain('movie movie-1: poster names movie-2; left untouched')
    const [movie] = await db.select().from(table.movie)
    expect(movie?.poster).toBe('/images/movie-2.jpg')
  })
})
