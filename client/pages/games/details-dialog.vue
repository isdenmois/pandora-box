<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { GameDetails } from '@/entities/game'
import { Dialog } from '@/shared/ui'

const { id } = useRoute().params as { id: string }
const router = useRouter()
</script>

<template>
  <Dialog id="game-details" parent="/games">
    <GameDetails :id="id" @edit="router.push(`/games/edit/${id}`)" @played="router.push(`/games/played/${id}`)" />
  </Dialog>
</template>
