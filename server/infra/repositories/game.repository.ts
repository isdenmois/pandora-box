import { type Game, type GameCreate, type GameUpdate, type Play, table } from '@server/domain'
import { newId } from '@server/shared'
import { and, eq } from 'drizzle-orm'
import { db } from '../db'
import { posterRepository } from './poster.instance'
import { posterFieldsFor, posterUpdateFor } from './poster-fields'

/** A submitted `year` only survives when there is no release day to derive it from. */
function yearFor(released: string | null | undefined, year: number | null | undefined) {
  return released ? Number(released.slice(0, 4)) : (year ?? null)
}

/**
 * One user's game library. Ownership is a filter rather than a predicate: there is no shared game,
 * so every read narrows on `createdBy` and the controller answers 404 for a foreign id.
 */
export const gameRepository = {
  async create(data: GameCreate, creatorId: string): Promise<Game> {
    const id = newId()
    const poster = posterFieldsFor(id, data.poster)
    const values = {
      ...data,
      ...poster,
      year: yearFor(data.released, data.year),
      id,
      createdBy: creatorId,
      createdAt: new Date().toISOString(),
    }

    await db.insert(table.game).values(values)

    // Falls back to the table defaults for the play columns instead of restating them here.
    return (await this.byId(id)) as Game
  },

  async getAll(userId: string): Promise<Game[]> {
    return await db.select().from(table.game).where(eq(table.game.createdBy, userId))
  },

  async byId(id: string): Promise<Game | null> {
    const row = await db.query.game.findFirst({ where: eq(table.game.id, id) })

    return row || null
  },

  /** Every id, regardless of owner; used to tell orphans from live files. */
  async allIds(): Promise<string[]> {
    const rows = await db.select({ id: table.game.id }).from(table.game)

    return rows.map((row) => row.id)
  },

  async existsByExtId(extId: string, creatorId: string): Promise<boolean> {
    const rows = await db
      .select({ id: table.game.id })
      .from(table.game)
      .where(and(eq(table.game.createdBy, creatorId), eq(table.game.extId, extId)))
      .limit(1)

    return rows.length > 0
  },

  async update(id: string, data: Partial<GameUpdate>, filePoster?: string): Promise<Game | null> {
    // Poster changes need the stored origin; the rest of the patch does not.
    const stored = data.poster !== undefined ? await this.byId(id) : null
    const { poster: posterInput, ...rest } = data
    const values: Record<string, unknown> = { ...rest }

    if (data.released !== undefined || data.year !== undefined) {
      values.year = yearFor(data.released, data.year)
    }

    let removeFile = false

    if (filePoster) {
      // An uploaded file owns the only copy, so there is no source to download it from again.
      values.poster = filePoster
      values.posterSource = null
    } else if (posterInput !== undefined && stored) {
      const mapped = posterUpdateFor(id, posterInput, stored)

      if (mapped.fields) {
        Object.assign(values, mapped.fields)
      }

      removeFile = mapped.removeFile
    }

    if (removeFile) {
      // The source changed, so the bytes on disk are stale; the next render downloads again.
      await posterRepository.remove(id)
    }

    // A poster replay produces no values at all; Drizzle rejects an empty `set`.
    if (Object.keys(values).length) {
      await db.update(table.game).set(values).where(eq(table.game.id, id))
    }

    return await this.byId(id)
  },

  /** Rewrites only the stored path, used when the downloader corrects the file extension. */
  async setPosterPath(id: string, path: string) {
    await db.update(table.game).set({ poster: path }).where(eq(table.game.id, id))
  },

  async delete(id: string) {
    await db.delete(table.game).where(eq(table.game.id, id))
    await posterRepository.remove(id)
  },

  /** The array and the denormalized latest-play columns are always written together. */
  async appendPlay(id: string, play: Play): Promise<Game | null> {
    const stored = await this.byId(id)

    if (!stored) {
      return null
    }

    await db
      .update(table.game)
      .set({
        plays: [...(stored.plays ?? []), play],
        played: play.date,
        playedRating: play.rating,
        playedComment: play.comment,
      })
      .where(eq(table.game.id, id))

    return await this.byId(id)
  },

  async clearPlays(id: string): Promise<Game | null> {
    await db
      .update(table.game)
      .set({ plays: [], played: null, playedRating: null, playedComment: null })
      .where(eq(table.game.id, id))

    return await this.byId(id)
  },
}
