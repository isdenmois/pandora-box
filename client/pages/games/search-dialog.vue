<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useGames } from '@/entities/game'
import { api, type GameCreate, type GameSearchItem } from '@/shared/api'
import { ApiError } from '@/shared/api/error'
import { getMessage, vFocusOnMount } from '@/shared/lib'
import { Dialog, Icon, Item, icons, Spinner } from '@/shared/ui'
import { ratingFromRawg } from './model'

const router = useRouter()
const games = useGames()

const query = ref('')
const isSearching = ref(false)
const result = ref<GameSearchItem[] | null>(null)
const adding = ref<string | null>(null)
const errorMessage = ref<string | null>(null)

const search = async () => {
  query.value = query.value.trim()
  errorMessage.value = null

  if (query.value.length < 3) {
    result.value = []

    return
  }

  isSearching.value = true
  result.value = null

  try {
    result.value = await api.games.search(query.value)
  } catch (error) {
    result.value = []
    errorMessage.value = getMessage(error)
  } finally {
    isSearching.value = false
  }
}

/** A RAWG result already carries every field, so selecting one posts it directly. */
const toCreate = (item: GameSearchItem): GameCreate => ({
  extId: item.rawgId,
  provider: 'rawg',
  title: item.title,
  poster: item.poster,
  year: item.released ? Number(item.released.slice(0, 4)) : null,
  released: item.released,
  genres: item.genres,
  platforms: item.platforms,
  rating: ratingFromRawg(item),
  reason: null,
  tags: null,
  extra: { rawgRating: item.rating, metacritic: item.metacritic, slug: item.slug },
})

const add = async (item: GameSearchItem) => {
  adding.value = item.rawgId
  errorMessage.value = null

  try {
    await games.create(toCreate(item))
    router.replace('/games')
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError && error.code === 'conflict' ? 'Already in your library' : getMessage(error)
  } finally {
    adding.value = null
  }
}
</script>

<template>
  <Dialog id="game-search" parent="/games">
    <form class="sticky z-1 top-0 w-full p-4 flex items-center gap-2" @submit.prevent="search">
      <label class="search flex-1">
        <Icon :size="24" :icon="icons.search" />
        <input
          class="w-full"
          type="text"
          name="q"
          v-model="query"
          placeholder="Search RAWG by title..."
          :disabled="isSearching"
          v-focus-on-mount
        >
      </label>

      <RouterLink to="/games/add/manual" aria-label="Add manually">
        <Icon :size="32" :icon="icons.plusSquared" />
      </RouterLink>
    </form>

    <div v-if="errorMessage" role="alert" class="px-4 pb-2 color-secondary">{{ errorMessage }}</div>

    <div v-if="isSearching" class="mb-4 text-center color-secondary">
      <Spinner :size="24" />
    </div>

    <div v-if="!result?.length && !isSearching" class="h-11 sm:hidden"></div>

    <ul v-if="result?.length" class="flex flex-col gap-4 px-4 pb-4">
      <li v-for="item in result" :key="item.rawgId">
        <button
          type="button"
          class="w-full text-left"
          :data-testid="`game-search-${item.rawgId}`"
          :disabled="adding !== null"
          @click="add(item)"
        >
          <Item
            :title="item.title"
            :description="[item.released?.slice(0, 4), item.genres[0]].filter(Boolean).join(' ⸱ ') || null"
            :img-url="item.poster"
          />
        </button>
      </li>
    </ul>

    <p class="px-4 pb-4 text-s color-secondary">
      <a class="not-link" href="https://rawg.io" target="_blank" rel="noopener">Powered by RAWG</a>
    </p>
  </Dialog>
</template>

<style scoped>
form {
  background-color: var(--surface0);
}
</style>
