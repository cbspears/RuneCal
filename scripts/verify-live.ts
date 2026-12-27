/** Observe one new mainnet block and the time it takes ord to catch up. */
import { readFile } from 'node:fs/promises'
import { followChain } from '../shared/feed.ts'
import { heightOf, type Chain } from '../shared/types.ts'
import { minimum, runeName } from '../shared/runes.ts'

const chain = JSON.parse(await readFile(process.argv[2] || 'data/mainnet.json', 'utf8')) as Chain
let start = 0
let firstSeen = 0
let lastReport = ''
const monitor = followChain(chain, (data) => {
  const tip = heightOf(data.chain)
  const report = [
    tip,
    data.chain.indexed,
    data.streaming ? 'stream' : 'poll',
    data.online ? 'connected' : 'cached',
  ].join(' ')
  if (report !== lastReport)
    console.log(new Date().toISOString(), report, 'next minimum', runeName(minimum(tip + 1)))
  lastReport = report
  if (!data.online) return
  if (!start && data.streaming) start = tip
  if (start && tip > start) {
    firstSeen ||= Date.now()
    if (data.chain.indexed >= tip) {
      console.log('Observed new block and ord confirmation. Elapsed ms:', Date.now() - firstSeen)
      monitor.stop()
    }
  }
})
