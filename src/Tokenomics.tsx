import { ChevronDown, ChartPie } from 'lucide-react'
import { formatUnits } from '../shared/runes'
import { mintState, portion, shareLabel } from '../shared/supply'
import type { Etch, RuneInfo } from '../shared/types'

export function SupplyBar({
  premine,
  minted,
  maximum,
}: {
  premine: bigint
  minted: bigint
  maximum: bigint
}) {
  if (!maximum) return null
  const parts = [
    { key: 'premine', label: 'Premine', value: premine },
    { key: 'minted', label: 'Minted', value: minted },
    { key: 'unissued', label: 'Unissued', value: maximum - premine - minted },
  ]
  return (
    <div className="supply-bar">
      <div className="supply-track" aria-hidden="true">
        {parts.map((p) => (
          <i key={p.key} className={p.key} style={{ width: portion(p.value, maximum) + '%' }} />
        ))}
      </div>
      <div className="supply-key">
        {parts.map((p) => (
          <span key={p.key}>
            <span>
              <i className={p.key} />
              {p.label}
            </span>
            <b>{shareLabel(p.value, maximum)}</b>
          </span>
        ))}
      </div>
    </div>
  )
}

function Figure({ label, value, symbol }: { label: string; value: string; symbol?: string | null }) {
  return (
    <div>
      <span>
        {label} {symbol && <bdi>{symbol}</bdi>}
      </span>
      <strong className={value.length > 13 ? 'long-value' : undefined}>{value}</strong>
    </div>
  )
}

const count = (v: string) => BigInt(v).toLocaleString('en-US')

export function Tokenomics({ info, etch, tip }: { info?: RuneInfo | null; etch: Etch; tip: number }) {
  const units = (v: string | bigint) => formatUnits(String(v), etch.divisibility)
  const title = (
    <h3 id="supply-title">
      <ChartPie size={17} className="accent" />
      Tokenomics
    </h3>
  )
  if (!info)
    return (
      <section className="tokenomics partial-supply" aria-labelledby="supply-title">
        <div className="token-heading">
          {title}
          <span className="tag">Etch record</span>
        </div>
        <div className="supply-figures">
          <Figure label="Premine" value={units(etch.premine)} />
          <Figure label="Decimal places" value={String(etch.divisibility)} />
        </div>
      </section>
    )
  const { terms, mints, burned, issued, maxSupply, symbol } = info
  const premine = BigInt(etch.premine)
  const minted = BigInt(issued) - premine
  const circulating = BigInt(issued) - BigInt(burned)
  const max = BigInt(maxSupply)
  const state = mintState(info, tip)
  const protocolLimit = max === (1n << 128n) - 1n && etch.divisibility === 0
  return (
    <section className="tokenomics" aria-labelledby="supply-title">
      <div className="token-heading">
        {title}
        <span className={'tag ' + (info.mintable ? 'ready' : state === 'Scheduled' ? 'later' : 'violet')}>
          {state}
        </span>
      </div>
      <div className="supply-figures">
        <Figure label="Circulating" value={units(circulating)} symbol={symbol} />
        <Figure label="Max supply" value={protocolLimit ? '2¹²⁸ − 1' : units(max)} />
      </div>
      <SupplyBar premine={premine} minted={minted} maximum={max} />
      {burned !== '0' && <div className="burned-units">{units(burned)} burned</div>}
      <details className="supply-details">
        <summary>
          <span>
            {terms && !protocolLimit && count(terms.cap).length < 15 && units(terms.amount).length < 13
              ? count(mints) + ' / ' + count(terms.cap) + ' mints · ' + units(terms.amount) + ' each'
              : terms
                ? 'Mint and supply details'
                : 'Supply details'}
          </span>
          <ChevronDown size={15} />
        </summary>
        <dl>
          <dt>Premine</dt>
          <dd>{units(etch.premine)}</dd>
          <dt>Minted units</dt>
          <dd>{units(minted)}</dd>
          <dt>Total issued</dt>
          <dd>{units(issued)}</dd>
          <dt>Burned</dt>
          <dd>{units(burned)}</dd>
          <dt>Max supply</dt>
          <dd>{units(max)}</dd>
          <dt>Decimal places</dt>
          <dd>{etch.divisibility}</dd>
          {terms && (
            <>
              <dt>Units per mint</dt>
              <dd>{units(terms.amount)}</dd>
              <dt>Mint count</dt>
              <dd>{count(mints)}</dd>
              <dt>Mint cap</dt>
              <dd>{count(terms.cap)}</dd>
              {terms.start !== null && (
                <>
                  <dt>First mint block</dt>
                  <dd>#{count(terms.start)}</dd>
                </>
              )}
              {terms.end !== null && (
                <>
                  <dt>Closes before</dt>
                  <dd>#{count(terms.end)}</dd>
                </>
              )}
            </>
          )}
        </dl>
        <p>
          Circulating supply is issued units minus burns.{' '}
          {terms
            ? 'Max supply assumes every mint is used. A closing block can leave some units unissued. Mint status comes from ord for the next block.'
            : 'This Rune has no public mint. The premine is its entire issuance.'}
        </p>
      </details>
    </section>
  )
}
