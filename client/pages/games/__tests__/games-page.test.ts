import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { api, type Game } from '@/shared/api'
import GamesPage from '../games-page.vue'

const RouterLink = defineComponent({
  name: 'RouterLink',
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h('a', { href: props.to }, slots.default?.())
  },
})

const makeGame = (overrides: Partial<Game> = {}): Game => ({
  id: 'game-1',
  extId: '1',
  provider: 'rawg',
  title: 'The Witcher 3',
  poster: null,
  posterSource: null,
  year: 2015,
  released: '2015-05-19',
  genres: ['Action', 'RPG'],
  platforms: ['PC'],
  rating: 9,
  reason: null,
  played: null,
  playedRating: null,
  playedComment: null,
  plays: null,
  tags: null,
  createdBy: 'user-1',
  createdAt: '2026-01-02T03:04:05.000Z',
  extra: {},
  ...overrides,
})

const renderPage = () =>
  render(GamesPage, {
    global: {
      plugins: [createPinia()],
      components: { RouterLink },
      stubs: { RouterView: true },
    },
  })

describe('games page', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('loads the library and renders the cards', async () => {
    // arrange
    vi.spyOn(api.games, 'getAll').mockResolvedValue([makeGame()])

    // act
    renderPage()
    await flushPromises()

    // assert
    expect(api.games.getAll).toHaveBeenCalledOnce()
    expect(screen.getByTestId('game-game-1')).toHaveTextContent('The Witcher 3')
  })

  it('shows genre and year chips derived from the library', async () => {
    // arrange
    vi.spyOn(api.games, 'getAll').mockResolvedValue([makeGame()])

    // act
    renderPage()
    await flushPromises()

    // assert
    expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'RPG' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2015' })).toBeInTheDocument()
  })

  it('links every card to its details dialog', async () => {
    // arrange
    vi.spyOn(api.games, 'getAll').mockResolvedValue([makeGame()])

    // act
    renderPage()
    await flushPromises()

    // assert
    expect(screen.getByTestId('game-game-1').closest('a')).toHaveAttribute('href', '/games/details/game-1')
  })

  it('cycles the sort button through add date', async () => {
    // arrange
    vi.spyOn(api.games, 'getAll').mockResolvedValue([makeGame()])
    const user = userEvent.setup()
    renderPage()
    await flushPromises()

    // act
    await user.click(screen.getByRole('button', { name: 'by rating' }))
    await user.click(screen.getByRole('button', { name: 'by year' }))
    await user.click(screen.getByRole('button', { name: 'by title' }))
    await user.click(screen.getByRole('button', { name: 'by add date' }))

    // assert
    expect(screen.getByRole('button', { name: 'by rating' })).toBeInTheDocument()
  })
})
