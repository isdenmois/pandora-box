<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { GameEdit } from '@/entities/game'
import type { GameCreate, GameSearchItem } from '@/shared/api'
import { Dialog } from '@/shared/ui'
import { ratingFromRawg, useGameDraft } from './model'

const route = useRoute()
const router = useRouter()
const draft = useGameDraft()

// The manual route renders the same form empty. The search route gets its item from the draft;
// it is read once and cleared, so a reload with no draft falls back to the search dialog.
const isManual = route.path.endsWith('/manual')
const item = isManual ? null : draft.item
draft.clear()

const fromSearch = (search: GameSearchItem): GameCreate => ({
  extId: search.rawgId,
  provider: 'rawg',
  title: search.title,
  poster: search.poster,
  year: search.released ? Number(search.released.slice(0, 4)) : null,
  released: search.released,
  genres: search.genres,
  platforms: search.platforms,
  rating: ratingFromRawg(search),
  reason: null,
  tags: null,
  extra: { rawgRating: search.rating, metacritic: search.metacritic, slug: search.slug },
})

const empty: GameCreate = {
  extId: null,
  provider: 'manual',
  title: '',
  poster: null,
  year: null,
  released: null,
  genres: [],
  platforms: [],
  rating: null,
  reason: null,
  tags: null,
  extra: {},
}

const initial = item ? fromSearch(item) : isManual ? empty : null

if (!initial) {
  router.replace('/games/search')
}

const goToGames = () => {
  router.replace('/games')
}
</script>

<template>
  <Dialog v-if="initial" id="game-add" class-name="px-6 py-4 sm:p-8" parent="/games">
    <h2 class="mb-2">Add game</h2>

    <GameEdit :initial="initial ?? undefined" @submitted="goToGames" @close="goToGames" />
  </Dialog>
</template>
