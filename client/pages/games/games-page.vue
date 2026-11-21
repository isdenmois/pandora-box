<script setup lang="ts">
import { onBeforeMount } from 'vue'
import { GameItem, useGames } from '@/entities/game'
import { Icon, icons, Spinner } from '@/shared/ui'
import { useGamesFilters } from './model'

const games = useGames()
const filters = useGamesFilters()

onBeforeMount(() => {
  games.refresh()
})
</script>

<template>
  <div class="surface p-3 sm:pl-10 sm:pt-6 sticky top-0 z-1 flex flex-wrap items-center gap-3">
    <button class="color-secondary gap-2" @click="filters.toggleSort">
      <Icon :size="24" :icon="filters.sort === 'title' ? icons.sortAsc : icons.sortDesc" />
      by {{ filters.sort }}
    </button>

    <label class="search flex-1">
      <Icon :size="24" :icon="icons.search" />
      <input
        class="w-full"
        type="search"
        name="game-search"
        aria-label="Search games"
        placeholder="Search games"
        v-model="filters.search"
      >
    </label>

    <button
      :aria-pressed="filters.played"
      :class="filters.played ? 'primary' : 'secondary'"
      :title="filters.played ? 'Played' : 'New'"
      @click="filters.togglePlayed"
    >
      {{ filters.played ? 'Played' : 'New' }}
    </button>

    <button
      :aria-pressed="filters.upcoming"
      :class="filters.upcoming ? 'primary' : 'secondary'"
      @click="filters.toggleUpcoming"
    >
      Upcoming
    </button>

    <RouterLink class="not-link" to="/games/search" aria-label="Add game" data-testid="add-game">
      <Icon :size="32" :icon="icons.plusSquared" />
    </RouterLink>
  </div>

  <div v-if="filters.genres.length" class="flex flex-wrap items-center gap-4 px-2 sm:pl-8 mt-2">
    <span class="color-secondary text-s">Genre</span>

    <button
      v-for="item of filters.genres"
      :key="item"
      :aria-pressed="item === filters.genre"
      :class="item === filters.genre ? 'primary' : 'secondary'"
      @click="filters.toggleGenre(item)"
    >
      {{ item }}
    </button>
  </div>

  <div v-if="filters.years.length" class="flex flex-wrap items-center gap-4 px-2 sm:pl-8 mt-2">
    <span class="color-secondary text-s">Year</span>

    <button
      v-for="item of filters.years"
      :key="item"
      :aria-pressed="item === filters.year"
      :class="item === filters.year ? 'primary' : 'secondary'"
      @click="filters.toggleYear(item)"
    >
      {{ item }}
    </button>
  </div>

  <Spinner v-if="games.isLoading && !filters.games.length" :size="24" />

  <ul v-else class="px-4 sm:pl-10 sm:flex gap-6 flex-wrap">
    <li v-for="item in filters.games" :key="item.id" class="mt-4">
      <RouterLink class="not-link" :to="`/games/details/${item.id}`">
        <GameItem :game="item" />
      </RouterLink>
    </li>
  </ul>

  <p class="mt-8 px-4 pb-4 sm:pl-10 text-s color-secondary">
    <a class="not-link" href="https://rawg.io" target="_blank" rel="noopener">Powered by RAWG</a>
  </p>

  <router-view />
</template>
