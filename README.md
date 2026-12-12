# Token Radar — pre-token protocols ranked by implied value

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/netsupertwo-hub/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/netsupertwo-hub/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Entry for make.fun bounty **token-radar-01** ("Build the best token launch radar", $1,325).
Model version: **radar-3**.

## What it is

A radar over the sealed DefiLlama snapshot (`input/snapshot.json`, fetched
2026-11-14 from the DefiLlama public API, protocols endpoint): 758 protocols,
40 on the watchlist (TVL ≥ $50M, records no token, not a wrapped/staked/bridged
product of a token that already trades). The board ranks **178 pre-token
protocols** — all 40 watchlist protocols plus 138 pre-token protocols below the
$50M floor — by implied token value, and gives each one a farm plan.

## The model (radar-3)

```
implied = TVL × category multiple × growth × maturity × chains
```

- **Category multiple (0.22–0.38):** the FDV/TVL a token in that category
  usually trades at. Lending/CDP 0.38, risk curators 0.34, RWA 0.32,
  basis/derivatives 0.30, restaking 0.28, DEXs 0.22, yield 0.24, default 0.25.
  Same table for every protocol; no name is ever special-cased.
- **Growth:** 7-day TVL change clamped to −50%…+100%. Rising TVL earns
  ×0.6 per point; falling TVL is punished harder at ×0.9 per point.
- **Maturity:** 0.6 + up to 0.4 for up to three years tracked (age unknown:
  one year).
- **Chains:** +3% per extra chain, capped at +24%.

Eligibility uses the watchlist rule for the early rows too: a protocol is
ranked only if its record shows no token (no market cap, no CoinGecko id, no
symbol) and it is not a wrapped, staked or bridged product of a token that
already trades. Live-token protocols are shown separately, by market cap,
never ranked.

The formula is unchanged from radar-2. Radar-3 adds what the formula alone
does not say: every row carries a one-line `why` (built only from that row's
own TVL rank, multiple, 7-day growth, chain count and age) and, where the
model has least to stand on, a `caveat` — stablecoin-style protocols (12
rows), protocols tracked under 90 days (25 rows), one row with no 7-day
growth reported. Farm plans are category-specific: the first step names the
chain's gas token, the rewards check names the category's points page, and
the unwind step names the category's way out.

Implied value is this entry's own claim, not a prediction of whether or when
a token launches.

## Top 10 (snapshot 2026-11-14)

| # | Protocol | TVL | Implied value |
|---|----------|-----|---------------|
| 1 | Steakhouse Financial | $2.75B | $908.7M |
| 2 | Gauntlet | $1.58B | $549.0M |
| 3 | Veda | $1.56B | $506.8M |
| 4 | USDD | $1.06B | $341.2M |
| 5 | Upshift | $499.1M | $189.8M |
| 6 | Nonce Capital | $513.8M | $101.2M |
| 7 | RockawayX | $292.5M | $82.6M |
| 8 | Symbiotic | $253.9M | $79.5M |
| 9 | OnRe | $308.9M | $77.0M |
| 10 | Hyperithm | $221.6M | $71.7M |

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path/to/snapshot.json>
```

Node 22+, standard library only. Reads the snapshot, writes `out/board.json`
(178 rows), `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`,
and writes `out/dossier.json` with `buildDossier` from `vendor/makefun-board.ts`.
Two runs write byte-identical output.

## Dashboard

`dashboard/` is a static page (no network, no framework): searchable, sortable
and filterable board, a top-3 spotlight that follows the current filter, a
Top 10 at a glance with one-line reasons per rank, a detail view per protocol
with the model breakdown (the page recomputes each row and checks it against
`board.json`), the row's why-line and caveat, and a six-step farm plan with
cost and time per step, plus the live-token comparison and the methodology
(including the category-multiple table and a "what this model cannot see"
box). Hash routing: `#p=<slug>` opens a detail, `#cat=<category>` filters the
board.

## Screenshots

- `screenshots/1-board.png` — the board
- `screenshots/2-detail.png` — Steakhouse Financial detail view
- `screenshots/3-filtered.png` — Risk Curators filtered view

All 1440×900, under the 512 KiB cap.
