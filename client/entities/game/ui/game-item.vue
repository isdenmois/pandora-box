<script setup lang="ts">
import { computed } from 'vue'
import type { Game } from '@/shared/api'
import { ItemAdaptive } from '@/shared/ui'

interface Props {
  game: Game
}

const props = defineProps<Props>()

const description = computed(() => [props.game.year, props.game.genres?.[0]].filter(Boolean).join(' ⸱ '))
const rating = computed(() => props.game.playedRating ?? props.game.rating)
</script>

<template>
  <ItemAdaptive
    :title="game.title"
    :img-url="game.poster"
    :description="description"
    :rating="rating"
    :test-id="`game-${game.id}`"
  />
</template>
