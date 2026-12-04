# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/codeshitmeshit/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/codeshitmeshit/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A static token launch radar. It ranks protocols that still have no recorded token by an *implied value* — what a token would be worth if today’s public record stayed as it is — and attaches a concrete, costed farm plan to every row.

Implied value is the model’s claim, not a forecast of whether or when a token is issued. A missing DefiLlama token record is not proof that a protocol has no token, and none of the figures here is investment advice.

## What the board covers

The sealed snapshot is the only input. The board always includes every slug on that snapshot’s watchlist. It then applies the same launch-candidate rule to the rest of the snapshot: the protocol records no token, and it is not a wrapped, staked, bridged, versioned, or exchange product of a protocol whose token already trades.

That extension is the point of the radar. The watchlist is the floor, never the ceiling. Protocols that already have a live token stay off the ranked board and appear only as market comparables.

## Implied-value model (`iv-comps-3`)

```
implied = max(1, round(TVL × category_multiple × size × growth × tenure × breadth × stability × timing))
```

- **Category multiple.** Median market-cap / TVL of live-token protocols in the same DefiLlama category. Each ratio is clamped to `[0.02, 1.00]`, then shrinked toward a documented sector prior: `(n × median + k × prior) / (n + k)` with `k = 10`. The category median is used only when that category has at least three live comps; otherwise the prior is used alone. No protocol name is special-cased.
- **Sector priors.** Trading 0.34, credit 0.14, yield 0.18, allocator 0.08 (fee-on-AUM books rarely price one-for-one with deposits), RWA 0.25, basis 0.40, staking 0.05, bridge 0.25, infra 0.22, insurance 0.15, other 0.21. Priors are conservative starting points, informed by typical fee capture and, where the sample is thick, the snapshot’s own medians. Risk curators are mapped to the allocator prior, not to credit, because they manage other people's deposits. Previously unmapped categories such as Chain, Restaking, Collateral Markets, and Stablecoin Wrapper now have an explicit sector instead of falling through to "other".
- **Size.** `(clamp(TVL, $5M, $50B) / $100M) ^ -0.08`: a mild large-cap discount and small-cap premium, so implied value is not strictly linear in TVL.
- **Growth.** Seven-day TVL change, missing treated as 0, clamped to −50%…+80%, then `1 + change × 0.45 / 100`.
- **Tenure.** How long the protocol has run with no token recorded. An unknown listing date is treated as 365 days. The multiplier rises from 0.80 to 1.00 over 730 days. This is the franchise-proof factor: a longer book is treated as more proven, all else equal.
- **Breadth.** `1 + 0.012 × min(extra chains, 10)`.
- **Stability.** `1 - 0.15 × min(|seven-day change| / 100, 1)`, floored at 0.85. A violent TVL swing, up or down, is treated as less proven franchise value than a quieter book of the same size. Missing change is treated as 0, so this factor is 1 when growth is unreported.
- **Timing.** Whether a token is still plausibly ahead, from the same listing age and the 7-day change. It starts at 0.84 for a brand-new book, rises linearly to 1.08 at 270 days, stays there through 540 days (the usual points-to-TGE window), then eases to 0.76 by 1,460 days. After 730 days, positive 7-day TVL growth (clamped at 40%) can add back up to 0.08, never above the peak. The dashboard labels these ranges early, peak, seasoned, and long-silent.

Every dashboard row shows this recipe next to the board figure, and the page multiplies the published four-decimal factors back to the same whole-dollar implied value as `board.json`.

## Farm plans

Every row has eight steps, each with a cost and a duration, derived only from the protocol’s category, first chain, TVL, and age: a fresh wallet, a sized qualifying deposit, a second protocol action, a hold window, a risk control, claim hygiene, a written log plus exit, and a written stop if no points or season appears. Capital is $50–$200. Gas notes follow the first chain. Hold length is 14, 21, or 30 days for younger books, and 21 days for books already untokened for two years or more, so the plan does not keep rolling a silent book. No protocol name is special-cased. The board can also sort by implied value per budgeted farm dollar.

## Run it

Node.js 22.18 or later (Node 24 or 26 is fine). From this directory, with the competition snapshot in reach:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

In the unpacked kit the snapshot is `input/snapshot.json`. Then serve the output so the dashboard can read `../data.js`:

```sh
python3 -m http.server 8765 --directory out
```

Open `http://127.0.0.1:8765/dashboard/` in a browser. The page uses no network of its own.

Self-checks run before the dossier is written: row count, unique slugs, ranks 1..N, implied values non-increasing by rank, watchlist coverage, and farm-step length limits. A failed check exits non-zero and writes no dossier.

## Layout

- `main.ts` — reads the snapshot, scores the board, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`, writes `dossier.json`
- `lib/model.ts` — implied value, coverage rule, farm plans, live comps
- `vendor/makefun-board.ts` — the make.fun dossier library, copied from the kit
- `dashboard/` — static board, filters, per-protocol detail, live comps
- `screenshots/` — the board, a detail view, and a filtered view

MIT licensed. See `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
