import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/shared/api'
import { ApiError } from '@/shared/api/error'
import AddDialog from '../add-dialog.vue'
import { useGameDraft } from '../model'
import { makeGame, makeGameSearchItem } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }))
const route = vi.hoisted(() => ({ path: '/games/add' }))

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => router,
}))

const user = userEvent.setup()

let pinia: ReturnType<typeof createPinia>

const renderDialog = () => render(AddDialog, { global: { plugins: [pinia] } })

const pickPoster = async () => {
  await user.click(screen.getByRole('button', { name: 'Upload' }))
  const file = new File([new Uint8Array([1, 2, 3])], 'poster.png', { type: 'image/png' })
  await user.upload(screen.getByLabelText('Poster file'), file)

  return file
}

describe('game add dialog', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    route.path = '/games/add'
    // jsdom has no blob URLs; the preview only needs a stable value.
    URL.createObjectURL = vi.fn(() => 'blob:poster-preview')
    URL.revokeObjectURL = vi.fn()
  })

  it('prefills the form from the RAWG draft and creates the game', async () => {
    // arrange
    useGameDraft().set(makeGameSearchItem())
    const create = vi.spyOn(api.games, 'create').mockResolvedValue(makeGame({ id: 'g1' }))

    // act
    renderDialog()
    await flushPromises()

    // assert
    expect(screen.getByTestId('dialog-game-add')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Title')).toHaveValue('The Witcher 3: Wild Hunt')
    expect(screen.getByPlaceholderText('Rating')).toHaveValue('9.3')

    // act
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(create).toHaveBeenCalledExactlyOnceWith({
      extId: '3328',
      provider: 'rawg',
      title: 'The Witcher 3: Wild Hunt',
      poster: 'https://media.rawg.io/witcher.jpg',
      year: 2015,
      released: '2015-05-18',
      genres: ['Action', 'RPG'],
      platforms: ['PC'],
      rating: 9.3,
      reason: '',
      tags: [],
      extra: { rawgRating: 4.66, metacritic: 93, slug: 'the-witcher-3-wild-hunt' },
    })
    expect(router.replace).toHaveBeenCalledWith('/games')
  })

  it('starts empty on the manual route and creates a manual game', async () => {
    // arrange
    route.path = '/games/add/manual'
    useGameDraft().set(makeGameSearchItem())
    const create = vi.spyOn(api.games, 'create').mockResolvedValue(makeGame({ id: 'g2' }))

    // act
    renderDialog()
    await flushPromises()

    // assert
    expect(screen.getByPlaceholderText('Title')).toHaveValue('')
    expect(useGameDraft().item).toBeNull()

    // act
    await user.type(screen.getByPlaceholderText('Title'), 'A board game')
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.type(screen.getByPlaceholderText('Year'), '1999')
    await user.type(screen.getByPlaceholderText('Rating'), '8')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(create).toHaveBeenCalledExactlyOnceWith({
      extId: null,
      provider: 'manual',
      title: 'A board game',
      poster: null,
      year: 1999,
      released: null,
      genres: [],
      platforms: [],
      rating: 8,
      reason: '',
      tags: [],
      extra: {},
    })
    expect(router.replace).toHaveBeenCalledWith('/games')
  })

  it('keeps the extra fields behind the More toggle', async () => {
    // arrange
    route.path = '/games/add/manual'

    // act
    renderDialog()
    await flushPromises()

    // assert
    expect(screen.queryByPlaceholderText('Year')).not.toBeInTheDocument()
    expect(screen.queryByTestId('game-genres')).not.toBeInTheDocument()

    // act
    await user.click(screen.getByRole('button', { name: 'More' }))

    // assert
    expect(screen.getByPlaceholderText('Year')).toBeInTheDocument()
    expect(screen.getByTestId('game-genres')).toBeInTheDocument()
  })

  it('returns to search when there is no draft', async () => {
    // act
    renderDialog()
    await flushPromises()

    // assert
    expect(router.replace).toHaveBeenCalledWith('/games/search')
    expect(screen.queryByTestId('dialog-game-add')).not.toBeInTheDocument()
  })

  it('keeps the form open when the game is already in the library', async () => {
    // arrange
    useGameDraft().set(makeGameSearchItem())
    vi.spyOn(api.games, 'create').mockRejectedValue(new ApiError('conflict', 'Already in your library', 409))
    renderDialog()
    await flushPromises()

    // act
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(screen.getByRole('alert')).toHaveTextContent('Already in your library')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('creates the game, then uploads the picked poster', async () => {
    // arrange
    useGameDraft().set(makeGameSearchItem())
    const create = vi.spyOn(api.games, 'create').mockResolvedValue(makeGame({ id: 'g1' }))
    const save = vi.spyOn(api.games, 'savePoster').mockResolvedValue(makeGame({ id: 'g1' }))
    renderDialog()
    await flushPromises()

    // act
    const file = await pickPoster()
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(create).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledExactlyOnceWith('g1', {}, file)
    expect(router.replace).toHaveBeenCalledWith('/games')
  })

  it('offers a retry when the poster upload fails after the game is created', async () => {
    // arrange
    useGameDraft().set(makeGameSearchItem())
    vi.spyOn(api.games, 'create').mockResolvedValue(makeGame({ id: 'g1' }))
    const save = vi
      .spyOn(api.games, 'savePoster')
      .mockRejectedValueOnce(new ApiError('upstream', 'Poster failed', 502))
      .mockResolvedValueOnce(makeGame({ id: 'g1' }))
    renderDialog()
    await flushPromises()

    // act
    await pickPoster()
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(screen.getByRole('alert')).toHaveTextContent('Poster failed')
    expect(router.replace).not.toHaveBeenCalled()

    // act
    await user.click(screen.getByRole('button', { name: 'Retry poster' }))
    await flushPromises()

    // assert
    expect(save).toHaveBeenCalledTimes(2)
    expect(router.replace).toHaveBeenCalledWith('/games')
  })
})
