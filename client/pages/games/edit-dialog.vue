<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { GameEdit } from '@/entities/game'
import { Dialog } from '@/shared/ui'

const { id } = useRoute().params as { id: string }
const router = useRouter()

const goToDetails = () => {
  router.replace(`/games/details/${id}`)
}
const goToGames = () => {
  router.replace('/games')
}
</script>

<template>
  <Dialog id="game-edit" class-name="px-6 py-4 sm:p-8" :parent="`/games/details/${id}`">
    <GameEdit :id="id" @submitted="goToDetails" @deleted="goToGames" />
  </Dialog>
</template>
