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
    expect(screen.getByTestId('add-game')).toHaveAttribute('href', '/games/search')
  })

  it('carries the required RAWG attribution link', async () => {
    // arrange
    vi.spyOn(api.games, 'getAll').mockResolvedValue([])

    // act
    renderPage()
    await flushPromises()

    // assert
    const attribution = screen.getByRole('link', { name: 'Powered by RAWG' })

    expect(attribution).toHaveAttribute('href', 'https://rawg.io')
  })
})
