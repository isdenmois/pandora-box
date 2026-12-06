import type { Page } from '@playwright/test'
import type { Game } from '../fixtures'
import { mockRest } from '../utils'

export const GameMock = {
  mockRest(page: Page, data: Game[] = []) {
    return mockRest(page, 'api/v1/game', data)
  },
}
