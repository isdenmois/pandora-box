<script setup lang="ts">
import { computed } from 'vue'
import { formatDate } from '@/shared/lib'
import { Icon, ImageWithFallback, icons } from '@/shared/ui'
import { useGames } from '../model'

interface Props {
  id: string
}

const { id } = defineProps<Props>()
defineEmits(['edit', 'played'])

const games = useGames()
const data = await games.byId(id)

const plays = computed(() => data.plays ?? [])
const tags = computed(() => data.tags ?? [])
const slug = computed(() => {
  const extra = data.extra

  return extra && typeof extra === 'object' && 'slug' in extra && typeof extra.slug === 'string' ? extra.slug : null
})
const rawgUrl = computed(() => (slug.value ? `https://rawg.io/games/${slug.value}` : null))
</script>

<template>
  <div class="game-details px-6 py-4 sm:p-8">
    <div class="flex gap-4">
      <ImageWithFallback
        v-if="data.poster"
        class="object-cover h-44 w-30 sm:h-60 sm:w-40 rounded-lg"
        :src="data.poster"
        :alt="data.title"
      />

      <div class="flex-1">
        <div class="flex gap-2">
          <h1 class="flex-1">{{ data.title }}</h1>

          <a
            v-if="rawgUrl"
            aria-label="View on RAWG"
            class="mr-[-0.5rem] sm:mt-[-1rem] sm:mr-[-1rem]"
            target="_blank"
            rel="noopener"
            :href="rawgUrl"
          >
            <Icon :size="32" :icon="icons.globe" />
          </a>
        </div>

        <div v-if="data.year || data.released" class="color-secondary text-s">
          {{ data.year }}
          <span v-if="data.released">⸱ {{ formatDate(data.released) }}</span>
        </div>

        <div v-if="data.genres?.length" class="mt-3 flex flex-wrap gap-2">
          <span v-for="genre of data.genres" :key="genre" class="chip">{{ genre }}</span>
        </div>

        <div v-if="data.platforms?.length" class="mt-2 color-secondary text-s">
          {{ data.platforms.join(', ') }}
        </div>
      </div>
    </div>

    <div class="mt-4 grid grid-cols-2 gap-3">
      <label v-if="data.rating" class="field">
        <div class="label">Rating</div>
        {{ data.rating }}/10
      </label>

      <div class="field" data-testid="game-status">
        <div class="label">Status</div>
        {{ plays.length ? 'Played' : 'Want to play' }}
      </div>

      <label v-if="data.reason" class="field col-span-2">
        <div class="label">Reason</div>
        {{ data.reason }}
      </label>

      <div v-if="tags.length" class="field col-span-2">
        <div class="label">Tags</div>

        <div class="flex flex-wrap gap-2">
          <span v-for="tag of tags" :key="tag" class="chip">{{ tag }}</span>
        </div>
      </div>

      <label class="field">
        <div class="label">Added on</div>
        {{ formatDate(data.createdAt) }}
      </label>
    </div>

    <div v-if="plays.length" class="mt-4">
      <h3>Plays</h3>

      <div v-for="(play, index) of plays" :key="index" class="field mt-2">
        <div>{{ formatDate(play.date) }}: {{ play.rating }}/10</div>
        <div v-if="play.comment" class="color-secondary">{{ play.comment }}</div>
      </div>
    </div>

    <div class="flex gap-4 mt-4 sticky bottom-4">
      <button class="primary flex-1" @click="$emit('edit')">Edit</button>
      <button class="primary flex-1" @click="$emit('played')">
        {{ plays.length ? 'Played again' : 'Played' }}
      </button>
    </div>
  </div>
</template>
