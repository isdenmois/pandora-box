import { beforeEach, describe, expect, it } from 'vitest'
import { request, requestBytes, resetDatabase, seedSession } from '../support/api'
import { PNG, uploadPosterForm } from '../support/poster'
import { gamePayload } from '../support/records'

const PATH = '/v1/game'

interface GameRow {
  id: string
  title: string
  createdBy: string
  createdAt: string
  rating: number | null
  plays: unknown[]
  played: string | null
  playedRating: number | null
  playedComment: string | null
}

describe('server e2e: game library', () => {
  beforeEach(resetDatabase)

  it('requires a session to read or create', async () => {
    // act
    const list = await request({ path: PATH })
    const create = await request({ method: 'POST', path: PATH, body: gamePayload() })

    // assert
    expect(list.status).toBe(401)
    expect(create.status).toBe(401)
  })

  it('sets the creator from the session, not the body', async () => {
    // arrange
    const alice = await seedSession('alice')

    // act
    const created = await request<GameRow>({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ createdBy: 'someone-else', createdAt: '2000-01-01T00:00:00.000Z', rating: 8.9 }),
    })

    // assert
    expect(created.status).toBe(200)
    expect(created.body.createdBy).toBe(alice.id)
    expect(new Date(created.body.createdAt).toISOString()).toBe(created.body.createdAt)
    expect(created.body.createdAt).not.toBe('2000-01-01T00:00:00.000Z')
    // The client seeds this from RAWG; the route stores it like any other rating.
    expect(created.body.rating).toBe(8.9)
  })

  it('keeps the library per-user and answers 404 on every foreign route', async () => {
    // arrange
    const alice = await seedSession('alice')
    const bob = await seedSession('bob')
    const created = await request<GameRow>({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload(),
    })
    const id = created.body.id

    // act
    const listForBob = await request<GameRow[]>({ path: PATH, cookie: bob.cookie })
    const readForBob = await request({ path: `${PATH}/${id}`, cookie: bob.cookie })
    const patchForBob = await request({
      method: 'PATCH',
      path: `${PATH}/${id}`,
      cookie: bob.cookie,
      body: { title: 'Hijacked' },
    })
    const playForBob = await request({
      method: 'POST',
      path: `${PATH}/${id}/play`,
      cookie: bob.cookie,
      body: { date: '2026-11-18', rating: 9, comment: '' },
    })
    const clearForBob = await request({ method: 'DELETE', path: `${PATH}/${id}/play`, cookie: bob.cookie })
    const deleteForBob = await request({ method: 'DELETE', path: `${PATH}/${id}`, cookie: bob.cookie })
    const readForAlice = await request<GameRow>({ path: `${PATH}/${id}`, cookie: alice.cookie })

    // assert
    expect(listForBob.body).toEqual([])
    expect(readForBob.status).toBe(404)
    expect(patchForBob.status).toBe(404)
    expect(playForBob.status).toBe(404)
    expect(clearForBob.status).toBe(404)
    expect(deleteForBob.status).toBe(404)
    expect(readForAlice.body.title).toBe('A Game')
  })

  it('rejects a second RAWG row for the same user but allows it for another user', async () => {
    // arrange
    const alice = await seedSession('alice')
    const bob = await seedSession('bob')
    await request({ method: 'POST', path: PATH, cookie: alice.cookie, body: gamePayload() })

    // act
    const duplicate = await request({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ title: 'Same game' }),
    })
    const forBob = await request({ method: 'POST', path: PATH, cookie: bob.cookie, body: gamePayload() })

    // assert
    expect(duplicate.status).toBe(409)
    expect(forBob.status).toBe(200)
  })

  it('allows manual rows without an extId, duplicates included', async () => {
    // arrange
    const alice = await seedSession('alice')
    const manual = gamePayload({ provider: 'manual', extId: null, released: null, year: 1999 })

    // act
    const first = await request({ method: 'POST', path: PATH, cookie: alice.cookie, body: manual })
    const second = await request({ method: 'POST', path: PATH, cookie: alice.cookie, body: manual })

    // assert
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
  })

  it('rejects a payload where provider and extId disagree', async () => {
    // arrange
    const alice = await seedSession('alice')

    // act
    const manualWithId = await request({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ provider: 'manual' }),
    })
    const rawgWithoutId = await request({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ extId: null }),
    })

    // assert
    expect(manualWithId.status).toBe(422)
    expect(rawgWithoutId.status).toBe(422)
  })

  it('appends a play and clears it again, keeping the denormalized columns in step', async () => {
    // arrange
    const alice = await seedSession('alice')
    const created = await request<GameRow>({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload(),
    })
    const id = created.body.id

    // act
    const played = await request<GameRow>({
      method: 'POST',
      path: `${PATH}/${id}/play`,
      cookie: alice.cookie,
      body: { date: '2026-11-18', rating: 9, comment: 'Finished it' },
    })
    const cleared = await request<GameRow>({ method: 'DELETE', path: `${PATH}/${id}/play`, cookie: alice.cookie })

    // assert
    expect(played.body).toMatchObject({
      played: '2026-11-18',
      playedRating: 9,
      playedComment: 'Finished it',
    })
    expect(played.body.plays).toEqual([{ date: '2026-11-18', rating: 9, comment: 'Finished it' }])
    expect(cleared.body).toMatchObject({ plays: [], played: null, playedRating: null, playedComment: null })
  })

  it('answers 503 to search while no RAWG key is configured', async () => {
    // arrange
    const alice = await seedSession('alice')

    // act
    const response = await request({ path: `${PATH}/search?q=witcher`, cookie: alice.cookie })

    // assert
    expect(response.status).toBe(503)
    expect(response.body).toEqual({ error: { code: 'unavailable', message: 'Game search is not configured' } })
  })

  it('validates the search query before reaching the provider', async () => {
    // arrange
    const alice = await seedSession('alice')

    // act
    const response = await request({ path: `${PATH}/search?q=ab`, cookie: alice.cookie })

    // assert
    expect(response.status).toBe(422)
  })

  it('round-trips an uploaded poster through the shared image route', async () => {
    // arrange
    const alice = await seedSession('alice')
    const created = await request<GameRow>({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ provider: 'manual', extId: null }),
    })
    const id = created.body.id

    // act
    const uploaded = await request<{ title: string; poster: string; posterSource: string | null }>({
      method: 'PATCH',
      path: `${PATH}/${id}/poster`,
      cookie: alice.cookie,
      form: uploadPosterForm({ title: 'After' }),
    })
    const served = await requestBytes({ path: `/images/${id}.png`, base: 'root' })

    // assert
    expect(uploaded.status).toBe(200)
    expect(uploaded.body).toMatchObject({ title: 'After', poster: `/images/${id}.png`, posterSource: null })
    expect(served.status).toBe(200)
    expect(served.contentType).toBe('image/png')
    expect(Buffer.from(served.bytes).equals(PNG)).toBe(true)
  })

  it('keeps a game poster file addressable for its owner only', async () => {
    // arrange
    const alice = await seedSession('alice')
    const bob = await seedSession('bob')
    const created = await request<GameRow>({
      method: 'POST',
      path: PATH,
      cookie: alice.cookie,
      body: gamePayload({ poster: 'http://127.0.0.1/poster.jpg' }),
    })

    // act
    // The image route answers hits unauthenticated, exactly like movie and series posters.
    const coldMiss = await requestBytes({ path: `/images/${created.body.id}.jpg`, base: 'root' })
    const foreignDrop = await request({ method: 'DELETE', path: `/v1/poster/${created.body.id}`, cookie: bob.cookie })
    const ownerDrop = await request({ method: 'DELETE', path: `/v1/poster/${created.body.id}`, cookie: alice.cookie })

    // assert
    expect(coldMiss.status).toBe(302)
    expect(coldMiss.location).toBe('http://127.0.0.1/poster.jpg')
    expect(foreignDrop.status).toBe(404)
    expect(ownerDrop.status).toBe(200)
  })
})
