import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import type { GameSearchItem } from '@/shared/api'

/**
 * Carries the selected RAWG result from the search dialog to the add dialog. The provider has no
 * by-id lookup, so the item already in hand is the only copy; the store is cleared as soon as the
 * add dialog reads it, and it never survives a reload.
 */
export const useGameDraft = defineStore('game-draft', () => {
  const item = shallowRef<GameSearchItem | null>(null)

  const set = (next: GameSearchItem) => {
    item.value = next
  }
  const clear = () => {
    item.value = null
  }

  return { item, set, clear }
})
