import { defineStore } from 'pinia'
import { readonly, ref, shallowRef } from 'vue'
import { api, type Game, type GameCreate, type GameUpdate, type Play } from '@/shared/api'

export const useGames = defineStore('games', () => {
  const all = ref<Game[]>([])
  const isLoading = shallowRef(false)

  /** The server owns `plays` and the denormalized columns, so its answer replaces the row. */
  const replace = (saved: Game) => {
    const index = all.value.findIndex((item) => item.id === saved.id)

    if (index === -1) {
      all.value = [...all.value, saved]
    } else {
      all.value[index] = saved
    }
  }

  return {
    all,
    isLoading: readonly(isLoading),
    async refresh() {
      isLoading.value = true

      try {
        all.value = await api.games.getAll()
      } finally {
        isLoading.value = false
      }
    },
    async create(data: GameCreate) {
      const created = await api.games.create(data)

      all.value = [...all.value, created]

      return created
    },

    async byId(id: string) {
      const existed = all.value.find((item) => item.id === id)

      if (existed) {
        return existed
      }

      const item = await api.games.byId(id)

      all.value.push(item)

      return item
    },

    async delete(id: string) {
      all.value = all.value.filter((item) => item.id !== id)

      await api.games.delete(id)
    },

    async update(id: string, data: Partial<GameUpdate>, file?: File | null) {
      const saved = file ? await api.games.savePoster(id, data, file) : await api.games.patch(id, data)

      replace(saved)
    },

    /** Drops the stored file; the next render downloads it again. */
    async redownloadPoster(id: string) {
      const { poster, posterSource } = await api.poster.redownload(id)
      const existed = all.value.find((item) => item.id === id)

      if (existed) {
        Object.assign(existed, { poster, posterSource })
      }
    },

    async markPlayed(id: string, play: Play) {
      replace(await api.games.appendPlay(id, play))
    },

    async clearPlays(id: string) {
      replace(await api.games.clearPlays(id))
    },
  }
})
