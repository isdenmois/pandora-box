<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { GamePlayed } from '@/entities/game'
import { Dialog } from '@/shared/ui'

const { id } = useRoute().params as { id: string }
const router = useRouter()

const goToDetails = () => {
  router.replace(`/games/details/${id}`)
}
</script>

<template>
  <Dialog id="game-played" class-name="p-4" :parent="`/games/details/${id}`">
    <GamePlayed :id="id" @submitted="goToDetails" />
  </Dialog>
</template>
