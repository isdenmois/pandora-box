<script setup lang="ts">
import * as v from 'valibot'
import { computed, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import { flatten, useForm } from 'vue-standard-schema'
import type { GameUpdate } from '@/shared/api'
import { POSTER_ACCEPT, posterFileError, toNumber } from '@/shared/lib'
import { ImageWithFallback, TagsInput, useConfirm } from '@/shared/ui'
import { useGames } from '../model'

interface Props {
  id: string
}

const { id } = defineProps<Props>()
const emit = defineEmits(['submitted', 'deleted'])

const games = useGames()
const confirm = useConfirm()
const data = await games.byId(id)

const suggestions = (pick: (game: (typeof games.all)[number]) => string[] | null) =>
  computed(() => [...new Set(games.all.flatMap((game) => pick(game) ?? []))].sort())

const genreSuggestions = suggestions((game) => game.genres)
const platformSuggestions = suggestions((game) => game.platforms)
const tagSuggestions = suggestions((game) => game.tags)

const mode = ref<'url' | 'file'>('url')
const file = shallowRef<File | null>(null)
const fileError = ref<string | null>(null)
const preview = ref<string | null>(data.poster)
const fileInput = ref<HTMLInputElement | null>(null)

// The picked file has no server path yet, so the preview is a blob URL that must be released.
let objectUrl: string | null = null

const releasePreview = () => {
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = null
  }
}

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]

  if (!selected) {
    return
  }

  const error = posterFileError(selected)

  if (error) {
    fileError.value = error
    input.value = ''

    return
  }

  fileError.value = null
  releasePreview()
  objectUrl = URL.createObjectURL(selected)
  file.value = selected
  preview.value = objectUrl
  mode.value = 'file'
}

/** Drops the picked file and goes back to the URL tab; the stored poster is untouched. */
const useUrl = () => {
  releasePreview()
  file.value = null
  fileError.value = null
  preview.value = data.poster
  mode.value = 'url'

  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

onBeforeUnmount(releasePreview)

const fields = reactive({
  title: data.title,
  released: data.released ?? '',
  year: data.year ? String(data.year) : '',
  rating: data.rating ? String(data.rating) : '',
  reason: data.reason ?? '',
  genres: data.genres ?? [],
  platforms: data.platforms ?? [],
  tags: data.tags ?? [],
  poster: data.posterSource ?? '',
})

const isValidPoster = (value: string) => {
  // A picked file wins, so whatever the URL field holds does not matter.
  if (file.value) {
    return true
  }

  // An emptied field cannot clear a poster (replace-only), but it is fine when there is none.
  if (!value) {
    return !data.posterSource
  }

  return /^https?:\/\//i.test(value)
}

const { form, submit, submitting, errors } = useForm({
  input: fields,
  schema: v.object({
    title: v.pipe(v.string(), v.trim(), v.minLength(1, 'Title is required')),
    released: v.pipe(
      v.string(),
      v.trim(),
      v.check((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), 'Use YYYY-MM-DD'),
    ),
    year: v.pipe(v.string(), v.trim(), v.transform(toNumber), v.nullable(v.number('Should be a valid year'))),
    rating: v.pipe(v.string(), v.trim(), v.transform(toNumber), v.nullable(v.number('Should be a valid number'))),
    reason: v.nullable(v.pipe(v.string(), v.trim())),
    genres: v.nullable(v.array(v.string())),
    platforms: v.nullable(v.array(v.string())),
    tags: v.nullable(v.array(v.string())),
    poster: v.pipe(v.string(), v.trim(), v.check(isValidPoster, 'Enter an http(s) URL or pick a file')),
  }),
  formatErrors: flatten,
  async submit(input) {
    const { poster, ...rest } = input
    const body: Partial<GameUpdate> = { ...rest, released: rest.released || null }

    // The server maps `poster` to a source URL; a file is a separate part and must not be mixed in.
    if (!file.value && poster) {
      body.poster = poster
    }

    await games.update(id, body, file.value)
    emit('submitted')
  },
})

const toDelete = async () => {
  const confirmed = await confirm({
    title: 'Delete game',
    message: `Do you want to delete "${data.title}"?`,
    danger: true,
  })

  if (confirmed) {
    await games.delete(id)
    emit('deleted')
  }
}
</script>

<template>
  <form class="edit-game" ref="form">
    <div class="poster">
      <ImageWithFallback
        v-if="preview"
        class="object-cover h-44 w-30 sm:h-60 sm:w-40 rounded-lg"
        :src="preview"
        :alt="data.title"
      />

      <div class="field poster-field">
        <div class="label">Poster</div>

        <div class="tabs">
          <button
            type="button"
            class="flat"
            :class="{ active: mode === 'url' }"
            :disabled="submitting || !!file"
            @click="mode = 'url'"
          >
            URL
          </button>
          <button
            type="button"
            class="flat"
            :class="{ active: mode === 'file' }"
            :disabled="submitting"
            @click="mode = 'file'"
          >
            Upload
          </button>
        </div>

        <input
          v-if="mode === 'url'"
          type="text"
          name="poster"
          placeholder="Poster URL"
          v-model="fields.poster"
          :disabled="submitting"
        >

        <template v-else>
          <input
            ref="fileInput"
            type="file"
            name="posterFile"
            aria-label="Poster file"
            :accept="POSTER_ACCEPT"
            :disabled="submitting"
            @change="onFileChange"
          >

          <button v-if="file" type="button" class="flat" :disabled="submitting" @click="useUrl">Use URL instead</button>
        </template>

        <div v-for="error in errors?.nested?.poster" :key="error">{{ error }}</div>
        <div v-if="fileError">{{ fileError }}</div>
      </div>
    </div>

    <label class="field title">
      <div class="label">Title</div>
      <input type="text" name="title" placeholder="Title" v-model="fields.title" :disabled="submitting">

      <div v-for="error in errors?.nested?.title" :key="error">{{ error }}</div>
    </label>

    <label class="field">
      <div class="label">Released</div>
      <input type="date" name="released" v-model="fields.released" :disabled="submitting">

      <div v-for="error in errors?.nested?.released" :key="error">{{ error }}</div>
    </label>

    <label class="field">
      <div class="label">Year</div>
      <input
        type="text"
        inputmode="numeric"
        name="year"
        placeholder="Year"
        v-model="fields.year"
        :disabled="submitting"
      >

      <div v-for="error in errors?.nested?.year" :key="error">{{ error }}</div>
    </label>

    <label class="field">
      <div class="label">Your rating</div>
      <input
        type="text"
        inputmode="decimal"
        name="rating"
        placeholder="Rating"
        v-model="fields.rating"
        :disabled="submitting"
      >

      <div v-for="error in errors?.nested?.rating" :key="error">{{ error }}</div>
    </label>

    <div class="field" data-testid="game-genres">
      <div class="label">Genres</div>
      <TagsInput :tags="genreSuggestions" v-model="fields.genres" />
    </div>

    <div class="field" data-testid="game-platforms">
      <div class="label">Platforms</div>
      <TagsInput :tags="platformSuggestions" v-model="fields.platforms" />
    </div>

    <label class="field">
      <div class="label">Reason</div>
      <input type="text" name="reason" placeholder="Reason" v-model="fields.reason" :disabled="submitting">

      <div v-for="error in errors?.nested?.reason" :key="error">{{ error }}</div>
    </label>

    <div class="field" data-testid="game-tags">
      <div class="label">Tags</div>
      <TagsInput :tags="tagSuggestions" v-model="fields.tags" />
    </div>

    <button type="button" class="flat danger" :disabled="submitting" @click="toDelete">Remove</button>

    <button type="button" class="primary" :disabled="submitting" @click="submit">Save</button>
  </form>
</template>

<style scoped>
.edit-game {
  display: grid;
  row-gap: 12px;
  column-gap: 20px;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto;
  grid-auto-flow: row dense;
  grid-template-areas:
    'poster .'
    'poster .'
    'poster .'
    'poster .';
}

.poster {
  grid-area: poster;
}

.poster-field {
  margin-top: 8px;
}

.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 4px;
}

.tabs .active {
  background-color: var(--surface2);
  border-radius: 8px;
}

button,
.field {
  grid-column: span 2;
}

.title {
  grid-column: span 2;
}
</style>
