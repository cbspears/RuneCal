# RuneCal

A live calendar for short Bitcoin Rune names. See which tickers unlocked yesterday, what is dropping today and what to watch tomorrow. Explore the full four-letter map, compare etching fees and inspect UniSat listings.

**[Open RuneCal](https://runecal.com/)** · [Ticker map](https://runecal.com/#map) · [Etches](https://runecal.com/#etches) · [Market](https://runecal.com/#market)

[![A sample of RuneCal's daily timeline, block browser and top ten confirmed fees](./docs/calendar.png)](https://runecal.com/)

## Start with a name

- Press **/** or **Ctrl/⌘ K** and try [XMAS](https://runecal.com/#calendar/rune/XMAS), [ZZZZ](https://runecal.com/#calendar/rune/ZZZZ) or [BTC](https://runecal.com/#calendar/rune/BTC). Optional spacers like `•` and `.` resolve to the same name.
- Pick an hour to move to its blocks. Drag across the chart to preview an interval, or use the arrow keys. Solid bars use header times and stripes show forecasts. **Highlights** filters thousands of names down to words, patterns, watched tickers and confirmed etches.
- Select a square on the map to narrow 456,976 names to a single prefix. Zoom for labeled squares, scroll in both directions or use the arrow keys. Switch to **Words** to see where short dictionary entries cluster.
- Save names locally, copy a ticker link, export filtered rows as CSV or download a future unlock as a calendar event. Calendar files capture an estimate at export time and cannot update themselves.
- Moving to another browser or domain? On the original site, open **Watchlist → Transfer** and export your tickers. On the new site, choose the same menu, select the text file and review the names before adding them. The import runs locally, ignores duplicates and keeps existing tickers.
- Compare fees over 24 hours, seven days or the full tracked period. Click a chart interval to focus the table and export on that period.
- Open **Listings** on an etched Rune to see up to eight low-priced fixed offers on UniSat. Check the Rune ID, quantities, fees and current orders on UniSat before trading.

## What the numbers mean

**Eligibility** follows the integer formula in [ord's Rune implementation](https://github.com/ordinals/ord/blob/master/crates/ordinals/src/rune.rs). The mainnet calendar starts at block 980,000. The unlock block is deterministic. Each future block is estimated at ten minutes from the current observation. Day boundaries follow UTC or local time, including daylight saving changes. An unlocked name may already have a pending or confirmed etch.

**Fee rankings** include user-chosen names etched since block 980,000, including names longer than four letters. Fees are the full confirmed etching transaction fee, in satoshis. Separate commitments and mint transactions are excluded. The fee rate uses the transaction's virtual size. Outstanding lookups are excluded from fee statistics. The calendar's Etched filter groups by the day a name unlocked. The Etches page groups by the transaction's block timestamp.

**Market data** comes from [UniSat's read-only Runes queries](https://docs.unisat.io/developer-support/open-api-documentation/api-for-bitcoin/unisat-marketplace/runes-marketplace). Activity covers UniSat's one-day volume, with price in sats per unit. Newly etched Runes can have zero listings. Listings may change before the next refresh. Transactions take place on UniSat and transfer units of an existing Rune. A ticker stays attached to its original etch. See the [protocol handbook](https://docs.ordinals.com/runes.html) and [UniSat trading guide](https://docs.unisat.io/misc/knowledge-base/runes/how-to-trade-runes).

**Visual identifiers** are deterministic patterns derived locally from each name. They carry no verification or affiliation.

## Live updates and failure handling

1. A checked-in mainnet snapshot makes the calendar immediately usable. On Vercel, `GET /api/chain` supplies a more recent snapshot from a shared, on-demand cache.
2. The browser follows [mempool.space](https://mempool.space/docs/api/websocket) for block announcements, checks HTTP every 30 seconds and can fall back to [Blockstream](https://blockstream.info/). It checks linked headers across gaps. A conflicting tip invalidates affected data and triggers a rebuild.
3. The Rune index comes from the public [ord server](https://charlie.ordinals.net/status) with [UniSat's public ord server](https://ordinals.unisat.io/status) as a fallback. RuneCal retries a lagging index every five seconds. It checks the tip hash, record sequence and block times before reporting sync. Fee lookups run separately.
4. `GET /api/rune?ticker=XMAS` returns the individual record. `GET /api/market` returns aggregate activity and `GET /api/market?ticker=XMAS` returns a compact order book. For market requests use the exact spaced name from ord. The app displays provider timestamps and distinguishes an outage from an empty book. A short rate limit triggers one retry. If the update fails, the server can return the last result for up to 15 minutes with a stale flag.

Open **Data sources** in the footer to see the Bitcoin height, Rune index lag, last check, stream status and fee coverage. Indexing, CDN caches, traffic and upstream limits can affect freshness. The fallback snapshot only represents its stated observation time.

## Run locally

Use Node.js 24 and npm. No credentials are required.

```sh
npm ci
npm run dev
```

Run the complete suite with a locally installed Chrome or install Playwright's Chromium first.

```sh
npx playwright install chromium
npm run check
```

The checks include exhaustive unlock coverage of all 475,254 names with one to four letters, protocol boundaries, chain reorganization, stale index pages, large integer handling, browser navigation, downloads, simulated outages, ten viewport widths and automated accessibility checks in both themes.

| Command                        | Purpose                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                | Type-check and build a portable single-file calendar in `dist/index.html`.                                                             |
| `npm test`                     | Run deterministic protocol and data tests.                                                                                             |
| `npm run test:e2e`             | Run Chromium tests against a completed portable build.                                                                                 |
| `npm run snapshot`             | Incrementally refresh `data/mainnet.json` and verify pending fees before replacing it.                                                 |
| `npm run snapshot -- --rescan` | Rescan tracked ord pages and reuse previously verified transaction fees.                                                               |
| `npm run test:deployed`        | Validate the hosted page, assets and public data endpoints. Use `npm run test:deployed -- https://example.org` for another deployment. |
| `npm run verify:live`          | Observe a new block and measure the time until ord catches up. This can take several minutes.                                          |
| `npm run format:check`         | Check formatting with Prettier.                                                                                                        |

## Hosting

Deploy the project root with Vercel. Its build sets `VERCEL=1`, separates static assets for caching and serves the three read-only functions in `api/`. The shared cache refreshes on visits. Refresh the embedded snapshot before a release or after long inactive periods to reduce catch-up work. The production site uses `https://runecal.com/` as its canonical address. The www host permanently redirects to it. The previous addresses still serve the app so visitors can transfer saved names. For another domain, update the canonical, social and structured data URLs in `index.html`, the public sitemap and robots file, calendar event IDs and deployment tests.

All configuration is optional. A server-side `UNISAT_API_KEY` can raise [public query limits](https://docs.unisat.io/developer-support/plans). `ORD_URL` and `ESPLORA_URL` override the corresponding public sources for Node scripts and server functions. The browser continues to use public data providers. Keep credentials in server environment settings. Never prefix secrets with `VITE_`.

## Privacy and credits

The watchlist, theme, time zone and recent chain snapshot stay in browser storage. RuneCal has no account, wallet connection or analytics SDK. Opening a ticker or its listings can send its name to the host and data providers. Live connections expose normal network information to those providers. The public snapshot contains chain records and transaction IDs.

The dictionary subset is credited in [data/NOTICE](./data/NOTICE). See [third-party notices](./public/licenses.txt) for the bundled fonts, React and Lucide, and [artwork notes](./assets/ARTWORK.md) for the header illustration.
