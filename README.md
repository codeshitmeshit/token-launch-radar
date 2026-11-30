# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/codeshitmeshit/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/codeshitmeshit/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it ranks protocols that record no token by an implied value, and gives each one a concrete farm plan. Implied value is what a token would be worth if today’s record stayed as it is. It is not a forecast of whether or when a token is issued, and a missing DefiLlama record is not proof that a protocol has no token.

The board covers every slug on the sealed snapshot’s watchlist and extends the same launch-candidate rule (records no token, and is not a wrapped, staked, bridged, versioned or exchange product of one that already trades) to the rest of the snapshot, including protocols the house list left out above the $50M floor. Live-token protocols are kept off the ranked board and shown only as market context.

## The implied-value model (`iv-comps-1`)

```
implied = max(1, round(TVL × category_multiple × size × growth × tenure × breadth))
```

- **Category multiple.** Median market-cap / TVL of live-token protocols in the same DefiLlama category, with each ratio clamped to `[0.02, 1.00]`, then shrinked toward a documented sector prior: `(n × median + k × prior) / (n + k)` with `k = 10`. The category multiple is used only when that category has at least three live comps; otherwise the sector prior applies. No protocol name is special-cased.
- **Sector priors.** Trading 0.34, credit 0.14, yield 0.18, allocator 0.08 (fee-on-AUM businesses rarely price one-for-one with deposits), RWA 0.25, basis 0.40, staking 0.05, bridge 0.25, infra 0.22, insurance 0.15, other 0.21. Priors are conservative starting points, informed by typical fee capture and, where the sample is thick, this snapshot’s own medians.
- **Size.** `(clamp(TVL, $5M, $50B) / $100M) ^ -0.08`: a mild large-cap discount and small-cap premium, so implied value is not strictly linear in TVL.
- **Growth.** Seven-day TVL change, missing treated as 0, clamped to −50%…+80%, then `1 + change × 0.45 / 100`.
- **Tenure.** How long the protocol has run with no token recorded. Unknown listing date is treated as 365 days. The multiplier rises from 0.80 to 1.00 over 730 days. Younger TVL is treated as less proven; a long record still supports a higher implied franchise if a token were issued against today’s figures.
- **Breadth.** `1 + 0.012 × min(extra chains, 10)`.

The dashboard recomputes each row from these inputs and shows the recipe next to the board figure.

## Farm plans

Every row has seven steps, each with a cost and a time, derived from the protocol’s category, first chain, TVL and age: a fresh wallet, a sized qualifying deposit, a second action, a hold window, a risk control, claim hygiene, and a written log plus exit. Capital is $50–$200. Gas notes follow the chain. No protocol name is special-cased.

## Run it

Node.js 22.18 or later (Node 24 is fine). From this directory, with the competition snapshot in reach:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

In the unpacked kit the snapshot is `input/snapshot.json`. Then serve the output so the dashboard can read `../data.js`:

```sh
python3 -m http.server 8765 --directory out
```

Open `http://127.0.0.1:8765/dashboard/` in a browser. The page uses no network of its own.

Grade locally from the unpacked kit (does not submit):

```sh
cd /path/to/token-radar-01-kit
node cli/makefun.mjs grade-local --kit . --bot /path/to/token-launch-radar --driver process
```

## Layout

- `main.ts` — reads the snapshot, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, writes `dossier.json`
- `lib/model.ts` — implied value, coverage, farm plans
- `vendor/makefun-board.ts` — the make.fun dossier library, copied from the kit
- `dashboard/` — static board, filters, per-protocol detail, live comps
- `screenshots/` — the board, a detail view, and a filtered view

MIT licensed. See `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
