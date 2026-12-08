import { render, screen } from '@testing-library/vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import Navbar from '../navbar.vue'

const route = vi.hoisted(() => ({ path: '/' }))

vi.mock('vue-router', () => ({
  useRoute: () => route,
}))

const RouterLink = defineComponent({
  name: 'RouterLink',
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h('a', { href: props.to }, slots.default?.())
  },
})

const renderNavbar = () => render(Navbar, { global: { components: { RouterLink } } })

describe('navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('opens the movie and series search outside the games section', () => {
    // arrange
    route.path = '/'

    // act
    renderNavbar()

    // assert
    expect(screen.getByRole('link', { name: 'Add' })).toHaveAttribute('href', '/search')
  })

  it('opens the game search from any games route', () => {
    // arrange
    route.path = '/games/details/game-1'

    // act
    renderNavbar()

    // assert
    expect(screen.getByTestId('search-button')).toHaveAttribute('href', '/games/search')
  })
})
