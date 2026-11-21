import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/shared/api'
import AddManualDialog from '../add-manual-dialog.vue'
import { makeGame } from './fixtures'

const router = vi.hoisted(() => ({ replace: vi.fn(), back: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => router,
}))

const user = userEvent.setup()

const renderDialog = () => render(AddManualDialog, { global: { plugins: [createPinia()] } })

describe('game manual add dialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('creates a manual game with the typed fields', async () => {
    // arrange
    const create = vi.spyOn(api.games, 'create').mockResolvedValue(makeGame())
    renderDialog()

    // act
    await user.type(screen.getByPlaceholderText('Title'), 'A board game')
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
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/games')
  })

  it('rejects an empty title without calling the API', async () => {
    // arrange
    const create = vi.spyOn(api.games, 'create')
    renderDialog()

    // act
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await flushPromises()

    // assert
    expect(create).not.toHaveBeenCalled()
    expect(screen.getByText('Title is required')).toBeInTheDocument()
  })
})
