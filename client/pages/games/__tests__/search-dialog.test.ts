import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { api } from '@/shared/api'
import { useGameDraft } from '../model'
import SearchDialog from '../search-dialog.vue'
import { makeGameSearchItem } from './fixtures'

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

let pinia: ReturnType<typeof createPinia>

const renderDialog = () => render(SearchDialog, { global: { plugins: [pinia], components: { RouterLink } } })

const submitSearch = (input: HTMLInputElement) => fireEvent.submit(input.closest('form')!)

describe('game search dialog', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
  })

  it('renders the manual add link', () => {
    // act
    renderDialog()

    // assert
    expect(screen.getByTestId('dialog-game-search')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add manually' })).toHaveAttribute('href', '/games/add/manual')
  })

  it('searches once and opens the add modal with the selected result', async () => {
    // arrange
    const item = makeGameSearchItem()
    const search = vi.spyOn(api.games, 'search').mockResolvedValue([item])
    renderDialog()
    const input = screen.getByPlaceholderText('Search RAWG by title...')

    // act
    await user.type(input, 'witcher')
    submitSearch(input)
    await flushPromises()
    await user.click(screen.getByTestId('game-search-3328'))

    // assert
    expect(search).toHaveBeenCalledExactlyOnceWith('witcher')
    expect(useGameDraft().item).toEqual(item)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/games/add')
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
