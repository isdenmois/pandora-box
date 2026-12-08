<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDate, getExternalUrl, isMobile, isOmdb, isOmdbString, searchLink, useAuth, useUsers } from '@/shared/lib'
import type { Movie, Series } from '../api'
import Icon from './icon.vue'
import { icons } from './icons'
import ImageWithFallback from './image-with-fallback.vue'
import SeasonToggler from './season-toggler.vue'
import Spinner from './spinner.vue'

interface Props {
  data: Movie | Series
  refreshing?: boolean
}

const { data } = defineProps<Props>()

const emit = defineEmits(['updateSeason', 'removeView', 'seen', 'edit', 'refresh', 'togglePrivate'])

const searchUrl = computed(() =>
  searchLink('season' in data && data.season ? `${data.title} ${data.season}` : data.title),
)

const { user } = useAuth()
const users = useUsers()
const creatorName = computed(() => users.nameFor(data.createdBy) ?? 'Unknown')
const recommenderName = computed(() => (data.recommendedBy === user?.id ? 'Me' : users.nameFor(data.recommendedBy)))
const totalSeasons = computed(() => (isOmdb(data) && data.extra.totalSeasons ? +data.extra.totalSeasons : null))
const season = ref('season' in data ? data.season || 1 : 1)
const externalUrl = computed(() =>
  data.provider && data.extId ? getExternalUrl(data.provider, data.extId, 'season' in data ? data.season : null) : null,
)
const iconSize = computed(() => (isMobile.value ? 24 : 32))
const canRefresh = computed(() => data.provider === 'omdb')
</script>

<template>
  <div class="home-details px-6 py-4 sm:p-8">
    <div v-if="data.poster" class="poster relative">
      <ImageWithFallback class="object-cover h-44 w-30 sm:h-60 sm:w-40 rounded-lg" :src="data.poster" />

      <div v-if="data.rating" class="rating absolute top-0 left-0 p-1">{{ data.rating }}</div>
    </div>

    <div class="title flex gap-2">
      <div class="flex-1">
        <h1>
          <a class="not-link" :href="searchUrl" target="_blank">{{ data.title }}</a>
        </h1>

        <div v-if="data.genre" class="color-secondary text-s hidden sm:block">{{ data.genre }}</div>
      </div>

      <div v-if="canRefresh" class="sm:mt-[-1rem]">
        <Spinner v-if="refreshing" :size="iconSize" />

        <button v-else type="button" aria-label="Refresh details" class="cursor-pointer" @click="emit('refresh')">
          <Icon :size="iconSize" :icon="icons.rotate" />
        </button>
      </div>

      <a
        v-if="externalUrl"
        aria-label="Open on IMDB"
        class="mr-[-0.5rem] sm:mt-[-1rem] sm:mr-[-1rem]"
        target="_blank"
        :href="externalUrl"
      >
        <Icon :size="iconSize" :icon="icons.globe" />
      </a>
    </div>

    <label v-if="'season' in data" class="season field">
      <div class="label">Season</div>
      <SeasonToggler v-model="season" :total="totalSeasons" @update:model-value="$emit('updateSeason', season)" />
    </label>

    <div v-if="data.seen" class="field" @click="emit('seen')">
      <label>Seen</label>

      <div>
        <div>{{ formatDate(data.seen) }}: {{ data.seenRating }}/10</div>
        <div v-if="data.seenComment">{{ data.seenComment }}</div>
      </div>
    </div>

    <div class="field list">
      <div class="label">List</div>

      <button type="button" class="group primary mt-1 gap-3">
        <span :class="{ active: !data.private }" @click="$emit('togglePrivate', false)">Global</span>
        <span :class="{ active: data.private }" @click="$emit('togglePrivate', true)">For Me</span>
      </button>

      <div v-if="data.createdBy !== user?.id && !data.private" class="color-secondary text-s">
        Making this For Me makes you the creator.
      </div>
    </div>

    <label v-if="data.reason" class="field">
      <div class="label">Reason</div>
      {{ data.reason }}
    </label>

    <label v-if="data.scheduled" class="field">
      <div class="label">Scheduled</div>
      <span v-if="data.scheduled === -1">Yes</span>
      <span v-if="data.scheduled > 0">{{ formatDate(data.scheduled) }}</span>
    </label>

    <label class="field">
      <div class="label">Added by</div>

      {{ creatorName }}
    </label>

    <label v-if="data.recommendedBy" class="field">
      <div class="label">Recommended by</div>

      {{ recommenderName }}
    </label>

    <label v-if="data.year" class="field">
      <div class="label">Year</div>

      {{ data.year }}
    </label>

    <label v-if="'seasonHistory' in data && data.seasonHistory" class="field">
      <label>Season History</label>

      <div v-for="[ season, date ] of Object.entries(data.seasonHistory)" :key="season">
        Season {{ season }}: {{ formatDate(date) }}
      </div>
    </label>

    <template v-if="isOmdb(data)">
      <label v-if="isOmdbString(data.extra.Runtime)" class="field col-span-2">
        <div class="label">Runtime</div>

        {{ data.extra.Runtime }}
      </label>

      <label v-if="isOmdbString(data.extra.Actors)" class="field col-span-2">
        <div class="label">Actors</div>

        {{ data.extra.Actors }}
      </label>

      <label v-if="isOmdbString(data.extra.Director)" class="field col-span-2">
        <div class="label">Director</div>

        {{ data.extra.Director }}
      </label>
    </template>

    <div class="flex gap-4 col-span-2 sticky bottom-4">
      <button class="primary flex-1" @click="$emit('edit')">Edit</button>
      <button v-if="!data.seen" class="primary flex-1" @click="$emit('seen')">Finished</button>
      <button v-else class="primary flex-1" @click="$emit('removeView')">Not Seen</button>
    </div>
  </div>
</template>
<style scoped>
.home-details {
  display: grid;
  row-gap: 12px;
  column-gap: 20px;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto;
  grid-auto-flow: row dense;
  grid-template-areas:
    'poster title'
    'poster .'
    'poster .'
    'poster .'
    'poster .';
}

:global(#mobile .home-details) {
  grid-template-areas:
    'title title'
    'poster .'
    'poster .'
    'poster .';
}

.poster {
  grid-area: poster;
}

.title {
  grid-area: title;
}

.field {
  grid-column: span 2;
}

.field:nth-child(3),
.field:nth-child(4),
.field:nth-child(5) {
  grid-column: span 1;
}

.rating {
  background-color: var(--warning2);
  color: var(--warning);
  min-width: 32px;
  text-align: center;
  border-top-left-radius: 8px;
  border-top-right-radius: 2px;
  border-bottom-left-radius: 2px;
  border-bottom-right-radius: 4px;
  font-weight: bold;
}
</style>
