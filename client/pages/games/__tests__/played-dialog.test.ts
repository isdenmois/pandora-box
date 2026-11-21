import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useGames } from '@/entities/game'
import { api } from '@/shared/api'
import PlayedDialog from '../played-dialog.vue'
import { makeGame } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }))
const route = vi.hoisted(() => ({ params: {} as Record<string, string> }))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
}))

const user = userEvent.setup()

describe('game played dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    route.params = {}
  })

  it('appends a replay and returns to the details page', async () => {
    // arrange
    const first = { date: '2020-01-01', rating: 7, comment: 'First run' }
    useGames().all = [makeGame({ id: 'g1', plays: [first], played: first.date, playedRating: first.rating })]
    const appendPlay = vi
      .spyOn(api.games, 'appendPlay')
      .mockResolvedValue(makeGame({ id: 'g1', plays: [first, { date: first.date, rating: 9, comment: 'nice' }] }))
    route.params = { id: 'g1' }
    render(PlayedDialog)
    await flushPromises()

    // assert
    expect(screen.getByRole('button', { name: 'Played again' })).toBeInTheDocument()

    // act
    await user.click(screen.getByTestId('star-9'))
    await user.type(screen.getByPlaceholderText('Comment'), 'nice')
    fireEvent.submit(document.body.querySelector('form')!)
    await flushPromises()

    // assert
    expect(appendPlay).toHaveBeenCalledExactlyOnceWith('g1', { date: '2020-01-01', rating: 9, comment: 'nice' })
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/games/details/g1')
  })

  it('clears the plays after confirmation', async () => {
    // arrange
    const first = { date: '2020-01-01', rating: 7, comment: 'First run' }
    useGames().all = [makeGame({ id: 'g1', plays: [first] })]
    const clearPlays = vi.spyOn(api.games, 'clearPlays').mockResolvedValue(makeGame({ id: 'g1', plays: [] }))
    route.params = { id: 'g1' }
    render(PlayedDialog)
    await flushPromises()

    // act
    await user.click(screen.getByRole('button', { name: 'Clear plays' }))
    const { confrimData } = await import('@/shared/ui/confirm/use-confirm')
    confrimData.value?.resolve(true)
    await flushPromises()

    // assert
    expect(clearPlays).toHaveBeenCalledExactlyOnceWith('g1')
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/games/details/g1')
  })
})
