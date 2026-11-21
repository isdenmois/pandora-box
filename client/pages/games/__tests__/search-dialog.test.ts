import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { api } from '@/shared/api'
import { ApiError } from '@/shared/api/error'
import SearchDialog from '../search-dialog.vue'
import { makeGame, makeGameSearchItem } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => router,
}))

const RouterLink = defineComponent({
  name: 'RouterLink',
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h('a', { href: props.to }, slots.default?.())
  },
})

const user = userEvent.setup()

const renderDialog = () => render(SearchDialog, { global: { plugins: [createPinia()], components: { RouterLink } } })

const submitSearch = (input: HTMLInputElement) => fireEvent.submit(input.closest('form')!)

describe('game search dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders the RAWG attribution and the manual add link', () => {
    // act
    renderDialog()

    // assert
    expect(screen.getByTestId('dialog-game-search')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Powered by RAWG' })).toHaveAttribute('href', 'https://rawg.io')
    expect(screen.getByRole('link', { name: 'Add manually' })).toHaveAttribute('href', '/games/add/manual')
  })

  it('searches once and posts the selected result exactly once', async () => {
    // arrange
    const item = makeGameSearchItem()
    vi.spyOn(api.games, 'search').mockResolvedValue([item])
    const create = vi.spyOn(api.games, 'create').mockResolvedValue(makeGame())
    renderDialog()
    const input = screen.getByPlaceholderText('Search RAWG by title...')

    // act
    await user.type(input, 'witcher')
    submitSearch(input)
    await flushPromises()
    await user.click(screen.getByTestId('game-search-3328'))
    await flushPromises()

    // assert
    expect(api.games.search).toHaveBeenCalledExactlyOnceWith('witcher')
    expect(create).toHaveBeenCalledExactlyOnceWith({
      extId: '3328',
      provider: 'rawg',
      title: 'The Witcher 3: Wild Hunt',
      poster: 'https://media.rawg.io/witcher.jpg',
      year: 2015,
      released: '2015-05-18',
      genres: ['Action', 'RPG'],
      platforms: ['PC'],
      rating: null,
      reason: null,
      tags: null,
      extra: { rawgRating: 4.66, metacritic: 93, slug: 'the-witcher-3-wild-hunt' },
    })
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/games')
  })

  it('surfaces a duplicate as already in the library', async () => {
    // arrange
    vi.spyOn(api.games, 'search').mockResolvedValue([makeGameSearchItem()])
    vi.spyOn(api.games, 'create').mockRejectedValue(new ApiError('conflict', 'Already in your library', 409))
    renderDialog()
    const input = screen.getByPlaceholderText('Search RAWG by title...')

    // act
    await user.type(input, 'witcher')
    submitSearch(input)
    await flushPromises()
    await user.click(screen.getByTestId('game-search-3328'))
    await flushPromises()

    // assert
    expect(screen.getByRole('alert')).toHaveTextContent('Already in your library')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('does not call RAWG for a query shorter than three characters', async () => {
    // arrange
    const search = vi.spyOn(api.games, 'search')
    renderDialog()
    const input = screen.getByPlaceholderText('Search RAWG by title...')

    // act
    await user.type(input, 'ab')
    submitSearch(input)
    await flushPromises()

    // assert
    expect(search).not.toHaveBeenCalled()
  })
})
