# RuneCal

A live calendar for short Bitcoin Rune names. See which tickers unlocked yesterday, what is dropping today and what to watch tomorrow. Find memorable names, compare all twelve unlock eras, explore the four-letter map and inspect UniSat listings. The site starts in dark mode and remembers your theme choice on this device.

**[Open RuneCal](https://runecal.com/)** · [Upcoming picks](https://runecal.com/#picks) · [Unlock eras](https://runecal.com/#eras) · [Ticker map](https://runecal.com/#map) · [Etches](https://runecal.com/#etches) · [Market](https://runecal.com/#market) · [How to etch](https://runecal.com/etching)

[![RuneCal's upcoming picks above the daily timeline, block browser and top etches](./docs/calendar.png)](https://runecal.com/)

## Start with a name

- Press **/** or **Ctrl/⌘ K** and try [XMAS](https://runecal.com/rune/XMAS), [ZZZZ](https://runecal.com/rune/ZZZZ) or [BTC](https://runecal.com/rune/BTC). Optional spacers like `•` and `.` resolve to the same name.
- Select **Share** on a ticker to copy its link. Paste it into a post or message and apps that support previews can fetch the card automatically. The image is also available through **Save PNG**. Old links with the name after a hash still open the ticker, but use the new link for an individual preview.
- Pick an hour to move to its blocks. Drag across the chart to preview an interval, or use the arrow keys. Solid bars use header times and stripes show forecasts. **Highlights** filters thousands of names down to editorial picks, words, patterns, watched tickers and confirmed etches.
- Select a square on the map to narrow 456,976 names to a single prefix. Zoom for labeled squares, scroll in both directions or use the arrow keys. Switch to **Words** to see where short dictionary entries cluster.
- Save names locally, copy a ticker link, export filtered rows as CSV or download a future unlock as a calendar event. Calendar files capture an estimate at export time and cannot update themselves.
- Moving to another browser or domain? On the original site, open **Watchlist → Transfer** and export your tickers. On the new site, choose the same menu, select the text file and review the names before adding them. The import runs locally, ignores duplicates and keeps existing tickers.
- Compare fees over 24 hours, seven days or the full tracked period. Click a chart interval to focus the table and export on that period.
- Hover, focus or tap an underlined fee to compare its estimated dollar value at confirmation and today. The arrow beside the amount opens the Bitcoin transaction.
- Select an etched ticker like [XKCD](https://runecal.com/rune/XKCD) for its **Tokenomics** snapshot. Expand the supply breakdown for exact quantities, burns, decimal places, mint terms and any opening or closing blocks.
- Open **Listings** on an etched Rune to see up to eight low-priced fixed offers on UniSat. Check the Rune ID, quantities, fees and current orders on UniSat before trading.

## Learn how to etch

[How to etch a Rune](https://runecal.com/etching) walks through choosing a name, setting supply rules, reviewing costs, waiting for the commitment and verifying the result. The calculator starts with XKCD's terms. A premine of 630,000 plus 97,000 possible mints of 210 gives a maximum of 21 million units. Edit the inputs to try a different supply. Calculator inputs stay on your device. RuneCal cannot sign or broadcast transactions.

[![The five-step etching guide with an interactive supply calculator](./docs/etching.png)](https://runecal.com/etching)

## Discover upcoming names

Below the calendar header, **Upcoming picks** shows up to three names from the nearest window with picks. Tap a name for its unlock details or use the star to watch it. On phones, tap **Why these picks?** to see the reasons.

[Picks](https://runecal.com/#picks) covers the [next 24 hours](https://runecal.com/#picks/24h), [seven days](https://runecal.com/#picks/7d), [30 days](https://runecal.com/#picks/30d) and [the run-up to the halving](https://runecal.com/#picks/halving). Windows start after the latest observed block and use 144, 1,008 or 4,320 blocks, capped at the final unlock. The shortlist drops names as they unlock. Switch between editorial rank and unlock order, or filter by the main reason for inclusion.

Each ranking starts with [editorial notes](./shared/pick-notes.ts) or a rule for short names, dictionary matches or letter patterns. Small bonuses reflect overlapping words, prior appearances as a separate word in longer spaced names and [previous etches with related endings](./shared/picks.ts). The weights express a judgment about attention. RuneCal does not monitor social posts or predict prices. A ticker match carries no affiliation.

**What got etched?** includes only four-letter names with 144 indexed blocks of follow-up, counting the unlock block as the first. Each name can count once per matching group. Categories can overlap. Small samples are marked. The chart describes historical patterns and does not measure past performance of the editorial ranking.

[![Upcoming picks, the featured ticker and historical etching rates](./docs/picks.png)](https://runecal.com/#picks)

## Explore the history

[Eras](https://runecal.com/#eras) shows progress through 210,000 blocks, split into 12 intervals of 17,500 blocks. Select a length to see its exact name counts, boundary tickers and four 4,375-block quarters. An era starts at its scheduled block. Some early blocks of the one- and two-letter eras unlock no names. Dates marked with a tilde are estimates.

The rankings count **all** etches in each interval, including longer and auto-assigned names. Rune number zero is a protocol entry and is excluded. The first 144 blocks give each era the same opening window. The first-name fee compares one transaction per length, for the highest all-Z name. Complete fee rankings for user-chosen names begin at block 980,000.

The [historical ledger](./data/eras.json) and [opening samples](./data/openings.json) record the first numbered Rune on or after each boundary and its immediate predecessor. Subtracting the first Rune numbers at successive boundaries gives the etch count between them. The live reader records new boundaries as it scans. **Export CSV** includes raw integer counts and the heights used. Large counts may exceed spreadsheet precision, so import the name totals as text to preserve all digits.

[![The eight-letter era and the ranking of historical etches](./docs/eras.png)](https://runecal.com/#eras/8)

## What the numbers mean

**Eligibility** follows the integer formula in [ord's Rune implementation](https://github.com/ordinals/ord/blob/master/crates/ordinals/src/rune.rs). The mainnet calendar starts at block 980,000. The unlock block is deterministic. Each future block is estimated at ten minutes from the current observation. Day boundaries follow UTC or local time, including daylight saving changes. An unlocked name may already have a pending or confirmed etch.

**Fee rankings** include user-chosen names etched since block 980,000, including names longer than four letters. Fees are the full confirmed etching transaction fee, in satoshis. Separate commitments and mint transactions are excluded. The fee rate uses the transaction's virtual size. Outstanding lookups are excluded from fee statistics. The calendar's Etched filter groups by the day a name unlocked. The Etches page groups by the transaction's block timestamp.

**Dollar estimates** multiply the fee in sats by BTC/USD and divide by 100 million. Individual etches use an hourly [mempool.space](https://mempool.space/) quote near the block time and a separate current quote. Summary statistics and chart intervals use the current quote only. If a price is unavailable, the fee remains visible in sats. Price requests send no ticker or transaction ID.

**Tokenomics** uses the public ord record. Issued units equal the premine plus completed mints times units per mint. Circulating units subtract burns. The maximum assumes the full mint cap is used, even if a mint window closes early. The progress bar divides that maximum into premine, minted and unissued units. RuneCal reports burns separately. A start block is inclusive and an end block is exclusive. If the index is unavailable, a saved etch can still supply the premine and decimal places.

**Market data** comes from [UniSat's read-only Runes queries](https://docs.unisat.io/developer-support/open-api-documentation/api-for-bitcoin/unisat-marketplace/runes-marketplace). Activity covers UniSat's one-day volume, with price in sats per unit. Newly etched Runes can have zero listings. Listings may change before the next refresh. Transactions take place on UniSat and transfer units of an existing Rune. A ticker stays attached to its original etch. See the [protocol handbook](https://docs.ordinals.com/runes.html) and [UniSat trading guide](https://docs.unisat.io/misc/knowledge-base/runes/how-to-trade-runes).

**Visual identifiers** are deterministic patterns derived locally from each name. They carry no verification or affiliation.

## Live updates and failure handling

1. A checked-in mainnet snapshot makes the calendar immediately usable. On Vercel, `GET /api/chain` supplies a more recent snapshot from a shared, on-demand cache.
2. The browser follows [mempool.space](https://mempool.space/docs/api/websocket) for block announcements, checks HTTP every 30 seconds and can fall back to [Blockstream](https://blockstream.info/). It checks linked headers across gaps. A conflicting tip invalidates affected data and triggers a rebuild.
3. The Rune index comes from the public [ord server](https://charlie.ordinals.net/status) with [UniSat's public ord server](https://ordinals.unisat.io/status) as a fallback. RuneCal retries a lagging index every five seconds. It checks the tip hash, record sequence and block times before reporting sync. Fee lookups run separately.
4. [`GET /api/rune?ticker=XKCD`](https://runecal.com/api/rune?ticker=XKCD) returns the individual record, including mint terms when present. Quantities such as `issued`, `maxSupply` and `burned` are base-unit integer strings. Use `divisibility` to place the decimal point. Mint counts and caps are whole counts.
5. `GET /api/market` returns aggregate activity and `GET /api/market?ticker=XMAS` returns a compact order book. For market requests use the exact spaced name from ord. The app displays provider timestamps and distinguishes an outage from an empty book. A short rate limit triggers one retry. If the update fails, the server can return the last result for up to 15 minutes with a stale flag.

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

The checks include era and observation-window boundaries, social metadata and card rendering, exhaustive unlock coverage of all 475,254 names with one to four letters, protocol boundaries, chain reorganization, stale index pages, large integer handling, browser navigation, downloads, simulated outages, 13 viewport widths and automated accessibility checks in both themes.

| Command                        | Purpose                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                | Type-check and build a portable single-file calendar in `dist/index.html`.                                                                |
| `npm test`                     | Run deterministic protocol and data tests.                                                                                                |
| `npm run test:e2e`             | Run Chromium tests against a completed portable build.                                                                                    |
| `npm run snapshot`             | Incrementally refresh `data/mainnet.json` and verify pending fees before replacing it.                                                    |
| `npm run snapshot:eras`        | Reproduce the historical quarter boundaries, opening counts and first-name transactions. This throttled process can take several minutes. |
| `npm run snapshot -- --rescan` | Rescan tracked ord pages and reuse previously verified transaction fees.                                                                  |
| `npm run test:deployed`        | Validate the hosted page, assets and public data endpoints. Use `npm run test:deployed -- https://example.org` for another deployment.    |
| `npm run verify:live`          | Observe a new block and measure the time until ord catches up. This can take several minutes.                                             |
| `npm run format:check`         | Check formatting with Prettier.                                                                                                           |

## Hosting

Deploy the project root with Vercel. Its build sets `VERCEL=1`, separates static assets for caching and serves the read-only functions in `api/`. The shared cache refreshes on visits. Refresh the embedded snapshot before a release or after long inactive periods to reduce catch-up work. The production site uses `https://runecal.com/` as its canonical address. The www host permanently redirects to it. The previous addresses still serve the app so visitors can transfer saved names. For another domain, update the canonical, social and structured data URLs in `index.html`, the public sitemap and robots file, the shared link helper, calendar event IDs and deployment tests.

The server renders each ticker page with Open Graph and X metadata before JavaScript runs. [BTC](https://runecal.com/rune/BTC) and [XMAS](https://runecal.com/rune/XMAS) have distinct 1,200 × 630 PNGs. Preview artwork uses the same deterministic glyph as the app. Cards show the fixed unlock height and a confirmed Rune ID when known. Unfurlers may cache an earlier card. The portable build uses hash routes internally and shares canonical public links.

All configuration is optional. A server-side `UNISAT_API_KEY` can raise [public query limits](https://docs.unisat.io/developer-support/plans). `ORD_URL` and `ESPLORA_URL` override the corresponding public sources for Node scripts and server functions. The browser continues to use public data providers. Keep credentials in server environment settings. Never prefix secrets with `VITE_`.

## Privacy and credits

The watchlist, theme, time zone and recent chain snapshot stay in browser storage. RuneCal has no account, wallet connection or analytics SDK. Opening a ticker or its listings can send its name to the host and data providers. Live connections expose normal network information to those providers. The public snapshot contains chain records and transaction IDs.

The dictionary subset is credited in [data/NOTICE](./data/NOTICE). See [third-party notices](./public/licenses.txt) for the bundled fonts, React and Lucide, and [artwork notes](./assets/ARTWORK.md) for the header illustration.
