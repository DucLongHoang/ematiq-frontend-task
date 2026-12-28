import type { Page, WebSocketRoute } from "@playwright/test"
import { expect, test } from "@playwright/test"

const NAME = 1
const PRICE = 5
const LAST_UPDATE = 7

const shownRows = (page: Page) => page.locator("tbody tr").filter({ visible: true })

const shownTexts = (page: Page, column: number) =>
  shownRows(page).locator(`td:nth-child(${column})`).allTextContents()

const toAmount = (price: string) => Number(price.replaceAll(/[^\d,]/g, "").replace(",", "."))

test("AC-04, AC-07, AC-08: live items arrive, sort and filter", async ({ page }) => {
  await page.goto("/")
  await expect(shownRows(page).nth(4)).toBeVisible({ timeout: 20_000 })

  const names = await shownTexts(page, NAME)
  const [price] = await shownTexts(page, PRICE)
  const [lastUpdate] = await shownTexts(page, LAST_UPDATE)
  expect(new Set(names).size).toBe(names.length)
  expect(price).toMatch(/^\d+(,\d{1,2})?\sKč$/)
  expect(lastUpdate).toMatch(/^\d{2}:\d{2}:\d{2}$/)

  await page.getByRole("button", { name: "Price" }).click()
  await page.getByRole("button", { name: "Price" }).click()
  await expect(page.getByRole("columnheader", { name: "Price" })).toHaveAttribute(
    "aria-sort",
    "descending",
  )
  const amounts = (await shownTexts(page, PRICE)).map(toAmount)
  expect(amounts).toEqual(amounts.toSorted((a, b) => b - a))

  const [name = ""] = names
  const filter = page.getByRole("searchbox", { name: "Filter" })
  await filter.fill(name.toUpperCase())
  const matches = await shownTexts(page, NAME)
  expect(matches).toContain(name)
  expect(matches.filter((match) => !match.includes(name))).toEqual([])
  expect(matches.length).toBeLessThan(names.length)

  await filter.clear()
  expect((await shownTexts(page, NAME)).length).toBeGreaterThanOrEqual(names.length)
})

test("AC-12: a lost connection shows a notice until it is back", async ({ page }) => {
  const connections: WebSocketRoute[] = []
  await page.routeWebSocket(/localhost:3000/, (connection) => {
    connection.connectToServer()
    connections.push(connection)
  })
  const notice = page.getByText("Disconnected, trying to reconnect.")

  await page.goto("/")
  await expect(shownRows(page).first()).toBeVisible({ timeout: 20_000 })
  await expect(notice).toBeHidden()

  await connections[0]?.close()
  await expect(notice).toBeVisible()
  await expect(shownRows(page).first()).toBeVisible()

  await expect(notice).toBeHidden()
  expect(connections).toHaveLength(2)
})
