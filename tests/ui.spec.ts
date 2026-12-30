import { test, expect, type Page } from '@playwright/test'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import chain from '../data/mainnet.json' with { type: 'json' }
import { canonical, heightOf } from '../shared/types.ts'
import { dayKey, dropsForDay, namesAt, ranked, shiftDay, unlockHeight } from '../shared/runes.ts'

const require = createRequire(import.meta.url)
const url = pathToFileURL(resolve('dist/index.html')).href
const height = heightOf(chain)
const today = dayKey(chain.checked, 'UTC')
const block = { height, timestamp: chain.times.at(-1), id: chain.tipHash }
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const errors = new WeakMap<Page, string[]>()
const broadcasts = new WeakMap<Page, (block: object) => void>()

test.beforeEach(async ({ page }) => {
  const list: string[] = []
  errors.set(page, list)
  page.on('pageerror', (e) => list.push(e.message))
  await page.clock.setFixedTime(chain.checked * 1000)
  await page.routeWebSocket(/^wss:/, (socket) => {
    broadcasts.set(page, (block) => socket.send(JSON.stringify({ block })))
  })
  await page.route('https://**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/blocks')) return route.fulfill({ json: [block] })
    if (path.endsWith('/status'))
      return route.fulfill({ json: { chain: 'mainnet', height, rune_index: true, runes: 10000 } })
    return route.fulfill({ status: 404 })
  })
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
})

async function visit(page: Page, hash = 'calendar') {
  await page.goto(url + '#' + hash)
  await expect(page.locator('footer')).toContainText('Mainnet live')
}
async function download(page: Page, name: string) {
  const file = page.waitForEvent('download')
  await button(page, name).click()
  return readFile(await (await file).path(), 'utf-8')
}

test('day tabs, chart, pagination, block collapse, filters and filtered CSV', async ({ page }) => {
  await visit(page)
  const rows = page.locator('.block-row')
  await expect(rows.first()).toHaveAttribute('data-height', String(height))
  await button(page, 'Collapse ' + height).click()
  await expect(rows.first().locator('.ticker')).toHaveCount(0)
  await button(page, 'Expand ' + height).click()
  await expect(rows.first().locator('.ticker')).toHaveCount(namesAt(height).length)
  for (const [label, day] of [
    ['Yesterday', shiftDay(today, -1)],
    ['Tomorrow', shiftDay(today, 1)],
  ]) {
    await button(page, label).click()
    await expect(page.getByLabel('Pick a date')).toHaveValue(day)
    const items = dropsForDay(chain, day, 'UTC', Math.floor(chain.checked / 60) * 60)
    await expect(rows.first()).toHaveAttribute('data-height', String(items[0].height))
    await button(page, 'Later').click()
    await expect(rows.first()).toHaveAttribute('data-height', String(items[4].height))
    await button(page, 'Earlier').click()
    await expect(rows.first()).toHaveAttribute('data-height', String(items[0].height))
    const csv = await download(page, 'Export tickers as CSV')
    expect(csv.split('\r\n')).toHaveLength(items.flatMap((i) => i.tickers).length + 1)
  }
  await page.locator('.timeline .bin').nth(15).click()
  await expect(rows.first().locator('.block-time')).toContainText('15:')
  await button(page, 'Filter tickers').click()
  const needle = (await rows.first().locator('.ticker').first().innerText()).slice(0, 4)
  await page.getByLabel('Filter by letters').fill(needle.toLowerCase())
  await expect(page.locator('.ticker')).toHaveCount(1)
  expect((await download(page, 'Export tickers as CSV')).split('\r\n')[1]).toContain(needle + ',')
  await page.getByLabel('Filter by letters').fill('ZZZZ')
  await expect(page.getByText('No matching tickers')).toBeVisible()
  await button(page, 'Clear filters').click()
  await page.getByLabel('Pick a date').fill(dayKey(chain.times[0], 'UTC'))
  await expect(page.locator('.ticker').first()).toHaveText('ZZZZ')
  await button(page, 'Today').click()
  await page.getByLabel('Time zone').selectOption('Local')
  const eastern = new Date(chain.checked * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  await expect(page.getByLabel('Pick a date')).toHaveValue(eastern)
  await page.reload()
  await expect(page.getByLabel('Time zone')).toHaveValue('Local')
})

test('keyboard lookup, normalized spacers, real detail, share link, reminder, watch and back', async ({
  page,
}) => {
  await visit(page)
  await page.keyboard.press('/')
  const input = page.getByRole('combobox', { name: 'Ticker name' })
  await expect(input).toBeFocused()
  await input.fill('B1TC')
  await expect(page.getByText(/Use 1–26/)).toBeVisible()
  await input.fill('X•m.as')
  await input.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('240,198 sats')
  await expect(page).toHaveURL(/#calendar\/rune\/XMAS$/)
  await expect(page.locator('dialog a[href*="/tx/"]')).toHaveAttribute(
    'href',
    'https://mempool.space/tx/' + chain.etches.find((e) => e.name === 'XMAS')!.tx,
  )
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Search tickers').click()
  await input.fill('b.t.c')
  await input.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Estimated unlock')
  await button(page, 'Watch BTC').click()
  const ics = await download(page, 'Calendar')
  expect(ics).toContain('BEGIN:VCALENDAR')
  expect(ics).toContain('PRODID:-//RuneCal//Rune unlocks//EN')
  expect(ics).toContain('UID:BTC-' + unlockHeight('BTC') + '@runecal.com')
  expect(ics).toContain('URL:https://runecal.com/rune/BTC')
  expect(ics).toContain('Bitcoin block ' + unlockHeight('BTC'))
  await button(page, 'View unlock block in calendar').click()
  await expect(page.locator('.ticker').filter({ hasText: 'BTC' })).toBeVisible()
  await page.getByRole('link', { name: /Watchlist/ }).click()
  await page.reload()
  await expect(page.locator('.watch-row')).toContainText('BTC')
  await button(page, 'Remove BTC from watchlist').click()
  await expect(page.getByText('Watch your first ticker')).toBeVisible()
  await page.getByRole('link', { name: 'Calendar', exact: true }).click()
  await expect(page.locator('.block-row').first()).toHaveAttribute('data-height', String(height))
})

test('the top ten and full leaderboard agree for every period, including fee CSV', async ({ page }) => {
  for (const range of ['Era', '24h', '7d'] as const) {
    await visit(page)
    await page.getByLabel('Top etches period').selectOption(range)
    const leaders = ranked(chain.etches, range, chain.checked, false).slice(0, 10)
    expect(await page.locator('.rank .rank-name').allInnerTexts()).toEqual(leaders.map((e) => e.name))
    await page.getByRole('link', { name: 'View all etches' }).click()
    await expect(button(page, range === 'Era' ? 'Full era' : range)).toHaveAttribute('aria-pressed', 'true')
    const csv = await download(page, 'Export etches CSV')
    expect(
      csv
        .split('\r\n')
        .slice(1, 11)
        .map((s) => s.split(',')[0]),
    ).toEqual(leaders.map((e) => e.name))
    await page.getByLabel('Ticker length').selectOption('1–4 letters')
    const shortCsv = await download(page, 'Export etches CSV')
    expect(
      shortCsv
        .split('\r\n')
        .slice(1)
        .every((s) => canonical(s.split(',')[0]).length <= 4),
    ).toBe(true)
  }
  await button(page, 'Etches').click()
  await page.locator('.bar-chart .bin').first().click()
  await expect(page.locator('.table-tools .clear-filter')).toBeVisible()
  await page.locator('.table-tools .clear-filter').click()
  await page.getByLabel('Filter tickers').fill('xmas')
  await expect(page.locator('.table-row:not(.table-label)')).toHaveCount(1)
  await expect(page.locator('.summary')).toContainText('240,198')
})

test('map drill-down, word density, roving focus and ticker handoff', async ({ page }) => {
  await visit(page, 'map')
  await expect(page.locator('.matrix button')).toHaveCount(676)
  await expect(page.locator('.matrix button[tabindex="0"]')).toHaveCount(1)
  const first = page.locator('.matrix button').first()
  await first.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.cell-preview b')).toHaveText('ZY••')
  await page.keyboard.press('Enter')
  await expect(page.locator('.inspector h2')).toContainText('ZY••')
  await button(page, 'Prefixes').click()
  await button(page, 'Words').click()
  await page.getByLabel('Find a prefix or ticker').fill('go')
  await button(page, 'Go').click()
  await expect(page.locator('.inspector h2')).toContainText('GO••')
  await expect(page.getByLabel('Map names')).toHaveValue('Words')
  await page.locator('.map-rune button').first().click()
  await expect(page.getByRole('dialog')).toContainText('Estimated unlock')
  await button(page, 'Close').click()
  await page.getByLabel('Find a prefix or ticker').fill('gold')
  await button(page, 'Go').click()
  await expect(page).toHaveURL(/#map\/rune\/GOLD$/)
})

test('market scope, supply, and safe external listing handoff', async ({ page }) => {
  await visit(page, 'market')
  await page.getByLabel('Supply').selectOption('Fixed supply')
  await page.getByLabel('Find an etched ticker').fill('xmas')
  const card = page.locator('.market-item')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('1,000,000,000')
  await expect(card.getByRole('link')).toHaveAttribute('href', 'https://unisat.io/runes/market?tick=XMAS')
  await expect(card.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer')
  await button(page, 'Watch XMAS').click()
  await page.getByLabel('Market scope').selectOption('Watching')
  await expect(card).toHaveCount(1)
  await button(page, 'How to list').click()
  await expect(page.getByRole('dialog')).toContainText('List Rune units')
})

test('an unavailable network uses the embedded snapshot and recovers on retry', async ({ page }) => {
  const outage = () => page.route('https://**/*', (r) => r.abort())
  await outage()
  await page.goto(url)
  await expect(page.locator('.sync-warning')).toContainText('Showing saved data')
  await expect(page.locator('.ticker').first()).toBeVisible()
  await page.locator('.sync-warning').click()
  await expect(page.getByRole('dialog')).toContainText('Bitcoin data unavailable')
  await page.route('https://**/blocks', (route) => route.fulfill({ json: [block] }))
  await button(page, 'Check now').click()
  await expect(page.getByRole('dialog')).toContainText('In sync')
})

test('a live block arrives before ord, then the index catches up', async ({ page }) => {
  let indexed = height
  const newBlock = {
    height: height + 1,
    id: '2'.repeat(64),
    previousblockhash: block.id,
    timestamp: chain.checked,
  }
  await page.route('https://**/status', (r) =>
    r.fulfill({ json: { chain: 'mainnet', height: indexed, rune_index: true, runes: 10000 } }),
  )
  await visit(page)
  await expect.poll(() => typeof broadcasts.get(page)).toBe('function')
  broadcasts.get(page)!(newBlock)
  await expect(page.locator('.metrics')).toContainText((height + 1).toLocaleString('en-US'))
  await expect(page.locator('.chain-status')).toContainText('indexing')
  await page.route('https://**/blocks', (r) => r.fulfill({ json: [newBlock, block] }))
  const rows = chain.etches.map((e) => [
    e.id,
    {
      block: Number(e.id.split(':')[0]),
      number: e.number,
      spaced_rune: e.name,
      etching: e.tx,
      timestamp: e.time,
      premine: e.premine,
      divisibility: e.divisibility,
    },
  ])
  await page.route('https://**/blockhash/*', (r) => r.fulfill({ body: newBlock.id }))
  await page.route('https://**/runes', (r) =>
    r.fulfill({
      json: {
        entries: rows.slice(0, 10).map(([id, entry], i) => [id, { ...(entry as object), number: 9999 - i }]),
        more: false,
        next: null,
      },
    }),
  )
  indexed = height + 1
  await page.locator('.chain-status').click()
  await expect(page.getByRole('dialog')).toContainText('1 behind')
  await button(page, 'Check now').click()
  await expect(page.getByRole('dialog')).toContainText('In sync')
})

for (const width of [320, 375, 390, 550, 551, 715, 716, 768, 900, 901, 1024, 1280, 1728]) {
  test('responsive navigation, detail and no horizontal overflow at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 830 })
    await visit(page)
    if (width % 2 === 0) await button(page, 'Light mode').click()
    const check = async () => {
      await page.evaluate(() => document.fonts.ready)
      const sizes = await page.evaluate(() => [
        document.body.scrollWidth,
        window.innerWidth,
        ...[
          ...document.querySelectorAll(
            'dialog[open],.market-item,.filter-line,.metrics,.head-inner,.tag,.chart-head,.preview-cards > div,.rank,.table-row,.guide-steps,.guide-calculator,.guide-links,.tokenomics,.confirmation-labels',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      ])
      expect(sizes).toEqual([width, width])
    }
    await check()
    const preview = page.getByRole('region', { name: 'Upcoming picks' })
    await expect(preview).toBeInViewport({ ratio: 1 })
    const bottom = await preview.evaluate((el) => el.getBoundingClientRect().bottom)
    for (const panel of ['.drops', '.top-etch']) {
      expect(await page.locator(panel).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(
        bottom,
      )
    }
    await page.locator('.ticker').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check()
    await button(page, 'Close').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.locator('.learn-etching').click()
    await expect(page.locator('.guide-steps h2')).toHaveCount(5)
    await check()
    for (const name of ['Picks', 'Map', 'Eras', 'Etches', 'Market', 'Watchlist', 'Calendar']) {
      await page.getByRole('link', { name, exact: true }).click()
      await expect(page.locator('nav a[aria-current]')).toHaveText(name)
      await check()
    }
  })
}

for (const theme of ['light', 'dark']) {
  test('automated accessibility audit in ' + theme + ' mode', async ({ page }) => {
    test.setTimeout(90_000)
    await visit(page)
    if (theme === 'light') await button(page, 'Light mode').click()
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
    const audit = async () => {
      await page.evaluate(() => document.fonts.ready)
      const failures = await page.evaluate(async () => {
        const engine = (window as unknown as { axe: typeof import('axe-core') }).axe
        const result = await engine.run(document)
        return result.violations.map((v) => [
          v.id,
          v.impact,
          ...v.nodes.slice(0, 2).map((n) => n.target.join(' ')),
        ])
      })
      expect.soft(failures, page.url()).toEqual([])
    }
    await audit()
    await stubQuotes(page)
    await stubXkcd(page)
    await page.locator('.rank .fee-amount').first().hover()
    await expect(page.locator('.usd-tip')).toContainText('per BTC')
    await audit()
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'How to etch', exact: true }).click()
    await expect(page.locator('.guide')).toBeVisible()
    await audit()
    await page.locator('.guide-example').click()
    await expect(page.locator('.tokenomics')).toContainText('Open mint')
    await page.locator('.tokenomics summary').click()
    await audit()
    await button(page, 'Close').click()
    for (const name of ['Etches', 'Market', 'Watchlist', 'Map', 'Picks', 'Eras']) {
      await page.getByRole('link', { name, exact: true }).click()
      await expect(page.locator('nav a[aria-current]')).toHaveText(name)
      await audit()
    }
    await button(page, 'Search tickers').click()
    await audit()
    const input = page.getByRole('combobox', { name: 'Ticker name' })
    await input.fill('BTC')
    await input.press('Enter')
    await expect(page.getByRole('dialog')).toContainText('Estimated unlock')
    await audit()
  })
}

test('a calendar highlight opens the full block and retains watch state', async ({ page }) => {
  await visit(page)
  await page.setViewportSize({ width: 320, height: 760 })
  await page.getByRole('button', { name: /^Highlights/ }).click()
  const row = page.locator('.highlight-row').first()
  await expect(row).toBeVisible()
  const name = await row.locator('b').innerText()
  await row.locator('.save').click()
  await expect(row.locator('.save')).toHaveAttribute('aria-pressed', 'true')
  await row.locator('.highlight-block').click()
  await expect(page.locator('.block-row').first()).toHaveAttribute('data-height', String(unlockHeight(name)))
  await expect(page.locator('.ticker.watched')).toHaveText(name)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320)
})

test('order book uses spaced tickers, separates genesis from etches, and shows fixed price units', async ({
  page,
}) => {
  const name = 'UNCOMMON•GOODS'
  const row = {
    tick: name,
    runeId: '1:0',
    timeType: 'day1',
    curPrice: 21.5,
    holders: 5421,
    btcVolume: 856000,
    updatedAt: chain.checked * 1000,
  }
  const offer = {
    tick: name,
    nftType: 'runes',
    marketType: 'fixedPrice',
    status: 'onSaleConfirm',
    price: 21500,
    unitPrice: 21.5,
    amount: 1000,
  }
  await page.route('https://**/runes_types', (r) => r.fulfill({ json: { code: 0, data: { list: [row] } } }))
  await page.route('https://**/rune/UNCOMMONGOODS', (r) =>
    r.fulfill({
      json: {
        id: '1:0',
        mintable: true,
        entry: {
          block: 1,
          burned: 0,
          divisibility: 0,
          etching: '0'.repeat(64),
          mints: 9000,
          number: 0,
          premine: 0,
          spaced_rune: name,
          symbol: null,
          terms: { amount: 1, cap: 1000000 },
          timestamp: 0,
        },
      },
    }),
  )
  await page.route('https://**/auction/list', (r) => {
    const request = r.request().postDataJSON()
    if (request.filter.tick !== name) return r.fulfill({ status: 400 })
    return r.fulfill({
      json: { code: 0, data: { list: [offer], total: 1, timestamp: chain.checked * 1000 } },
    })
  })
  await page.setViewportSize({ width: 375, height: 820 })
  await visit(page, 'market')
  await page.locator('button.volume-row').first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('21,500')
  await expect(dialog).toContainText('21.5 sats / unit')
  await expect(dialog).toContainText('1,000')
  await expect(dialog.getByRole('link', { name: 'UniSat market' })).toHaveAttribute(
    'href',
    'https://unisat.io/runes/market?tick=' + encodeURIComponent(name),
  )
  await button(page, 'Details').click()
  await expect(dialog).toContainText('Protocol genesis')
  await expect(dialog).not.toContainText('1970')
  await expect(dialog.locator('a[href*="/tx/"]')).toHaveCount(0)
})

test('the RuneCal brand and canonical links stay consistent on every page', async ({ page }) => {
  await visit(page)
  const home = 'https://runecal.com/'
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', home)
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'RuneCal')
  await expect(page.locator('meta[name="application-name"]')).toHaveAttribute('content', 'RuneCal')
  const website = await page.locator('script[type="application/ld+json"]').textContent()
  expect(JSON.parse(website!)).toMatchObject({ '@type': 'WebSite', name: 'RuneCal', url: home })
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', home)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', home + 'share.png')
  await expect(page.locator('.brand')).toHaveText('RuneCal')
  await expect(page.locator('.mini-brand')).toHaveText('RuneCal')
  await button(page, 'How RuneCal works').click()
  await expect(page.getByRole('dialog', { name: 'About RuneCal' })).toBeVisible()
  await button(page, 'Close').click()
  for (const name of ['Picks', 'Map', 'Eras', 'Etches', 'Market', 'Watchlist', 'Calendar']) {
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveTitle('RuneCal · ' + (name === 'Calendar' ? 'Bitcoin Rune Calendar' : name))
    await expect(page.locator('body')).not.toContainText(/runedrop/i)
  }
})

test('saved names and preferences survive the rename, including removal of the last entry', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('runedrop:watchlist', '["B.T.C","BTC",45,"!"]')
    localStorage.setItem('runedrop:theme', '"dark"')
    localStorage.setItem('runedrop:zone', '"Local"')
  })
  await visit(page, 'watchlist')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.watch-row')).toHaveCount(1)
  await button(page, 'Remove BTC from watchlist').click()
  await page.reload()
  await expect(page.getByText('Watch your first ticker')).toBeVisible()
  await page.getByRole('link', { name: 'Calendar', exact: true }).click()
  await expect(page.getByLabel('Time zone')).toHaveValue('Local')
})

test('watchlist transfer previews a local text file and merges only validated new names', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await visit(page, 'watchlist')
  await button(page, 'Watch BTC').click()
  await button(page, 'Transfer').click()
  const dialog = page.getByRole('dialog', { name: 'Transfer watchlist' })
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('XMAS') || r.method() === 'POST') requests.push(r.url())
  })
  const file = page.waitForEvent('download')
  await button(page, 'Export 1 ticker').click()
  const download = await file
  expect(download.suggestedFilename()).toBe('runecal-watchlist.txt')
  expect(await readFile(await download.path(), 'utf-8')).toBe('BTC\n')
  const choose = async (text: string) => {
    const chooser = page.waitForEvent('filechooser')
    await button(page, 'Choose a text file').click()
    await (
      await chooser
    ).setFiles({ name: 'transfer.txt', mimeType: 'text/plain', buffer: Buffer.from(text) })
  }
  await choose('GOLD\n<script>\n')
  await expect(dialog.getByRole('alert')).toContainText('one Rune ticker per line')
  await expect(button(page, 'Add 1 ticker')).toHaveCount(0)
  await choose('BTC\n')
  await expect(dialog).toContainText('already on your watchlist')
  await choose('b.t.c\r\nX•M•AS\r\nXMAS\n')
  await expect(dialog.locator('.transfer-preview')).toHaveText('XMAS')
  await expect(page.locator('.watch-row')).toHaveCount(1)
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button(page, 'Add 1 ticker').click()
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('runecal:watchlist'))).toBe('["BTC","XMAS"]')
  await page.reload()
  await expect(page.locator('.watch-row')).toHaveCount(2)
  expect(requests).toEqual([])
})

test('a newly checked browser snapshot keeps confirmed fees when a price source is down', async ({
  page,
}) => {
  const cached = {
    ...chain,
    checked: chain.checked + 1,
    etches: chain.etches.map((e) => (e.name === 'XKCD' ? { ...e, fee: null, vsize: null } : e)),
  }
  await page.addInitScript(
    (value) => localStorage.setItem('runecal:mainnet-v3', value),
    JSON.stringify(cached),
  )
  await page.route('https://**/v1/prices', (r) => r.fulfill({ json: { time: chain.checked, USD: 80000 } }))
  await visit(page, 'calendar/rune/XKCD')
  const fee = page.locator('dialog .fee-amount')
  await expect(fee).toHaveText('209 sats')
  await fee.hover()
  const estimates = page.locator('dialog .quote-entry strong')
  await expect(estimates).toHaveText(['Unavailable', '≈ $0.17'])
})

test('a blocked storage API and a corrupted saved snapshot are safe', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('runecal:mainnet-v3', JSON.stringify({ times: [1], etches: [null] }))
    localStorage.setItem('runecal:watchlist', '{')
    Storage.prototype.setItem = () => {
      throw new Error('Storage blocked')
    }
  })
  await visit(page, 'watchlist')
  await button(page, 'Watch BTC').click()
  await expect(page.getByRole('status')).toContainText('Storage unavailable')
  await expect(page.locator('.watch-row')).toContainText('BTC')
})

test('sharing strips local paths and query strings and keeps the selected view', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (v: string) => {
          document.body.dataset.clipboard = v
        },
      },
    })
  })
  await page.goto(url + '?tracking=unwanted#market/rune/XMAS/offers')
  await button(page, 'Share').click()
  await expect(page.locator('.embed-hint')).toContainText('load this card automatically')
  await expect(page.locator('body')).toHaveAttribute(
    'data-clipboard',
    'https://runecal.com/rune/XMAS#market/offers',
  )
  await button(page, 'Details').click()
  await page.locator('.actions button').nth(1).click()
  await expect(page.locator('body')).toHaveAttribute('data-clipboard', 'https://runecal.com/rune/XMAS#market')
})

test('drag and keyboard scrubbing both select the correct interval on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 })
  await visit(page)
  await button(page, 'Tomorrow').click()
  const chart = page.getByRole('slider', { name: 'Select an unlock hour' })
  const box = (await chart.boundingBox())!
  await page.mouse.move(box.x + 5, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.52, box.y + 12, { steps: 10 })
  await expect(page.getByRole('tooltip')).toContainText('12:00')
  await page.mouse.up()
  const first = page.locator('.block-time').first()
  await expect(first).toContainText('12:')
  await chart.press('ArrowRight')
  await expect(first).toContainText('13:')
  await chart.press('Home')
  await expect(first).toContainText('00:')
  await chart.press('End')
  await expect(first).toContainText('23:')
})

test('a zoomed map has readable, reachable cells on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 770 })
  await visit(page, 'map')
  await button(page, 'Zoom in on map').click()
  const active = page.locator('.matrix [tabindex="0"]')
  await expect(active).toBeInViewport()
  expect((await active.boundingBox())!.width).toBeGreaterThanOrEqual(40)
  await active.click()
  await expect(button(page, 'Prefixes')).toBeVisible()
  await expect(active).toBeInViewport()
  await active.focus()
  await active.press('End')
  await expect(active).toHaveText('AA')
  await expect(active).toBeInViewport()
  await button(page, 'Overview of full map').click()
  await expect(page.locator('.matrix .cell')).toHaveCount(676)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320)
})

test('first visit defaults to dark and a light selection persists before app startup', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runecal:theme', '"light"'))
  await visit(page)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await button(page, 'Light mode').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(button(page, 'Dark mode')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('era inspector, complete and partial bars, first-name transactions and exact CSV export', async ({
  page,
}) => {
  await visit(page)
  await expect(page.getByRole('progressbar', { name: 'Current unlock era' })).toHaveAttribute(
    'aria-valuemax',
    '17500',
  )
  await expect(page.locator('.summary-leader').first()).toContainText('95,522')
  await page.getByRole('link', { name: 'Explore all 12 eras' }).click()
  await expect(page.locator('.path-track button')).toHaveCount(12)
  await expect(page.locator('.era-detail')).toContainText('4-letter era')
  await page.locator('.era-bar[data-length="12"]').click()
  await expect(page.locator('.era-detail')).toContainText('95,428,956,661,682,176')
  await expect(page.locator('.quarter-chart')).toContainText('70,077')
  await expect(page.locator('.era-z')).toContainText('327,191 sats')
  await expect(page.locator('.era-z a')).toHaveAttribute('href', /mempool.space\/tx\/[a-f0-9]{64}/)
  await button(page, 'First 144 blocks').click()
  await expect(page.locator('button.era-bar').nth(1)).toHaveAttribute('data-length', '4')
  await expect(page.locator('button.era-bar').nth(1)).toContainText('637')
  await button(page, 'Highest first').click()
  await expect(page.locator('button.era-bar').nth(1)).toHaveAttribute('data-length', '11')
  await button(page, 'First name fee').click()
  await expect(page.locator('.era-bar[data-length="4"]')).toContainText('1,580')
  await page.locator('.path-track button').last().click()
  await expect(page.locator('.era-detail')).toContainText('1-letter era')
  await expect(page.locator('.era-limits')).toContainText('#1,033,173')
  await page.locator('.era-limits button').first().click()
  await expect(page.getByRole('dialog')).toContainText('1,033,173')
  await button(page, 'Close').click()
  await expect(page).toHaveURL(/#eras\/1$/)
  await expect(page.locator('.era-detail')).toContainText('1-letter era')
  const rows = (await download(page, 'Export CSV')).split('\r\n')
  expect(rows).toHaveLength(13)
  expect(rows[1].split(',').slice(6, 12)).toEqual([
    '95428956661682176',
    '95428956661682176',
    '17500',
    '95522',
    '3340',
    '327191',
  ])
  expect(rows[12].split(',')[9]).toBe('')
})

test('upcoming picks reveal reasons on phones and link to details, watchlist and the full ranking', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await visit(page)
  const preview = page.getByRole('region', { name: 'Upcoming picks' })
  const navTop = await page.locator('nav').evaluate((el) => el.getBoundingClientRect().top)
  expect(await preview.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(navTop)
  const tickers = preview.locator('b')
  await expect(tickers).toHaveCount(3)
  const names = await tickers.allTextContents()
  for (const name of names) expect(unlockHeight(name)).toBeGreaterThan(height)
  const reasons = preview.locator('p:visible')
  await expect(reasons).toHaveCount(0)
  await button(page, 'Why these picks?').click()
  await expect(reasons).toHaveCount(3)
  await button(page, 'Hide reasons').click()
  await expect(reasons).toHaveCount(0)
  const first = names[0]
  await preview.getByRole('button', { name: 'Watch ' + first, exact: true }).click()
  await preview.getByRole('button', { name: new RegExp('^' + first) }).click()
  await expect(page.getByRole('dialog')).toContainText('Watching')
  await button(page, 'Close').click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(reasons).toHaveCount(3)
  await expect(preview.locator('.preview-reasons')).toBeHidden()
  await preview.getByRole('link', { name: 'All picks' }).click()
  await expect(page.locator('.pick-feature')).toHaveAttribute('data-name', first)
  await expect(page.locator('.pick-feature .save')).toHaveAttribute('aria-pressed', 'true')
})

test('Picks switch windows, save, sort, filter, inspect evidence and recover context on close', async ({
  page,
}) => {
  await visit(page, 'picks')
  await expect(page.locator('.pick-windows button')).toHaveCount(4)
  const feature = page.locator('.pick-feature')
  await expect(page.getByText('What got etched?')).toBeVisible()
  await page.locator('.signal-chart summary').click()
  await expect(page.locator('.signal-chart details')).toContainText('143 more')
  await page.locator('.pick-windows button').nth(1).click()
  await expect(page).toHaveURL(/#picks\/7d$/)
  const name = await feature.getAttribute('data-name')
  expect(unlockHeight(name!)).toBeGreaterThan(height)
  expect(unlockHeight(name!)).toBeLessThanOrEqual(height + 1008)
  await feature.locator('.save').click()
  await expect(page.locator('.discovery-row').first().locator('.save')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByLabel('Sort picks').selectOption('Next unlock')
  const heights = (
    await page.locator('.discovery-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-name')!))
  ).map(unlockHeight)
  expect(heights).toEqual([...heights].sort((a, b) => a - b))
  await page.getByLabel('Filter picks by signal').selectOption('Patterns')
  await expect(page.locator('.pick-reason small').first()).toHaveText('Patterns')
  await button(page, 'View ticker').click()
  await expect(page.getByRole('dialog')).toContainText(name!)
  await button(page, 'Close').click()
  await expect(page).toHaveURL(/#picks\/7d$/)
  await expect(page.getByLabel('Filter picks by signal')).toHaveValue('Patterns')
  await page.locator('.pick-windows button').last().click()
  await expect(page.locator('.picks-info')).toContainText('1,049,999')
  await button(page, 'Show 10 more').click()
  await expect(page.locator('.discovery-row')).toHaveCount(20)
  await page.reload()
  await expect(page.locator('.pick-windows button').last()).toHaveAttribute('aria-pressed', 'true')
})

test('Eras and Picks remain operable on a narrow screen, including the largest denominators', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 735 })
  await visit(page, 'eras/12')
  const noOverflow = async () => {
    expect(
      await page.evaluate(() => [
        document.body.scrollWidth,
        ...[
          ...document.querySelectorAll(
            '.era-limits button,.preview-cards,.nav a,.pick-windows button,.era-bar,.era-records button,.era-z,.pick-reason,.pick-feature,.relatives button',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      ]),
    ).toEqual([320])
  }
  await noOverflow()
  await page.locator('.era-bar[data-length="8"]').click()
  await expect(page.locator('.era-detail')).toContainText('27,427')
  await expect(page.locator('.era-detail h2')).toBeInViewport()
  await noOverflow()
  await page.getByRole('link', { name: 'Picks', exact: true }).click()
  for (const choice of await page.locator('.pick-windows button').all()) {
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
    await noOverflow()
  }
})

async function stubXkcd(page: Page, burned = 0) {
  const e = chain.etches.find((etch) => etch.name === 'XKCD')!
  await page.route('https://**/rune/XKCD', (r) =>
    r.fulfill({
      json: {
        id: e.id,
        mintable: true,
        entry: {
          spaced_rune: e.name,
          block: 981758,
          number: e.number,
          timestamp: e.time,
          etching: e.tx,
          divisibility: 2,
          symbol: '🎨',
          premine: 63000000,
          burned,
          mints: 50,
          terms: { amount: 21000, cap: 97000, height: [981758, 1000000], offset: [null, 1000] },
        },
      },
    }),
  )
}

async function stubQuotes(page: Page) {
  await page.route('https://**/v1/prices', (r) => r.fulfill({ json: { time: chain.checked, USD: 80000 } }))
  await page.route('https://**/historical-price?**', (r) => {
    const url = new URL(r.request().url())
    return r.fulfill({ json: { prices: [{ time: Number(url.searchParams.get('timestamp')), USD: 50000 }] } })
  })
}

test('fee hints compare historical and current USD, preserve transaction links and support Escape', async ({
  page,
}) => {
  await stubQuotes(page)
  await visit(page)
  const tip = page.getByRole('tooltip')
  const first = page.locator('.rank').first()
  const amount = first.locator('.fee-amount')
  await amount.hover()
  await expect(tip).toContainText('When etched')
  await expect(tip).toContainText('Today')
  await expect(tip).toContainText('per BTC')
  await expect(first.getByRole('link')).toHaveAttribute(
    'href',
    /^https:\/\/mempool\.space\/tx\/[a-f0-9]{64}$/,
  )
  await amount.click()
  const next = page.locator('.rank').nth(1)
  await next.locator('.fee-amount').hover()
  await expect(next.getByRole('tooltip')).toContainText('per BTC')
  await expect(tip).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await page.goto(url + '#calendar/rune/XMAS')
  const dialog = page.getByRole('dialog')
  await dialog.locator('.fee-amount').focus()
  await expect(tip).toContainText('$120.10')
  await expect(tip).toContainText('$192.16')
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await button(page, 'Close').click()
  await page.getByRole('link', { name: 'Etches', exact: true }).click()
  await page.locator('.summary-fee').first().hover()
  await expect(tip).toContainText('Today')
  await expect(tip).not.toContainText('When etched')
  await page.locator('.table-row .fee-amount').first().hover()
  await expect(tip).toContainText('When etched')
  await page.getByRole('link', { name: 'Eras', exact: true }).click()
  await button(page, 'First name fee').click()
  await page.locator('button.era-bar').first().hover()
  await expect(tip).toContainText('When etched')
})

test.describe('touch fee details', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 600 } })
  test('tap shows missing USD explicitly, stays on the site and closes on outside tap', async ({ page }) => {
    await visit(page)
    const trigger = page.locator('.rank .fee-amount').first()
    await trigger.tap()
    const tip = page.getByRole('tooltip')
    await expect(tip).toContainText('Unavailable')
    await expect(tip).not.toContainText('$')
    const box = await tip.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(320)
    await expect(page).toHaveURL(/#calendar$/)
    expect(page.context().pages()).toHaveLength(1)
    await page.locator('.rank-id').first().tap()
    await expect(tip).toHaveCount(0)
  })
})

test('an etched ticker opens with exact tokenomics, remaining allocation, burns and mint dates', async ({
  page,
}) => {
  await stubXkcd(page, 505)
  await visit(page, 'calendar/rune/XKCD')
  const region = page.getByRole('region', { name: 'Tokenomics' })
  await expect(region).toContainText('Open mint')
  await expect(region).toContainText('640,494.95')
  await expect(region).toContainText('21,000,000')
  await expect(region).toContainText('5.05 burned')
  await expect(region).toContainText('50 / 97,000 mints · 210 each')
  await expect(region.locator('.supply-key b').first()).toHaveText('3%')
  await region.locator('summary').click()
  await expect(region).toContainText('640,500')
  await expect(region).toContainText('#982,758')
  await expect(region).toContainText('Decimal places')
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(page.locator('dialog')).toBeVisible()
  expect(await page.locator('dialog').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1)
})

test('an unavailable index keeps the cached premine but never claims a circulating supply', async ({
  page,
}) => {
  await visit(page, 'calendar/rune/XKCD')
  const region = page.getByRole('region', { name: 'Tokenomics' })
  await expect(region).toContainText('630,000')
  await expect(region).not.toContainText('Circulating')
  await expect(page.getByRole('dialog')).toContainText('Showing the saved etch')
  await stubXkcd(page)
  await button(page, 'Retry').click()
  await expect(region).toContainText('21,000,000')
  await expect(region).toContainText('Circulating')
  await button(page, 'Close').click()
  await visit(page, 'calendar/rune/BTC')
  await expect(page.locator('.tokenomics')).toHaveCount(0)
  await page.getByRole('link', { name: 'How to etch a Rune' }).click()
  await expect(page.locator('.guide')).toBeVisible()
})

test('the etching guide models supply, checks names and preserves edits across ticker detail', async ({
  page,
}) => {
  await stubXkcd(page)
  await visit(page)
  await page.getByRole('link', { name: 'How to etch', exact: true }).click()
  await expect(page).toHaveURL(/#etching$/)
  await expect(page).toHaveTitle('How to etch a Bitcoin Rune | RuneCal')
  await expect(page.locator('.guide-steps h2')).toHaveCount(5)
  await expect(page.locator('.confirm-blocks svg')).toHaveCount(6)
  await expect(page.locator('.confirmation-labels')).toContainText((height + 6).toLocaleString('en-US'))
  const total = page.locator('.plan-max strong')
  await expect(total).toHaveText('21,000,000')
  await page.getByLabel('Premine', { exact: true }).fill('1.23')
  await page.getByLabel('Units per mint', { exact: true }).fill('0.125')
  const cap = page.getByLabel('Mint cap', { exact: true })
  await cap.fill('1.5')
  await expect(page.locator('#plan-error')).toContainText('whole number')
  await cap.fill('4')
  await expect(total).toHaveText('1.73')
  await page.locator('.guide-example').click()
  await expect(page.locator('.tokenomics')).toContainText('21,000,000')
  await button(page, 'Close').click()
  await expect(total).toHaveText('1.73')
  await button(page, 'Reset to XKCD').click()
  await expect(total).toHaveText('21,000,000')
  await button(page, 'Check a ticker').click()
  await expect(page.getByRole('combobox', { name: 'Ticker name' })).toBeFocused()
  await button(page, 'Close').click()
  await page.getByRole('link', { name: 'Back to calendar' }).click()
  await expect(page.locator('.hero')).toBeVisible()
})
