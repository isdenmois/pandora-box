import { gameRepository, movieRepository, seriesRepository } from '@server/infra'

export interface PosterRow {
  poster: string | null
  posterSource: string | null
  private: boolean
  createdBy: string
}

/**
 * Only one of the two tables holds an id, and posters are addressed per record rather than per
 * type: both the image route and the re-download route take a bare id.
 */
export async function findPosterRow(id: string): Promise<PosterRow | null> {
  const movie = await movieRepository.byId(id)

  if (movie) {
    return {
      poster: movie.poster,
      posterSource: movie.posterSource,
      private: movie.private,
      createdBy: movie.createdBy,
    }
  }

  const series = await seriesRepository.byId(id)

  if (series) {
    return {
      poster: series.poster,
      posterSource: series.posterSource,
      private: series.private,
      createdBy: series.createdBy,
    }
  }

  // A game has no `private` column because every game is private: only its creator may drop the
  // file, while the image route keeps serving it unauthenticated like any other poster.
  const game = await gameRepository.byId(id)

  return game
    ? {
        poster: game.poster,
        posterSource: game.posterSource,
        private: true,
        createdBy: game.createdBy,
      }
    : null
}
