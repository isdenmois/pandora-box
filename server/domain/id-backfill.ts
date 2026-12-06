import type { ImageExtension } from './poster'

/** `ownerId` is the movie or series a view belongs to. */
export interface ViewRecord {
  id: string
  ownerId: string
  userId: string
}

/** An id together with every reference that has to move with it. */
export interface SharedRecord {
  id: string
  createdBy: string
  recommendedBy: string | null
  poster: string | null
}

export interface GameRecord {
  id: string
  createdBy: string
  poster: string | null
}

/** Every row the backfill reads; ids only, because nothing else moves. */
export interface IdSnapshot {
  users: { id: string }[]
  sessions: { id: string; userId: string }[]
  movies: SharedRecord[]
  series: SharedRecord[]
  games: GameRecord[]
  movieViews: ViewRecord[]
  seriesViews: ViewRecord[]
}

export interface UserChange {
  from: string
  to: string
}

export interface SessionChange {
  id: string
  userId: string
}

export interface RecordChange {
  from: string
  to: string
  createdBy: string
  recommendedBy: string | null
  poster: string | null
}

export interface GameChange {
  from: string
  to: string
  createdBy: string
  poster: string | null
}

export interface ViewChange {
  from: string
  to: string
  ownerId: string
  userId: string
}

export interface IdBackfillChanges {
  users: UserChange[]
  sessions: SessionChange[]
  movies: RecordChange[]
  series: RecordChange[]
  games: GameChange[]
  movieViews: ViewChange[]
  seriesViews: ViewChange[]
}

/** Reads rows; the only write that exists, so a dry run cannot create anything. */
export interface IdBackfillStore {
  read(): Promise<IdSnapshot>
  rewrite(changes: IdBackfillChanges): void | Promise<void>
}

export interface PosterFiles {
  read(fileName: string): Promise<{ bytes: Uint8Array } | null>
  save(recordId: string, extension: ImageExtension, bytes: Uint8Array): Promise<string>
  remove(recordId: string): Promise<void>
}
