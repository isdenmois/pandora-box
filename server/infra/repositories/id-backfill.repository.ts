import type { IdBackfillChanges, IdBackfillStore, IdSnapshot } from '@server/domain'
import { table } from '@server/domain'
import { eq } from 'drizzle-orm'
import { db } from '../db'

/**
 * Every row whose id or reference changes. Ids are opaque, so this reads columns only; the app
 * decides the new values and this layer applies them in one transaction.
 */
export const idBackfillRepository: IdBackfillStore = {
  async read(): Promise<IdSnapshot> {
    const [users, sessions, movies, series, games, movieViews, seriesViews] = await Promise.all([
      db.select({ id: table.user.id }).from(table.user),
      db.select({ id: table.session.id, userId: table.session.userId }).from(table.session),
      db
        .select({
          id: table.movie.id,
          createdBy: table.movie.createdBy,
          recommendedBy: table.movie.recommendedBy,
          poster: table.movie.poster,
        })
        .from(table.movie),
      db
        .select({
          id: table.series.id,
          createdBy: table.series.createdBy,
          recommendedBy: table.series.recommendedBy,
          poster: table.series.poster,
        })
        .from(table.series),
      db.select({ id: table.game.id, createdBy: table.game.createdBy, poster: table.game.poster }).from(table.game),
      db
        .select({ id: table.movieView.id, ownerId: table.movieView.movieId, userId: table.movieView.userId })
        .from(table.movieView),
      db
        .select({ id: table.seriesView.id, ownerId: table.seriesView.seriesId, userId: table.seriesView.userId })
        .from(table.seriesView),
    ])

    return { users, sessions, movies, series, games, movieViews, seriesViews }
  },

  rewrite(changes: IdBackfillChanges): void {
    // Foreign keys are off, so the order only keeps the transaction readable: owners, then rows,
    // then the rows that point at them.
    db.transaction((tx) => {
      for (const row of changes.users) {
        tx.update(table.user).set({ id: row.to }).where(eq(table.user.id, row.from)).run()
      }

      for (const row of changes.sessions) {
        tx.update(table.session).set({ userId: row.userId }).where(eq(table.session.id, row.id)).run()
      }

      for (const row of changes.movies) {
        tx.update(table.movie)
          .set({ id: row.to, createdBy: row.createdBy, recommendedBy: row.recommendedBy, poster: row.poster })
          .where(eq(table.movie.id, row.from))
          .run()
      }

      for (const row of changes.series) {
        tx.update(table.series)
          .set({ id: row.to, createdBy: row.createdBy, recommendedBy: row.recommendedBy, poster: row.poster })
          .where(eq(table.series.id, row.from))
          .run()
      }

      for (const row of changes.games) {
        tx.update(table.game)
          .set({ id: row.to, createdBy: row.createdBy, poster: row.poster })
          .where(eq(table.game.id, row.from))
          .run()
      }

      for (const row of changes.movieViews) {
        tx.update(table.movieView)
          .set({ id: row.to, movieId: row.ownerId, userId: row.userId })
          .where(eq(table.movieView.id, row.from))
          .run()
      }

      for (const row of changes.seriesViews) {
        tx.update(table.seriesView)
          .set({ id: row.to, seriesId: row.ownerId, userId: row.userId })
          .where(eq(table.seriesView.id, row.from))
          .run()
      }
    })
  },
}
