import type { Page } from '@playwright/test'

export class GamesPageObject {
  constructor(private readonly page: Page) {}

  get detailsDialog() {
    return this.page.getByTestId('dialog-game-details')
  }

  get playedDialog() {
    return this.page.getByTestId('dialog-game-played')
  }

  game(id: string) {
    return this.page.getByTestId(`game-${id}`)
  }

  genre(name: string) {
    return this.page.getByRole('button', { name, exact: true })
  }

  year(year: number) {
    return this.page.getByRole('button', { name: String(year), exact: true })
  }

  get playedToggle() {
    return this.page.getByRole('button', { name: /^(New|Played)$/ })
  }
}
