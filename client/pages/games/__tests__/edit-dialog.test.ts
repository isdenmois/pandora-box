import userEvent from '@testing-library/user-event'
import { render, screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useGames } from '@/entities/game'
import { api } from '@/shared/api'
import EditDialog from '../edit-dialog.vue'
import { makeGame } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }))
const route = vi.hoisted(() => ({ params: {} as Record<string, string> }))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
}))

const user = userEvent.setup()

describe('game edit dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    route.params = {}
  })

  it('saves the edited genres and returns to the details page', async () => {
    // arrange
    useGames().all = [makeGame({ id: 'g1', genres: ['Action', 'RPG'] })]
    const patch = vi.spyOn(api.games, 'patch').mockResolvedValue(makeGame({ id: 'g1', genres: ['RPG'] }))
    route.params = { id: 'g1' }
    render(EditDialog)
    await flushPromises()

    // act
    await user.click(within(screen.getByTestId('game-genres')).getByRole('button', { name: 'Action' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await flushPromises()

    // assert
    expect(patch).toHaveBeenCalledOnce()
    expect(patch).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ title: 'The Witcher 3', genres: ['RPG'], platforms: ['PC'] }),
    )
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/games/details/g1')
  })

  it('saves your rating', async () => {
    // arrange
    useGames().all = [makeGame({ id: 'g1', rating: null })]
    const patch = vi.spyOn(api.games, 'patch').mockResolvedValue(makeGame({ id: 'g1', rating: 8 }))
    route.params = { id: 'g1' }
    render(EditDialog)
    await flushPromises()

    // act
    await user.type(screen.getByPlaceholderText('Rating'), '8')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await flushPromises()

    // assert
    expect(patch).toHaveBeenCalledWith('g1', expect.objectContaining({ rating: 8 }))
  })

  it('renders the current values', async () => {
    // arrange
    useGames().all = [makeGame({ id: 'g1' })]
    route.params = { id: 'g1' }

    // act
    render(EditDialog)
    await flushPromises()

    // assert
    expect(screen.getByTestId('dialog-game-edit')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Title')).toHaveValue('The Witcher 3')
    expect(screen.getByPlaceholderText('Year')).toHaveValue('2015')
  })
})
