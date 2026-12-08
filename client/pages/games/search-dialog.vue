<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, type GameSearchItem } from '@/shared/api'
import { getMessage, vFocusOnMount } from '@/shared/lib'
import { Dialog, Icon, Item, icons, Spinner } from '@/shared/ui'
import { useGameDraft } from './model'

const router = useRouter()
const draft = useGameDraft()

const query = ref('')
const isSearching = ref(false)
const result = ref<GameSearchItem[] | null>(null)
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

/** The add dialog needs the whole result; the provider has no by-id lookup to fetch it again. */
const add = (item: GameSearchItem) => {
  draft.set(item)
  router.push('/games/add')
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
        <button type="button" class="w-full text-left" :data-testid="`game-search-${item.rawgId}`" @click="add(item)">
          <Item
            :title="item.title"
            :description="[item.released?.slice(0, 4), item.genres[0]].filter(Boolean).join(' ⸱ ') || null"
            :img-url="item.poster"
          />
        </button>
      </li>
    </ul>
  </Dialog>
</template>

<style scoped>
form {
  background-color: var(--surface0);
}
</style>
