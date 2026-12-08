import { expect, test } from '@playwright/test'
import { type Game, gamesFixture } from '../fixtures'
import { GameMock, UserMock } from '../mocks'
import { GamesPageObject } from '../page-objects'

test('games page', async ({ page }) => {
  const gamesPageObject = new GamesPageObject(page)
  const games: Game[] = gamesFixture.map((game) => ({ ...game }))

  // arrange
  await UserMock.mockCurrent(page)
  await UserMock.mockList(page)
  await GameMock.mockRest(page, games)
  // RAWG search returns one item, and the create answers with a fresh id so the list can render it.
  await page.route('**/api/v1/game/search*', (route) =>
    route.fulfill({
      json: [
        {
          rawgId: '3328',
          slug: 'the-witcher-3-wild-hunt',
          title: 'The Witcher 3: Wild Hunt',
          released: '2015-05-18',
          poster: 'https://media.rawg.io/witcher.jpg',
          genres: ['Action', 'RPG'],
          platforms: ['PC'],
          rating: 4.66,
          metacritic: 93,
        },
      ],
    }),
  )
  await page.route('**/api/v1/game', async (route) => {
    if (route.request().method() !== 'POST') {
      return await route.fallback()
    }

    const body = route.request().postDataJSON() as Partial<Game>
    const created = { ...body, id: '3', createdBy: 'user-1', createdAt: new Date().toISOString() } as Game
    games.push(created)

    return await route.fulfill({ json: created })
  })
  // The API owns the play columns, so the stub mirrors what the server would store.
  await page.route('**/api/v1/game/*/play', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!
    const game = games.find((item) => item.id === id)!
    const play = route.request().postDataJSON() as { date: string; rating: number; comment: string }

    game.plays = [...(game.plays ?? []), play]
    game.played = play.date
    game.playedRating = play.rating
    game.playedComment = play.comment

    await route.fulfill({ json: game })
  })

  await test.step('Open the games page and filter by genre and year', async () => {
    // act
    await page.goto('/games')

    // assert
    await expect(gamesPageObject.game('1')).toBeVisible()
    await expect(gamesPageObject.game('1')).toContainText('The Witcher 3')
    await expect(gamesPageObject.game('2')).toBeVisible()

    // act
    await gamesPageObject.genre('RPG').click()

    // assert
    await expect(gamesPageObject.game('1')).toBeVisible()
    await expect(gamesPageObject.game('2')).toBeHidden()

    // act
    await gamesPageObject.year(2015).click()

    // assert
    await expect(gamesPageObject.game('1')).toBeVisible()
  })

  await test.step('Open the game search from the navbar add button', async () => {
    // act
    await gamesPageObject.addButton.click()

    // assert
    await expect(page).toHaveURL('/games/search')
    await expect(gamesPageObject.searchDialog).toBeVisible()

    // act
    await page.goBack()

    // assert
    await expect(page).toHaveURL('/games')
    await expect(gamesPageObject.searchDialog).toBeHidden()
  })

  await test.step('Add a game from RAWG search through the modal', async () => {
    // act
    await gamesPageObject.addButton.click()
    await expect(page).toHaveURL('/games/search')

    const searchInput = page.getByPlaceholder('Search RAWG by title...')
    await searchInput.fill('witcher')
    await searchInput.press('Enter')
    await page.getByTestId('game-search-3328').click()

    // assert
    await expect(page).toHaveURL('/games/add')
    const addDialog = page.getByTestId('dialog-game-add')
    await expect(addDialog.getByPlaceholder('Title')).toHaveValue('The Witcher 3: Wild Hunt')

    // act
    await addDialog.getByRole('button', { name: 'Add' }).click()

    // assert
    await expect(page).toHaveURL('/games')
    await expect(gamesPageObject.game('3')).toContainText('The Witcher 3: Wild Hunt')
  })

  await test.step('Open details and add a play', async () => {
    // act
    await gamesPageObject.game('1').click()

    // assert
    await expect(gamesPageObject.detailsDialog).toBeVisible()
    await expect(gamesPageObject.detailsDialog.getByRole('heading', { name: 'The Witcher 3' })).toBeVisible()

    // act
    await gamesPageObject.detailsDialog.getByRole('button', { name: 'Played' }).click()
    await expect(gamesPageObject.playedDialog).toBeVisible()
    await gamesPageObject.playedDialog.getByTestId('star-9').click()
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/game/1/play') &&
        response.request().method() === 'POST' &&
        response.status() === 200,
    )
    await gamesPageObject.playedDialog.getByRole('button', { name: 'Played' }).click()
    await saved

    // assert
    await expect(gamesPageObject.detailsDialog).toBeVisible()
    await expect(gamesPageObject.detailsDialog.getByRole('button', { name: 'Played again' })).toBeVisible()
    await expect(gamesPageObject.detailsDialog.getByTestId('game-status')).toContainText('Played')
  })

  await test.step('Reload and see the played state persisted', async () => {
    // act
    await page.goto('/games')
    await gamesPageObject.playedToggle.click()

    // assert
    await expect(gamesPageObject.game('1')).toBeVisible()
    await expect(gamesPageObject.game('2')).toBeHidden()

    // act
    await gamesPageObject.game('1').click()

    // assert
    await expect(gamesPageObject.detailsDialog.getByRole('button', { name: 'Played again' })).toBeVisible()
  })
})
