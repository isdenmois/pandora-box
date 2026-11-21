<script lang="ts">
import * as v from 'valibot'
import { computed, reactive } from 'vue'
import { flatten, useForm } from 'vue-standard-schema'
import { dateToString } from '@/shared/lib'
import { RatingInput, useConfirm } from '@/shared/ui'
import { useGames } from '../model'

interface Props {
  id: string
}

export interface ReplayData {
  date: string
  rating: number
  comment: string
}
</script>

<script setup lang="ts">
const { id } = defineProps<Props>()
const emit = defineEmits(['submitted'])

const games = useGames()
const confirm = useConfirm()
const data = await games.byId(id)

const plays = computed(() => data.plays ?? [])
const fields = reactive<ReplayData>({
  date: plays.value.at(-1)?.date ?? dateToString(new Date()),
  rating: plays.value.at(-1)?.rating ?? 0,
  comment: '',
})

const { form, submit, submitting, errors } = useForm({
  input: fields,
  schema: v.object({
    date: v.pipe(v.string(), v.trim(), v.minLength(5, 'Date is required')),
    rating: v.pipe(v.number('Fill please')),
    comment: v.pipe(v.string(), v.trim()),
  }),
  formatErrors: flatten,
  async submit({ date, rating, comment }) {
    await games.markPlayed(id, { date, rating, comment })
    emit('submitted')
  },
})

const clear = async () => {
  const confirmed = await confirm({
    title: 'Clear plays',
    message: 'Remove every playthrough from this game?',
    danger: true,
  })

  if (confirmed) {
    await games.clearPlays(id)
    emit('submitted')
  }
}
</script>

<template>
  <form ref="form" @submit.prevent="submit">
    <h3 class="text-l">{{ data.title }}</h3>

    <div v-if="plays.length" class="mt-2 text-s color-secondary">
      Last play: {{ plays.at(-1)?.date }}: {{ plays.at(-1)?.rating }}/10
    </div>

    <div class="flex mt-2 gap-4">
      <div class="flex flex-col mt-2 gap-4">
        <label class="field">
          <div class="label">Play rating {{ fields.rating }}/10</div>

          <RatingInput v-model="fields.rating" />
          <div v-for="error in errors?.nested?.rating" :key="error">{{ error }}</div>
        </label>

        <label class="field">
          <div class="label">Date</div>
          <input type="date" name="date" v-model="fields.date" :disabled="submitting">
        </label>
        <div v-for="error in errors?.nested?.date" :key="error">{{ error }}</div>

        <div class="field">
          <label>Comment</label>
          <input type="text" name="comment" placeholder="Comment" v-model="fields.comment" :disabled="submitting">
        </div>
      </div>
    </div>

    <button type="submit" class="primary w-full mt-4" :disabled="submitting">
      {{ plays.length ? 'Played again' : 'Played' }}
    </button>

    <button v-if="plays.length" type="button" class="flat danger w-full mt-2" :disabled="submitting" @click="clear">
      Clear plays
    </button>
  </form>
</template>
