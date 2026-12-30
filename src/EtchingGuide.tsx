import { useState } from 'react'
import { ArrowLeft, ArrowRight, Calculator, ChevronDown, RotateCcw, Search, ShieldCheck } from 'lucide-react'
import { site } from '../shared/links'
import { formatUnits } from '../shared/runes'
import { planSupply, type PlanInputs } from '../shared/supply'
import { heightOf } from '../shared/types'
import { pagePath, useApp } from './model'
import { CopyButton, Glyph, Out } from './ui'
import { fmt } from './utils'
import { SupplyBar } from './Tokenomics'

const sample: PlanInputs = { premine: '630,000', amount: '210', cap: '97,000' }
const inputs = [
  ['premine', 'Premine', 'Units created at etching'],
  ['amount', 'Units per mint', 'Amount each mint creates'],
  ['cap', 'Mint cap', 'Maximum number of mints'],
] as const

function SupplyCalculator() {
  const { open } = useApp()
  const [fields, setFields] = useState(sample)
  const plan = planSupply(fields)
  const changed = inputs.some(([key]) => fields[key] !== sample[key])
  return (
    <section className="panel guide-calculator" aria-labelledby="calculator-title">
      <div className="guide-heading">
        <h2 id="calculator-title">
          <Calculator size={19} className="accent" />
          Supply calculator
        </h2>
        <button onClick={() => setFields(sample)} disabled={!changed} aria-label="Reset to XKCD">
          <RotateCcw size={14} /> Reset
        </button>
      </div>
      <p>Try the terms of an existing Rune, then change any number.</p>
      <button className="guide-example" onClick={() => open('XKCD')}>
        <Glyph name="XKCD" size={30} />
        <b>XKCD</b>
        <span>
          View tokenomics <ArrowRight size={14} />
        </span>
      </button>
      {inputs.map(([key, label, hint]) => {
        const invalid = plan.field === key || plan.field === 'all'
        return (
          <label className="guide-field" key={key}>
            <span>
              {label}
              <small id={'hint-' + key}>{hint}</small>
            </span>
            <input
              aria-label={label}
              inputMode={key === 'cap' ? 'numeric' : 'decimal'}
              autoComplete="off"
              value={fields[key]}
              maxLength={90}
              aria-invalid={invalid}
              aria-describedby={invalid ? 'plan-error' : 'hint-' + key}
              onChange={(event) => setFields({ ...fields, [key]: event.target.value })}
            />
          </label>
        )
      })}
      <div className="plan-result" role="status">
        {plan.maximum === undefined ? (
          <p id="plan-error">{plan.error}</p>
        ) : (
          <>
            <div className="plan-max">
              <span>Max supply</span>
              <strong>{formatUnits(String(plan.maximum), plan.decimals)}</strong>
            </div>
            <SupplyBar premine={plan.premine} minted={0n} maximum={plan.maximum} />
            <p>
              {plan.maximum === 0n
                ? 'These settings create no units.'
                : plan.amount * plan.cap === 0n
                  ? 'No new units can be minted. All supply comes from the premine.'
                  : 'This chart shows the initial supply. Each mint moves units from unissued to minted.'}
            </p>
            {plan.decimals > 0 && (
              <p>
                Use at least {plan.decimals} decimal {plan.decimals === 1 ? 'place' : 'places'} for these
                amounts.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function Confirmations() {
  const { chain, online } = useApp()
  const first = heightOf(chain) + 1
  return (
    <figure className="confirmations">
      <div aria-hidden="true" className="confirm-blocks">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <svg key={n} viewBox="0 0 48 52" focusable="false">
            <path d="M24 2 45 13.5 24 25 3 13.5Z" fill="currentColor" />
            <path d="M3 13.5 24 25V50L3 38.5Z" fill="currentColor" opacity=".7" />
            <path d="M24 25 45 13.5V38.5L24 50Z" fill="currentColor" opacity=".46" />
            <path d="M3 13.5 24 25 45 13.5 M24 25V50" fill="none" stroke="var(--surface)" opacity=".45" />
            <text x="24" y="18" textAnchor="middle">
              {n}
            </text>
          </svg>
        ))}
      </div>
      <div className="confirmation-labels">
        <span>
          Commit<b>#{fmt(first)}</b>
        </span>
        <span>
          Earliest reveal<b>#{fmt(first + 5)}</b>
        </span>
      </div>
      <figcaption>
        {online ? 'If the commit confirms in the next block' : 'Using the saved block height as an example'},
        the reveal can qualify five blocks later if the name has unlocked. Block times vary.
      </figcaption>
    </figure>
  )
}

export function EtchingGuide() {
  const { show, open } = useApp()
  return (
    <article className="guide">
      <div className="guide-links">
        <a href={pagePath('Calendar')}>
          <ArrowLeft size={15} />
          Back to calendar
        </a>
        <CopyButton value={site + '/etching'} label="Copy guide link" what="guide link" />
      </div>
      <header className="guide-intro">
        <h1>How to etch a Rune</h1>
        <p>
          <strong>Etching</strong> creates a new token on Bitcoin and permanently sets its rules.{' '}
          <strong>Minting</strong> creates more units of an existing Rune when its rules allow it.
        </p>
      </header>
      <div className="guide-layout">
        <div className="panel guide-steps">
          <section>
            <h2>Check the name</h2>
            <p>
              Search for your ticker and check its unlock block. Names use 1–26 letters from A to Z. Spacers
              are decorative, so <b>XKCD</b> and <b>XK•CD</b> are the same name.
            </p>
            <p>
              An unlock makes a name eligible. The first valid etch in Bitcoin’s block and transaction order
              claims it. Someone else may already have a transaction pending.
            </p>
            <button className="button secondary small" onClick={() => show('search')}>
              <Search size={15} />
              Check a ticker
            </button>
          </section>
          <section>
            <h2>Choose the supply rules</h2>
            <p>
              Choose a symbol and how many decimal places units can have. A <strong>premine</strong> is the
              amount created at launch. For a fixed supply, put the full amount in the premine and leave out
              public mint terms.
            </p>
            <p>
              For a public mint, set the units per mint and the cap on mint transactions. You can also set
              opening and closing blocks. Unused mints expire at the closing block.
            </p>
            <div className="supply-formula">Max supply = premine + (units per mint × mint cap)</div>
          </section>
        </div>
        <aside>
          <SupplyCalculator />
          <section className="guide-safety">
            <h2>
              <ShieldCheck size={18} />
              Before you sign
            </h2>
            <p>
              Budget for both Bitcoin transaction fees and any service charge. RuneCal’s fee rankings cover
              the etch transaction alone. You can pay fees even if someone else gets the name.
            </p>
            <p>
              RuneCal is read-only. Never enter a seed phrase or private key on this site or an etching
              website.
            </p>
          </section>
        </aside>
        <div className="panel guide-steps">
          <section>
            <h2>Review the etching in your wallet</h2>
            <p>
              Start with a Runes-compatible Bitcoin wallet and enough BTC for fees. In UniSat, select Bitcoin
              mainnet and choose <strong>Etch</strong>, enter the name and terms, and check that the receiving
              address belongs to your wallet. Review the total cost before approving.
            </p>
            <div className="guide-actions">
              <Out href="https://unisat.io/runes/inscribe">Open UniSat</Out>
              <Out href="https://docs.unisat.io/misc/knowledge-base/runes/how-to-etch-runes">
                UniSat walkthrough
              </Out>
            </div>
            <details className="guide-ord">
              <summary>
                Using your own node with ord <ChevronDown size={15} />
              </summary>
              <p>
                Sync Bitcoin Core and the ord Rune index. In the ord batch file, set the etching name,
                divisibility, supply, premine and any mint terms. Check <code>ord wallet batch --help</code>{' '}
                and use its dry run to inspect the plan before broadcasting.
              </p>
              <div className="guide-actions">
                <Out href="https://docs.ordinals.com/guides/wallet.html">Wallet setup</Out>
                <Out href="https://docs.ordinals.com/guides/batch-inscribing.html">Batch example</Out>
              </div>
            </details>
          </section>
          <section>
            <h2>Wait for the commit and reveal</h2>
            <p>
              The first transaction commits to the name without reserving it. The reveal spends that output
              and publishes your etching. The commitment needs six confirmations, counting both the commit
              block and the reveal block.
            </p>
            <Confirmations />
            <p>
              Follow the tool’s progress and save both transaction IDs. An early reveal can confirm on Bitcoin
              while the Rune index ignores the etch.
            </p>
          </section>
          <section>
            <h2>Verify your Rune</h2>
            <p>
              Once the index catches up, check the name, terms and receiving balance. Match the Rune ID to the
              reveal block and transaction position. For example,{' '}
              <button className="link-button" onClick={() => open('XKCD')}>
                XKCD
              </button>{' '}
              has ID <b>981758:3591</b>.
            </p>
            <div className="guide-actions">
              <Out href="https://charlie.ordinals.net/runes">Check the index</Out>
              <Out href="https://docs.ordinals.com/runes.html">Rune handbook</Out>
              <Out href="https://docs.ordinals.com/runes/specification.html#etchings">Commitment rules</Out>
            </div>
          </section>
        </div>
      </div>
    </article>
  )
}
