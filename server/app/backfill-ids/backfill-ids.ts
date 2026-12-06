import {
  type GameChange,
  type GameRecord,
  type IdBackfillChanges,
  type IdBackfillStore,
  type IdSnapshot,
  IMAGE_URL_PREFIX,
  type ImageExtension,
  isLocalPoster,
  type PosterFiles,
  parsePosterFileName,
  type RecordChange,
  type SharedRecord,
  type ViewChange,
  type ViewRecord,
} from '@server/domain'

/** RFC 9562 version and variant nibbles; v4 ids (and every older fixture) fail this. */
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const isUuidV7 = (id: string) => UUID_V7.test(id)

export interface PosterMove {
  /** The record's new id; the file is written as `<recordId>.<extension>`. */
  recordId: string
  fromFileName: string
  extension: ImageExtension
}

export interface BackfillPlan {
  changes: IdBackfillChanges
  posterMoves: PosterMove[]
  warnings: string[]
}

export interface BackfillDeps {
  store: IdBackfillStore
  posters: PosterFiles
  newId: () => string
}

export interface BackfillOptions {
  /** `false` reads every poster it would move, but writes neither rows nor files. */
  write: boolean
}

export interface BackfillReport {
  write: boolean
  changed: {
    users: number
    sessions: number
    movies: number
    series: number
    games: number
    movieViews: number
    seriesViews: number
  }
  posters: { moves: number; copied: number; missing: number }
  warnings: string[]
}

interface RecordPlan<Change> {
  changes: Change[]
  /** Every old id mapped to the id the row has after the run. */
  ids: Map<string, string>
}

const posterPathFor = (recordId: string, extension: ImageExtension) => `${IMAGE_URL_PREFIX}/${recordId}.${extension}`

/**
 * A record's poster path embeds its id, so the file has to be renamed with the row. A path that
 * names a different id (or an origin URL) is already inconsistent and is left alone.
 */
function planPoster(
  poster: string | null,
  record: { id: string; to: string; label: string },
  plan: BackfillPlan,
): string | null {
  if (!poster) {
    return null
  }

  if (!isLocalPoster(poster)) {
    plan.warnings.push(`${record.label} ${record.id}: poster is not a local path; left untouched`)

    return poster
  }

  const parsed = parsePosterFileName(poster.slice(IMAGE_URL_PREFIX.length + 1))

  if (!parsed || parsed.id !== record.id) {
    plan.warnings.push(`${record.label} ${record.id}: poster names ${parsed?.id ?? 'no record'}; left untouched`)

    return poster
  }

  if (record.to === record.id) {
    return poster
  }

  plan.posterMoves.push({
    recordId: record.to,
    fromFileName: `${record.id}.${parsed.extension}`,
    extension: parsed.extension,
  })

  return posterPathFor(record.to, parsed.extension)
}

function idFor(id: string, newId: () => string): string {
  return isUuidV7(id) ? id : newId()
}

function planSharedRecords(
  rows: SharedRecord[],
  label: string,
  plan: BackfillPlan,
  newId: () => string,
  remapUser: (id: string) => string,
): RecordPlan<RecordChange> {
  const result: RecordPlan<RecordChange> = { changes: [], ids: new Map() }

  for (const row of rows) {
    const to = idFor(row.id, newId)
    result.ids.set(row.id, to)
    const createdBy = remapUser(row.createdBy)
    const recommendedBy = row.recommendedBy ? remapUser(row.recommendedBy) : null
    const poster = planPoster(row.poster, { id: row.id, to, label }, plan)
    const changed =
      to !== row.id || createdBy !== row.createdBy || recommendedBy !== row.recommendedBy || poster !== row.poster

    if (changed) {
      result.changes.push({ from: row.id, to, createdBy, recommendedBy, poster })
    }
  }

  return result
}

function planGameRecords(
  rows: GameRecord[],
  label: string,
  plan: BackfillPlan,
  newId: () => string,
  remapUser: (id: string) => string,
): RecordPlan<GameChange> {
  const result: RecordPlan<GameChange> = { changes: [], ids: new Map() }

  for (const row of rows) {
    const to = idFor(row.id, newId)
    result.ids.set(row.id, to)
    const createdBy = remapUser(row.createdBy)
    const poster = planPoster(row.poster, { id: row.id, to, label }, plan)
    const changed = to !== row.id || createdBy !== row.createdBy || poster !== row.poster

    if (changed) {
      result.changes.push({ from: row.id, to, createdBy, poster })
    }
  }

  return result
}

function planViews(
  rows: ViewRecord[],
  ownerIds: Map<string, string>,
  newId: () => string,
  remapUser: (id: string) => string,
): ViewChange[] {
  return rows.flatMap((row) => {
    const to = idFor(row.id, newId)
    const ownerId = ownerIds.get(row.ownerId) ?? row.ownerId
    const userId = remapUser(row.userId)
    const changed = to !== row.id || ownerId !== row.ownerId || userId !== row.userId

    return changed ? [{ from: row.id, to, ownerId, userId }] : []
  })
}

function warnAboutReferences(
  plan: BackfillPlan,
  known: ReadonlySet<string> | ReadonlyMap<string, string>,
  id: string | null,
  description: string,
  label: string,
): void {
  if (id && !known.has(id)) {
    plan.warnings.push(`${label}: ${description} ${id} does not exist; reference left untouched`)
  }
}

/**
 * Pure: one pass over the snapshot produces every row change and poster move. Already-v7 ids are
 * kept, which makes a second run a no-op even when only the users came from an older backup.
 */
export function planIdBackfill(snapshot: IdSnapshot, newId: () => string): BackfillPlan {
  const plan: BackfillPlan = { changes: emptyChanges(), posterMoves: [], warnings: [] }
  const userIds = new Map(snapshot.users.filter((user) => !isUuidV7(user.id)).map((user) => [user.id, newId()]))
  const remapUser = (id: string) => userIds.get(id) ?? id

  plan.changes.users = [...userIds].map(([from, to]) => ({ from, to }))
  plan.changes.sessions = snapshot.sessions.flatMap((session) => {
    const userId = remapUser(session.userId)

    return userId === session.userId ? [] : [{ id: session.id, userId }]
  })

  const movies = planSharedRecords(snapshot.movies, 'movie', plan, newId, remapUser)
  const series = planSharedRecords(snapshot.series, 'series', plan, newId, remapUser)
  const games = planGameRecords(snapshot.games, 'game', plan, newId, remapUser)

  plan.changes.movies = movies.changes
  plan.changes.series = series.changes
  plan.changes.games = games.changes
  plan.changes.movieViews = planViews(snapshot.movieViews, movies.ids, newId, remapUser)
  plan.changes.seriesViews = planViews(snapshot.seriesViews, series.ids, newId, remapUser)

  const knownUsers = new Set(snapshot.users.map((user) => user.id))

  for (const row of snapshot.movies) {
    warnAboutReferences(plan, knownUsers, row.createdBy, 'creator', 'movie')
    warnAboutReferences(plan, knownUsers, row.recommendedBy, 'recommender', 'movie')
  }

  for (const row of snapshot.series) {
    warnAboutReferences(plan, knownUsers, row.createdBy, 'creator', 'series')
    warnAboutReferences(plan, knownUsers, row.recommendedBy, 'recommender', 'series')
  }

  for (const row of snapshot.games) {
    warnAboutReferences(plan, knownUsers, row.createdBy, 'creator', 'game')
  }

  for (const view of snapshot.movieViews) {
    warnAboutReferences(plan, movies.ids, view.ownerId, 'movie', 'movie view')
    warnAboutReferences(plan, knownUsers, view.userId, 'viewer', 'movie view')
  }

  for (const view of snapshot.seriesViews) {
    warnAboutReferences(plan, series.ids, view.ownerId, 'series', 'series view')
    warnAboutReferences(plan, knownUsers, view.userId, 'viewer', 'series view')
  }

  return plan
}

function emptyChanges(): IdBackfillChanges {
  return { users: [], sessions: [], movies: [], series: [], games: [], movieViews: [], seriesViews: [] }
}

function totalChanges(changes: IdBackfillChanges): number {
  return (
    changes.users.length +
    changes.sessions.length +
    changes.movies.length +
    changes.series.length +
    changes.games.length +
    changes.movieViews.length +
    changes.seriesViews.length
  )
}

/**
 * Copies each poster under the record's new id, rewrites every row in one transaction, then drops
 * the old files. A copy that fails leaves the database and the old files untouched; a commit that
 * fails deletes the copies instead.
 */
export async function backfillIds(deps: BackfillDeps, options: BackfillOptions): Promise<BackfillReport> {
  const plan = planIdBackfill(await deps.store.read(), deps.newId)
  const report: BackfillReport = {
    write: options.write,
    changed: {
      users: plan.changes.users.length,
      sessions: plan.changes.sessions.length,
      movies: plan.changes.movies.length,
      series: plan.changes.series.length,
      games: plan.changes.games.length,
      movieViews: plan.changes.movieViews.length,
      seriesViews: plan.changes.seriesViews.length,
    },
    posters: { moves: plan.posterMoves.length, copied: 0, missing: 0 },
    warnings: plan.warnings,
  }

  if (options.write && totalChanges(plan.changes) === 0) {
    return report
  }

  const copies: PosterMove[] = []

  try {
    for (const move of plan.posterMoves) {
      const file = await deps.posters.read(move.fromFileName)

      if (!file) {
        report.posters.missing++
        continue
      }

      if (!options.write) {
        continue
      }

      // Copy rather than rename: a manual poster has no source, so the old file must survive until
      // the row transaction commits.
      await deps.posters.save(move.recordId, move.extension, file.bytes)
      copies.push(move)
      report.posters.copied++
    }
  } catch (error) {
    await Promise.all(copies.map((move) => deps.posters.remove(move.recordId)))
    throw error
  }

  if (!options.write) {
    return report
  }

  try {
    await deps.store.rewrite(plan.changes)
  } catch (error) {
    await Promise.all(copies.map((move) => deps.posters.remove(move.recordId)))
    throw error
  }

  for (const move of copies) {
    await deps.posters.remove(move.fromFileName.slice(0, move.fromFileName.lastIndexOf('.')))
  }

  return report
}
