import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useGames } from '@/entities/game'
import { formatDate } from '@/shared/lib'
import DetailsDialog from '../details-dialog.vue'
import { makeGame } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }))
const route = vi.hoisted(() => ({ params: {} as Record<string, string> }))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
}))

const user = userEvent.setup()

describe('game details dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    route.params = {}
  })

  it('renders the game and links to RAWG', async () => {
    // arrange
    useGames().all = [makeGame({ id: 'g1' })]
    route.params = { id: 'g1' }

    // act
    render(DetailsDialog)
    await flushPromises()

    // assert
    expect(screen.getByTestId('dialog-game-details')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'The Witcher 3' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View on RAWG' })).toHaveAttribute(
      'href',
      'https://rawg.io/games/the-witcher-3-wild-hunt',
    )
    expect(screen.getByRole('button', { name: 'Played' })).toBeInTheDocument()
  })

  it('shows when the game was added', async () => {
    // arrange
    const createdAt = '2026-01-02T03:04:05.000Z'

    // act
    useGames().all = [makeGame({ id: 'g1', createdAt })]
    route.params = { id: 'g1' }
    render(DetailsDialog)
    await flushPromises()

    // assert
    expect(screen.getByText('Added on')).toBeInTheDocument()
    expect(screen.getByText(formatDate(createdAt))).toBeInTheDocument()
  })

  it('navigates to the edit and played routes', async () => {
    // arrange
    useGames().all = [makeGame({ id: 'g1' })]
    route.params = { id: 'g1' }
    render(DetailsDialog)
    await flushPromises()

    // act
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Played' }))

    // assert
    expect(router.push).toHaveBeenCalledWith('/games/edit/g1')
    expect(router.push).toHaveBeenCalledWith('/games/played/g1')
  })
})
