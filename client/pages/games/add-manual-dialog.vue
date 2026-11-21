<script setup lang="ts">
import * as v from 'valibot'
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { flatten, useForm } from 'vue-standard-schema'
import { useGames } from '@/entities/game'
import { toNullable, toNumber } from '@/shared/lib'
import { Dialog, TagsInput } from '@/shared/ui'

const router = useRouter()
const games = useGames()

const suffix = (pick: (game: (typeof games.all)[number]) => string[] | null) =>
  [...new Set(games.all.flatMap((game) => pick(game) ?? []))].sort()

const genreSuggestions = computed(() => suffix((game) => game.genres))
const platformSuggestions = computed(() => suffix((game) => game.platforms))
const tagSuggestions = computed(() => suffix((game) => game.tags))

const fields = reactive({
  title: '',
  released: '',
  year: '',
  rating: '',
  reason: '',
  genres: [] as string[],
  platforms: [] as string[],
  tags: [] as string[],
  poster: '',
})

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
    reason: v.pipe(v.string(), v.trim()),
    genres: v.nullable(v.array(v.string())),
    platforms: v.nullable(v.array(v.string())),
    tags: v.nullable(v.array(v.string())),
    poster: v.pipe(
      v.string(),
      v.trim(),
      v.check((value) => !value || /^https?:\/\//i.test(value), 'Enter an http(s) URL'),
      v.transform(toNullable),
    ),
  }),
  formatErrors: flatten,
  async submit({ released, genres, platforms, tags, ...rest }) {
    await games.create({
      ...rest,
      extId: null,
      provider: 'manual',
      released: released || null,
      genres: genres ?? [],
      platforms: platforms ?? [],
      tags,
      extra: {},
    })

    router.replace('/games')
  },
})
</script>

<template>
  <Dialog id="game-add-manual" parent="/games">
    <div class="p-4">
      <h2>Manual add</h2>

      <form class="mt-2" ref="form">
        <label class="field">
          <div class="label">Title</div>
          <input type="text" name="title" placeholder="Title" v-model="fields.title" :disabled="submitting">
          <div v-for="error in errors?.nested?.title" :key="error">{{ error }}</div>
        </label>

        <label class="field mt-4">
          <div class="label">Released</div>
          <input type="date" name="released" v-model="fields.released" :disabled="submitting">
          <div v-for="error in errors?.nested?.released" :key="error">{{ error }}</div>
        </label>

        <label class="field mt-4">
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

        <label class="field mt-4">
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

        <div class="field mt-4">
          <div class="label">Genres</div>
          <TagsInput :tags="genreSuggestions" v-model="fields.genres" />
        </div>

        <div class="field mt-4">
          <div class="label">Platforms</div>
          <TagsInput :tags="platformSuggestions" v-model="fields.platforms" />
        </div>

        <label class="field mt-4">
          <div class="label">Reason</div>
          <input type="text" name="reason" placeholder="Reason" v-model="fields.reason" :disabled="submitting">
          <div v-for="error in errors?.nested?.reason" :key="error">{{ error }}</div>
        </label>

        <div class="field mt-4">
          <div class="label">Tags</div>
          <TagsInput :tags="tagSuggestions" v-model="fields.tags" />
        </div>

        <label class="field mt-4">
          <div class="label">Poster</div>
          <input type="text" name="poster" placeholder="Poster URL" v-model="fields.poster" :disabled="submitting">
          <div v-for="error in errors?.nested?.poster" :key="error">{{ error }}</div>
        </label>

        <button type="button" class="primary w-full mt-4 justify-center" :disabled="submitting" @click="submit">
          Add
        </button>
      </form>
    </div>
  </Dialog>
</template>
