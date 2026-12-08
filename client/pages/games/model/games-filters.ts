import { defineStore } from 'pinia'
import { computed, readonly, ref } from 'vue'
import { useGames } from '@/entities/game'
import type { Game } from '@/shared/api'
import { compare } from '@/shared/lib'

const rating = (game: Game) => -(game.playedRating ?? game.rating ?? 0)
const year = (game: Game) => -(game.year || 0)

const byRating = compare<Game>(rating, year, (game) => game.title)
const byYear = compare<Game>(year, rating, (game) => game.title)
const byTitle = compare<Game>((game) => game.title)
const byAdded = compare<Game>(
  (game) => (game.createdAt ? -Date.parse(game.createdAt) : Number.POSITIVE_INFINITY),
  (game) => game.title,
)

const sorts = {
  rating: byRating,
  year: byYear,
  title: byTitle,
  added: byAdded,
}

type Sort = keyof typeof sorts

const sortOrder: Sort[] = ['rating', 'year', 'title', 'added']
const sortLabels: Record<Sort, string> = { rating: 'rating', year: 'year', title: 'title', added: 'add date' }

const today = () => new Date().toISOString().slice(0, 10)

export const useGamesFilters = defineStore('games-filters', () => {
  const games = useGames()

  const search = ref('')
  const genre = ref<string | null>(null)
  const year = ref<number | null>(null)
  const played = ref(false)
  const upcoming = ref(false)
  const sort = ref<Sort>('rating')

  const searchValue = computed(() => search.value.trim().toLowerCase())

  const matches = (game: Game) => {
    if (searchValue.value && !game.title.toLowerCase().includes(searchValue.value)) {
      return false
    }

    if (genre.value && !game.genres?.includes(genre.value)) {
      return false
    }

    if (year.value !== null && game.year !== year.value) {
      return false
    }

    if (played.value !== (game.plays?.length ?? 0) > 0) {
      return false
    }

    // Upcoming is derived, never stored: a day later than today, never a missing date.
    return !upcoming.value || (game.released !== null && game.released > today())
  }

  return {
    search,
    genre: readonly(genre),
    year: readonly(year),
    played: readonly(played),
    upcoming: readonly(upcoming),
    sort: readonly(sort),
    sortLabel: computed(() => sortLabels[sort.value]),
    genres: computed(() =>
      [...new Set(games.all.flatMap((game) => game.genres ?? []))].sort((a, b) => a.localeCompare(b)),
    ),
    years: computed(() =>
      [...new Set(games.all.flatMap((game) => (game.year === null ? [] : [game.year])))].sort((a, b) => b - a),
    ),
    games: computed(() => games.all.filter(matches).sort(sorts[sort.value])),
    toggleSort() {
      sort.value = sortOrder[(sortOrder.indexOf(sort.value) + 1) % sortOrder.length]
    },
    toggleGenre(value: string) {
      genre.value = genre.value === value ? null : value
    },
    toggleYear(value: number) {
      year.value = year.value === value ? null : value
    },
    togglePlayed() {
      played.value = !played.value
    },
    toggleUpcoming() {
      upcoming.value = !upcoming.value
    },
  }
})
