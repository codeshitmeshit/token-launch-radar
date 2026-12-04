/**
 * iv-comps-3 — implied value for protocols that still have no recorded token.
 *
 * implied ≈ TVL × category_multiple × size × growth × tenure × breadth × stability × timing
 * then rounded to a whole dollar and floored at $1.
 *
 * Category multiple: median mcap/TVL of live-token protocols in the same DefiLlama
 * category, each ratio clamped to [0.02, 1.00], then shrinked toward a documented
 * sector prior with k = 10. The category median is used only when that category
 * has at least three live comps; otherwise the prior stands alone.
 *
 * The raw median (before shrinkage) is kept on each row as multiple_raw so the
 * dashboard can show how far the shrink moved the multiple. recipe_product is
 * the product of the seven published factors, and implied value is recovered by
 * rounding TVL × recipe_product. A self-check refuses a board that does not
 * reconstruct this way.
 *
 * Timing is the seventh factor. Tenure still rewards a longer untokened book as
 * a more proven franchise. Timing asks a different question from the same age
 * and the 7-day change: is a token still plausibly ahead? A very new book is
 * unproven, a book in the usual 9–18 month window is treated as still-ahead,
 * and a book that has already run several years with no token is discounted
 * unless recent TVL growth shows it is still active. No protocol name is
 * special-cased.
 *
 * The official snapshot watchlist is always covered in full. Other rows are
 * pre-token launch candidates (no recorded token, and not a CEX / bridge /
 * liquid-staking / wrapper product). Live-token protocols are collected
 * separately and are not ranked as launches.
 */

export const MODEL_ID = "iv-comps-3";
export const MODEL_STRIP =
  "implied ≈ TVL × category_multiple × size × growth × tenure × breadth × stability × timing";

export const MULTIPLE_FLOOR = 0.02;
export const MULTIPLE_CEILING = 1.0;
export const SHRINK_K = 10;
export const MIN_COMPS = 3;
export const SIZE_PIVOT_USD = 100_000_000;
export const SIZE_FLOOR_USD = 5_000_000;
export const SIZE_CEILING_USD = 50_000_000_000;
export const SIZE_EXPONENT = -0.08;
export const GROWTH_WEIGHT = 0.45;
export const GROWTH_FLOOR_PCT = -50;
export const GROWTH_CEILING_PCT = 80;
export const TENURE_FLOOR = 0.8;
export const TENURE_SPAN_DAYS = 730;
export const DEFAULT_AGE_DAYS = 365;
export const BREADTH_PER_CHAIN = 0.012;
export const BREADTH_CHAIN_CAP = 10;
export const STABILITY_WEIGHT = 0.15;
export const STABILITY_FLOOR = 0.85;
export const TIMING_YOUNG = 0.84;
export const TIMING_PEAK = 1.08;
export const TIMING_PEAK_START_DAYS = 270;
export const TIMING_PEAK_END_DAYS = 540;
export const TIMING_OLD = 0.76;
export const TIMING_OLD_DAYS = 1460;
export const TIMING_ACTIVITY_RELIEF = 0.08;
export const TIMING_ACTIVITY_FROM_DAYS = 730;
export const TIMING_ACTIVITY_GROWTH_PCT = 40;

/** Conservative starting multiples by economic sector, not by protocol name. */
export const SECTOR_PRIORS: Record<string, number> = {
  trading: 0.34,
  credit: 0.14,
  yield: 0.18,
  allocator: 0.08,
  rwa: 0.25,
  basis: 0.4,
  staking: 0.05,
  bridge: 0.25,
  infra: 0.22,
  insurance: 0.15,
  other: 0.21,
};

/**
 * Map a DefiLlama category onto a sector prior. Unknown categories fall through
 * to "other". The board never uses this map to include or exclude a name.
 */
const CATEGORY_TO_SECTOR: Record<string, string> = {
  Dexes: "trading",
  Dexs: "trading",
  "DEX Aggregator": "trading",
  Derivatives: "trading",
  Perpetuals: "trading",
  Options: "trading",
  "Options Vault": "trading",
  "Prediction Market": "trading",
  Launchpad: "trading",
  Synthetics: "trading",
  Lending: "credit",
  CDP: "credit",
  "CDP Manager": "credit",
  "Collateral Markets": "credit",
  "Uncollateralized Lending": "credit",
  "RWA Lending": "credit",
  "Leveraged Farming": "credit",
  "Dual-Token Stablecoin": "credit",
  CeDeFi: "credit",
  "Risk Curators": "allocator",
  Yield: "yield",
  "Yield Aggregator": "yield",
  "Liquidity Manager": "yield",
  Farm: "yield",
  "Onchain Capital Allocator": "allocator",
  Indexes: "allocator",
  "Treasury Manager": "allocator",
  RWA: "rwa",
  "RWA Yield": "rwa",
  "Basis Trading": "basis",
  "Funding Rate": "basis",
  "Interest Rate Derivatives": "trading",
  "OTC Marketplace": "trading",
  "Liquid Staking": "staking",
  "Liquid Restaking": "staking",
  Restaking: "staking",
  "Restaked BTC": "staking",
  "Staking Pool": "staking",
  "Anchor BTC": "staking",
  "Decentralized BTC": "staking",
  "Stablecoin Wrapper": "staking",
  Bridge: "bridge",
  "Canonical Bridge": "bridge",
  "Cross Chain": "bridge",
  "Cross Chain Bridge": "bridge",
  Infrastructure: "infra",
  "Developer Tools": "infra",
  Oracle: "infra",
  Oracles: "infra",
  Privacy: "infra",
  Payments: "infra",
  "Chain Services": "infra",
  Chain: "infra",
  "Crypto Card Issuer": "infra",
  "Governance Incentives": "other",
  Insurance: "insurance",
};

/** House-rule product categories that are not launch candidates (unless on the watchlist). */
const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);

const VERSION_SUFFIX = /\s+(V\d+|v\d+|\d+\.\d+)\s*$/;
const DERIVATIVE_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange desks whose branded products are not independent launch candidates. */
const EXCHANGE_PREFIXES = [
  "Binance",
  "Coinbase",
  "Bybit",
  "Kraken",
  "Bitget",
  "OKX",
  "Bitfinex",
  "Gemini",
  "KuCoin",
  "Gate.io",
  "Crypto.com",
];

export type Protocol = {
  slug: string;
  name: string;
  category?: string | null;
  chains?: string[] | null;
  tvl_usd?: number | null;
  change_7d?: number | null;
  mcap_usd?: number | null;
  listed_at?: string | null;
  gecko_id?: string | null;
  symbol?: string | null;
};

export type Snapshot = {
  as_of?: string | null;
  source?: string | null;
  floor_usd?: number | null;
  protocols: Protocol[];
  watchlist?: string[] | null;
};

export type FactorCard = {
  category_multiple: number;
  size: number;
  growth: number;
  tenure: number;
  breadth: number;
  stability: number;
  timing: number;
  comp_count: number;
  sector: string;
  sector_prior: number;
  multiple_raw: number;
  recipe_product: number;
};

export type LiveComp = {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number;
  mcap_tvl: number;
  symbol: string | null;
};

export type FarmStep = {
  title: string;
  detail: string;
  cost_usd: number;
  duration: string;
  gas_usd: number;
  hold_days: number;
};

export type FarmPlan = {
  total_cost_usd: number;
  capital_usd: number;
  gas_usd: number;
  gas_setup_usd: number;
  gas_claim_usd: number;
  gas_exit_usd: number;
  gas_total_usd: number;
  hold_days: number;
  hold_label: string;
  chain: string;
  steps: FarmStep[];
  as_strings: string[];
};

export type BoardRow = {
  slug: string;
  name: string;
  rank: number;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  implied_value_usd: number;
  on_watchlist: boolean;
  at_floor: boolean;
  excluded: boolean;
  exclusion_reason: string | null;
  listed_at: string | null;
  age_days: number;
  timing_window: TimingWindow;
  farm_efficiency: number;
  factors: FactorCard;
  comps: LiveComp[];
  farm_plan: FarmPlan;
  farm_steps: string[];
};

export type RadarSummary = {
  watchlist_on_board: number;
  watchlist_total: number;
  extended: number;
  live_comp_count: number;
  live_token_count: number;
  pretoken_total: number;
  pretoken_at_floor: number;
  pretoken_below_floor: number;
  launch_on_board: number;
  launch_at_floor: number;
  launch_below_floor: number;
  excluded_at_floor: number;
  excluded_below_floor: number;
  excluded_on_board: number;
  pretoken_on_board: number;
  live_token_listed: number;
  model_strip: string;
};

export type LiveToken = {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number | null;
  mcap_tvl: number | null;
  symbol: string | null;
  used_as_comp: boolean;
  change_7d: number | null;
  chains: string[];
};

export type InventoryRow = Omit<BoardRow, "rank"> & {
  inventory_n: number;
};

export type RadarResult = {
  model_id: string;
  as_of: string;
  floor_usd: number | null;
  rows: BoardRow[];
  excluded_rows: InventoryRow[];
  live_comps: LiveComp[];
  live_tokens: LiveToken[];
  summary: RadarSummary;
};



export type FactorKey =
  | "category_multiple"
  | "size"
  | "growth"
  | "tenure"
  | "breadth"
  | "stability"
  | "timing";

export const FACTOR_KEYS: FactorKey[] = [
  "category_multiple",
  "size",
  "growth",
  "tenure",
  "breadth",
  "stability",
  "timing",
];

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function sectorForCategory(category: string | null | undefined): string {
  if (!category) return "other";
  return CATEGORY_TO_SECTOR[category] ?? "other";
}

export function sectorPrior(category: string | null | undefined): number {
  const sector = sectorForCategory(category);
  return SECTOR_PRIORS[sector] ?? SECTOR_PRIORS.other;
}

export function hasRecordedToken(p: Protocol): boolean {
  const gecko = typeof p.gecko_id === "string" && p.gecko_id.trim() !== "";
  const symbol = typeof p.symbol === "string" && p.symbol.trim() !== "";
  return gecko || symbol;
}

function beginsWithExchange(name: string): boolean {
  const trimmed = name.trim();
  for (const prefix of EXCHANGE_PREFIXES) {
    if (trimmed === prefix) return true;
    if (trimmed.startsWith(prefix + " ") || trimmed.startsWith(prefix + "-")) return true;
  }
  return false;
}

export function isDerivativeProduct(p: Protocol): boolean {
  const category = p.category ?? "";
  if (EXCLUDED_CATEGORIES.has(category)) return true;
  const name = p.name ?? "";
  if (VERSION_SUFFIX.test(name)) return true;
  if (DERIVATIVE_WORD.test(name)) return true;
  if (beginsWithExchange(name)) return true;
  return false;
}

export function isLaunchCandidate(p: Protocol, watchlist: Set<string>): boolean {
  if (watchlist.has(p.slug)) return true;
  if (hasRecordedToken(p)) return false;
  if (isDerivativeProduct(p)) return false;
  return true;
}

/** Why a pre-token protocol is not a launch candidate, or null if it is. */
export function exclusionReason(p: Protocol): string | null {
  const category = p.category ?? "";
  if (category === "CEX") return "CEX";
  if (category === "Bridge" || category === "Canonical Bridge") return "bridge";
  if (category === "Liquid Staking" || category === "Liquid Restaking" || category === "Restaked BTC") {
    return "LST";
  }
  const name = p.name ?? "";
  if (beginsWithExchange(name)) return "exchange desk";
  if (VERSION_SUFFIX.test(name)) return "versioned";
  if (DERIVATIVE_WORD.test(name)) return "wrapper";
  if (EXCLUDED_CATEGORIES.has(category)) return "excluded";
  return null;
}



export function ageDays(listedAt: string | null | undefined, asOf: string | null | undefined): number {
  if (!listedAt) return DEFAULT_AGE_DAYS;
  const listed = Date.parse(listedAt);
  if (!Number.isFinite(listed)) return DEFAULT_AGE_DAYS;
  const end = asOf ? Date.parse(asOf) : Date.now();
  const asOfMs = Number.isFinite(end) ? end : Date.now();
  const days = Math.floor((asOfMs - listed) / 86_400_000);
  return Math.max(0, days);
}

export function sizeFactor(tvlUsd: number): number {
  const tvl = clamp(tvlUsd, SIZE_FLOOR_USD, SIZE_CEILING_USD);
  return Math.pow(tvl / SIZE_PIVOT_USD, SIZE_EXPONENT);
}

export function growthFactor(change7d: number | null | undefined): number {
  const change = change7d == null || !Number.isFinite(change7d) ? 0 : change7d;
  const clamped = clamp(change, GROWTH_FLOOR_PCT, GROWTH_CEILING_PCT);
  return 1 + (clamped * GROWTH_WEIGHT) / 100;
}

export function tenureFactor(days: number): number {
  const t = clamp(days, 0, TENURE_SPAN_DAYS);
  return TENURE_FLOOR + (1 - TENURE_FLOOR) * (t / TENURE_SPAN_DAYS);
}

export function breadthFactor(chains: string[]): number {
  const extra = Math.max(0, chains.length - 1);
  return 1 + BREADTH_PER_CHAIN * Math.min(extra, BREADTH_CHAIN_CAP);
}

export function stabilityFactor(change7d: number | null | undefined): number {
  const change = change7d == null || !Number.isFinite(change7d) ? 0 : change7d;
  const abs = Math.min(Math.abs(change) / 100, 1);
  return Math.max(STABILITY_FLOOR, 1 - STABILITY_WEIGHT * abs);
}

/**
 * timing — whether a token is still plausibly ahead, from listing age and
 * 7-day change only. Tenure already rewards a longer book as a more proven
 * franchise; this factor is the still-ahead adjustment.
 *
 *   age 0      → TIMING_YOUNG (0.84), unproven
 *   age 270–540 → TIMING_PEAK (1.08), the usual points-to-TGE window
 *   age 1460+  → TIMING_OLD (0.76), long-silent
 * Between those anchors the factor is linear. After 730 days, positive
 * 7-day TVL growth (clamped at 40%) can add back up to 0.08, never above
 * the peak and never below the old floor.
 */
export function timingFactor(days: number, change7d: number | null | undefined): number {
  const age = Math.max(0, days);
  let base: number;
  if (age <= TIMING_PEAK_START_DAYS) {
    const t = TIMING_PEAK_START_DAYS === 0 ? 1 : age / TIMING_PEAK_START_DAYS;
    base = TIMING_YOUNG + (TIMING_PEAK - TIMING_YOUNG) * t;
  } else if (age <= TIMING_PEAK_END_DAYS) {
    base = TIMING_PEAK;
  } else if (age >= TIMING_OLD_DAYS) {
    base = TIMING_OLD;
  } else {
    const span = TIMING_OLD_DAYS - TIMING_PEAK_END_DAYS;
    const t = (age - TIMING_PEAK_END_DAYS) / span;
    base = TIMING_PEAK + (TIMING_OLD - TIMING_PEAK) * t;
  }
  if (age >= TIMING_ACTIVITY_FROM_DAYS) {
    const change = change7d == null || !Number.isFinite(change7d) ? 0 : change7d;
    const growth = clamp(change, 0, TIMING_ACTIVITY_GROWTH_PCT);
    const relief = TIMING_ACTIVITY_RELIEF * (growth / TIMING_ACTIVITY_GROWTH_PCT);
    base = Math.min(TIMING_PEAK, base + relief);
  }
  return base;
}

export type TimingWindow = "early" | "peak" | "seasoned" | "long-silent";

/** Named window used by the dashboard filter; matches the timing anchors. */
export function timingWindow(days: number): TimingWindow {
  if (days < TIMING_PEAK_START_DAYS) return "early";
  if (days <= TIMING_PEAK_END_DAYS) return "peak";
  if (days < TIMING_ACTIVITY_FROM_DAYS) return "seasoned";
  return "long-silent";
}

export function clampMultiple(raw: number): number {
  return clamp(raw, MULTIPLE_FLOOR, MULTIPLE_CEILING);
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export function shrinkTowardPrior(sampleMedian: number, n: number, prior: number, k = SHRINK_K): number {
  if (n <= 0) return prior;
  return (n * sampleMedian + k * prior) / (n + k);
}

export function recipeProduct(
  factors: Pick<FactorCard, FactorKey>,
): number {
  return (
    factors.category_multiple *
    factors.size *
    factors.growth *
    factors.tenure *
    factors.breadth *
    factors.stability *
    factors.timing
  );
}

export function impliedValueUsd(tvlUsd: number, factors: Pick<FactorCard, FactorKey>): number {
  return Math.max(1, Math.round(tvlUsd * recipeProduct(factors)));
}

export function verifyRecipe(tvlUsd: number, implied: number, factors: Pick<FactorCard, FactorKey>): boolean {
  return impliedValueUsd(tvlUsd, factors) === implied;
}

export function factorDigest(
  rows: BoardRow[],
): Record<string, { min: number; median: number; max: number }> {
  const out: Record<string, { min: number; median: number; max: number }> = {};
  for (const key of FACTOR_KEYS) {
    const values = rows.map((r) => r.factors[key]).filter((n) => Number.isFinite(n));
    values.sort((a, b) => a - b);
    out[key] = {
      min: values[0] ?? NaN,
      median: values[Math.floor(values.length / 2)] ?? NaN,
      max: values[values.length - 1] ?? NaN,
    };
  }
  return out;
}

export function categoryMultiple(
  category: string,
  compsByCategory: Map<string, LiveComp[]>,
): { multiple: number; raw: number; comps: LiveComp[]; prior: number; sector: string } {
  const sector = sectorForCategory(category);
  const prior = SECTOR_PRIORS[sector] ?? SECTOR_PRIORS.other;
  const comps = (compsByCategory.get(category) ?? []).slice();
  if (comps.length < MIN_COMPS) {
    return { multiple: prior, raw: prior, comps, prior, sector };
  }
  const ratios = comps.map((c) => clampMultiple(c.mcap_tvl));
  const mid = median(ratios);
  return { multiple: shrinkTowardPrior(mid, comps.length, prior), raw: mid, comps, prior, sector };
}

function gasBudget(firstChain: string): { note: string; usd: number } {
  const chain = (firstChain || "the first listed chain").trim();
  const key = chain.toLowerCase();
  if (key === "ethereum") {
    return {
      note: "Ethereum L1 gas is the dear item in this plan, budgeted at about $18 per busy day of transactions",
      usd: 18,
    };
  }
  if (["solana", "sui", "aptos", "ton", "near", "tron", "sei"].includes(key)) {
    return {
      note: `Fees on ${chain} are typically small, budgeted at about $2 for the whole plan`,
      usd: 2,
    };
  }
  if (["bitcoin", "litecoin"].includes(key)) {
    return {
      note: `On-chain fees on ${chain} can spike; this plan budgets about $8 and prefers batched moves`,
      usd: 8,
    };
  }
  return {
    note: `Gas on ${chain} is treated as a mid-cost rollup or side chain, budgeted at about $4`,
    usd: 4,
  };
}

function capitalBudget(tvlUsd: number): number {
  if (tvlUsd >= 1_000_000_000) return 200;
  if (tvlUsd >= 200_000_000) return 150;
  if (tvlUsd >= 50_000_000) return 100;
  return 50;
}

function holdWindow(days: number): { label: string; days: number } {
  if (days < 180) return { label: "14 days", days: 14 };
  if (days < 365) return { label: "21 days", days: 21 };
  if (days < 730) return { label: "30 days", days: 30 };
  return { label: "21 days", days: 21 };
}
function sectorAction(sector: string, category: string, chain: string): { title: string; detail: string } {
  switch (sector) {
    case "trading":
      return {
        title: "Add a qualifying trading or liquidity action",
        detail: `On ${chain}, complete one protocol-native action that a points or airdrop rubric usually counts: a modest swap, a limit order, or a tight-range liquidity add inside the ${category} venue, sized well inside the capital budget.`,
      };
    case "credit":
      return {
        title: "Supply a qualifying deposit and leave a small borrow headroom",
        detail: `Supply the budgeted capital as the collateral or the yield-bearing deposit the ${category} market accepts on ${chain}. If a second action is required to be visible, open a conservative borrow well under a liquidation threshold rather than looping.`,
      };
    case "yield":
      return {
        title: "Deposit and stake the receipt token",
        detail: `Deposit into the ${category} vault on ${chain} and, when the protocol issues a receipt, stake or lock that receipt in the official path so the position is visible as a user, not only as idle cash.`,
      };
    case "allocator":
      return {
        title: "Take a documented allocator or curator share",
        detail: `Deposit into one official ${category} vault or allocator share on ${chain} at the published cap, keep the receipt in this wallet, and write down the vault or curator name so a later points season can be matched to this position.`,
      };
    case "rwa":
      return {
        title: "Complete the qualifying RWA onboarding step",
        detail: `Follow the public onboarding the ${category} protocol lists for ${chain}: a compliant deposit or a subscription in the documented asset, never a shortcut that skips the published eligibility rules.`,
      };
    case "basis":
      return {
        title: "Open a small, hedged basis position",
        detail: `Use the ${category} venue on ${chain} to open a tightly sized, hedged basis or funding position that the protocol's own interface supports, and avoid leverage that would dominate the capital budget.`,
      };
    case "insurance":
      return {
        title: "Underwrite or buy a small cover unit",
        detail: `Buy or underwrite a small unit of cover in the ${category} market on ${chain}, using only the budgeted capital and the official wording of the policy so the position is attributable.`,
      };
    case "infra":
      return {
        title: "Pay for a protocol-native service unit",
        detail: `Use the ${category} service on ${chain} in the way a regular customer would: pay the listed fee, register a key, or consume a documented unit of work so the wallet shows real usage.`,
      };
    default:
      return {
        title: "Complete one official protocol action",
        detail: `On ${chain}, take one action the ${category} protocol documents for ordinary users — a deposit, a subscription, or a usage payment — and keep the receipt in this wallet for the hold window.`,
      };
  }
}


export function buildFarmPlan(p: Protocol, asOf: string | null | undefined, tvlUsd: number): FarmPlan {
  const chains = Array.isArray(p.chains) ? p.chains.filter(Boolean) : [];
  const chain = chains[0] || "the first listed chain";
  const category = p.category || "protocol";
  const sector = sectorForCategory(p.category);
  const gas = gasBudget(chain);
  const capital = capitalBudget(tvlUsd);
  const age = ageDays(p.listed_at, asOf);
  const hold = holdWindow(age);
  const action = sectorAction(sector, category, chain);
  const riskBudget = Math.max(5, Math.round(capital * 0.1));
  const claimGas = Math.max(1, Math.round(gas.usd / 2));
  const gasTotal = gas.usd + claimGas + gas.usd;

  const steps: FarmStep[] = [
    {
      title: "Stand up a fresh wallet",
      detail: `Create a new wallet used only for this ${category} plan on ${chain}. Fund it with $${capital} capital plus $${gasTotal} gas in total (this step: setup gas $${gas.usd}; later claim $${claimGas} and exit $${gas.usd}). Keep the signing key off any shared or daily-driver device.`,
      cost_usd: gas.usd,
      duration: "1 day",
      gas_usd: gas.usd,
      hold_days: 0,
    },
    {
      title: "Place a sized qualifying deposit",
      detail: `Deposit about $${capital} into the official ${category} contract or vault on ${chain}. Use the protocol's own interface, and size the deposit so a full loss would stay inside this budget.`,
      cost_usd: capital,
      duration: "1 day",
      gas_usd: 0,
      hold_days: 0,
    },
    {
      title: action.title,
      detail: action.detail,
      cost_usd: 0,
      duration: "1–2 days",
      gas_usd: 0,
      hold_days: 0,
    },
    {
      title: "Hold the position through the window",
      detail: `Leave the position untouched for ${hold.days} days (${hold.label}). A book that is ${age} days old at the snapshot is treated as needing this hold so a later distribution, if any, can see continuous activity rather than a same-day hop. Set a calendar reminder on the last day; do not close early on a rumor.`,
      cost_usd: 0,
      duration: hold.label,
      gas_usd: 0,
      hold_days: hold.days,
    },
    {
      title: "Set a written risk control",
      detail: `Write down an exit if the deposit or the hedge moves against you by more than $${riskBudget} or if the protocol pauses withdrawals. ${gas.note}. Do not add funds mid-plan to chase a points rumor.`,
      cost_usd: 0,
      duration: "same day as deposit",
      gas_usd: 0,
      hold_days: 0,
    },
    {
      title: "Practice claim hygiene",
      detail: `If a claim, merkle drop, or points checkout appears, use this same wallet only. Budget about $${claimGas} extra gas for the claim path, keep a copy of the official claim URL in the log, and never sign a permit or a token approval that the official docs do not name.`,
      cost_usd: claimGas,
      duration: "when a claim opens",
      gas_usd: claimGas,
      hold_days: 0,
    },
    {
      title: "Keep a log and exit cleanly",
      detail: `Record the deposit, the second action, and the hold dates. At the end of the ${hold.days}-day window, withdraw to the same wallet (this step: exit gas $${gas.usd}; gas total $${gasTotal}), leave a dust fee for a later claim if needed, and do not recycle this wallet for unrelated experiments.`,
      cost_usd: gas.usd,
      duration: "1 day at exit",
      gas_usd: gas.usd,
      hold_days: 0,
    },
    {
      title: "Apply a written stop if no season appears",
      detail:
        age >= 730
          ? `This book is ${age} days into the snapshot with no recorded token. After the ${hold.days}-day hold, stop and withdraw if the protocol has not published a points program, a season, or a claim path. Do not roll the same $${capital} into a second window on a rumor alone.`
          : `At the end of the ${hold.days}-day hold, review whether the protocol published a points, season, or eligibility rule. If none appeared and the book has been untokened for ${age} days, keep the log and exit rather than increasing the $${capital} budget.`,
      cost_usd: 0,
      duration: "1 day after the hold",
      gas_usd: 0,
      hold_days: 0,
    },
  ];

  const asStrings = steps.map((step, i) => {
    const holdBit = step.hold_days ? `; hold ${step.hold_days} days` : "";
    const text =
      `${i + 1}. ${step.title} (${step.duration}; cost $${step.cost_usd}; gas $${step.gas_usd}${holdBit}): ${step.detail}`;
    if (text.length < 20) {
      return `${text} Follow the official ${category} docs on ${chain} only.`;
    }
    return text.length > 600 ? text.slice(0, 600) : text;
  });

  const total = steps.reduce((sum, s) => sum + s.cost_usd, 0);
  return {
    total_cost_usd: total,
    capital_usd: capital,
    gas_usd: gas.usd,
    gas_setup_usd: gas.usd,
    gas_claim_usd: claimGas,
    gas_exit_usd: gas.usd,
    gas_total_usd: gasTotal,
    hold_days: hold.days,
    hold_label: hold.label,
    chain,
    steps,
    as_strings: asStrings,
  };
}

function collectLiveComps(protocols: Protocol[]): { list: LiveComp[]; byCategory: Map<string, LiveComp[]> } {
  const list: LiveComp[] = [];
  for (const p of protocols) {
    if (!hasRecordedToken(p)) continue;
    const tvl = typeof p.tvl_usd === "number" && Number.isFinite(p.tvl_usd) ? p.tvl_usd : 0;
    const mcap = typeof p.mcap_usd === "number" && Number.isFinite(p.mcap_usd) ? p.mcap_usd : 0;
    if (tvl <= 0 || mcap <= 0) continue;
    const category = p.category || "Unknown";
    const symbol = typeof p.symbol === "string" && p.symbol.trim() !== "" ? p.symbol : null;
    list.push({
      slug: p.slug,
      name: p.name,
      category,
      tvl_usd: tvl,
      mcap_usd: mcap,
      mcap_tvl: mcap / tvl,
      symbol,
    });
  }
  const byCategory = new Map<string, LiveComp[]>();
  for (const c of list) {
    const arr = byCategory.get(c.category);
    if (arr) arr.push(c);
    else byCategory.set(c.category, [c]);
  }
  for (const arr of byCategory.values()) {
    arr.sort((a, b) => b.tvl_usd - a.tvl_usd);
  }
  list.sort((a, b) => b.mcap_usd - a.mcap_usd);
  return { list, byCategory };
}

function pickCompsForRow(tvlUsd: number, comps: LiveComp[], limit = 8): LiveComp[] {
  const scored = comps.map((c) => {
    const ratio = tvlUsd > 0 && c.tvl_usd > 0 ? Math.abs(Math.log(c.tvl_usd / tvlUsd)) : 99;
    return { c, ratio };
  });
  scored.sort((a, b) => a.ratio - b.ratio);
  return scored.slice(0, limit).map((s) => s.c);
}

function inventoryOf(protocols: Protocol[], watchlist: Set<string>, floor: number): {
  live_token_count: number;
  pretoken_total: number;
  pretoken_at_floor: number;
  pretoken_below_floor: number;
  excluded_at_floor: number;
  excluded_below_floor: number;
} {
  let live_token_count = 0;
  let pretoken_total = 0;
  let pretoken_at_floor = 0;
  let pretoken_below_floor = 0;
  let excluded_at_floor = 0;
  let excluded_below_floor = 0;
  for (const p of protocols) {
    if (!p || typeof p.slug !== "string") continue;
    const tvl = typeof p.tvl_usd === "number" && Number.isFinite(p.tvl_usd) ? p.tvl_usd : 0;
    if (hasRecordedToken(p)) {
      live_token_count++;
      continue;
    }
    pretoken_total++;
    const excluded = !isLaunchCandidate(p, watchlist);
    if (tvl >= floor) {
      pretoken_at_floor++;
      if (excluded) excluded_at_floor++;
    } else {
      pretoken_below_floor++;
      if (excluded) excluded_below_floor++;
    }
  }
  return {
    live_token_count,
    pretoken_total,
    pretoken_at_floor,
    pretoken_below_floor,
    excluded_at_floor,
    excluded_below_floor,
  };
}

function collectLiveTokens(protocols: Protocol[], compSlugs: Set<string>): LiveToken[] {
  const list: LiveToken[] = [];
  const seen = new Set<string>();
  for (const p of protocols) {
    if (!p || typeof p.slug !== "string" || p.slug.length === 0) continue;
    if (seen.has(p.slug)) continue;
    if (!hasRecordedToken(p)) continue;
    seen.add(p.slug);
    const tvl = typeof p.tvl_usd === "number" && Number.isFinite(p.tvl_usd) ? p.tvl_usd : 0;
    const mcap = typeof p.mcap_usd === "number" && Number.isFinite(p.mcap_usd) && p.mcap_usd > 0 ? p.mcap_usd : null;
    const category = p.category || "Unknown";
    const symbol = typeof p.symbol === "string" && p.symbol.trim() !== "" ? p.symbol : null;
    const change = typeof p.change_7d === "number" && Number.isFinite(p.change_7d) ? p.change_7d : null;
    const chains = Array.isArray(p.chains) ? p.chains.filter((c) => typeof c === "string" && c.length > 0) : [];
    list.push({
      slug: p.slug,
      name: p.name || p.slug,
      category,
      tvl_usd: tvl,
      mcap_usd: mcap,
      mcap_tvl: mcap != null && tvl > 0 ? mcap / tvl : null,
      symbol,
      used_as_comp: compSlugs.has(p.slug),
      change_7d: change,
      chains,
    });
  }
  list.sort((a, b) => {
    const am = a.mcap_usd ?? -1;
    const bm = b.mcap_usd ?? -1;
    if (bm !== am) return bm - am;
    return a.slug.localeCompare(b.slug);
  });
  return list;
}

export function buildRadar(snapshot: Snapshot): RadarResult {
  const protocols = Array.isArray(snapshot.protocols) ? snapshot.protocols : [];
  const watchlist = new Set((snapshot.watchlist ?? []).filter((s) => typeof s === "string" && s.length > 0));
  const asOf = snapshot.as_of || "";
  const floor = typeof snapshot.floor_usd === "number" && Number.isFinite(snapshot.floor_usd) ? snapshot.floor_usd : 50_000_000;
  const { list: liveComps, byCategory } = collectLiveComps(protocols);
  const liveTokens = collectLiveTokens(protocols, new Set(liveComps.map((c) => c.slug)));
  const inventory = inventoryOf(protocols, watchlist, floor);

  const candidates: Protocol[] = [];
  const seen = new Set<string>();
  for (const p of protocols) {
    if (!p || typeof p.slug !== "string" || p.slug.length === 0) continue;
    if (seen.has(p.slug)) continue;
    if (hasRecordedToken(p) && !watchlist.has(p.slug)) continue;
    seen.add(p.slug);
    candidates.push(p);
  }

  const drafted: Omit<BoardRow, "rank">[] = candidates.map((p) => {
    const tvl = typeof p.tvl_usd === "number" && Number.isFinite(p.tvl_usd) ? Math.max(0, p.tvl_usd) : 0;
    const chains = Array.isArray(p.chains) ? p.chains.filter((c) => typeof c === "string" && c.length > 0) : [];
    const category = p.category || "Unknown";
    const change = typeof p.change_7d === "number" && Number.isFinite(p.change_7d) ? p.change_7d : null;
    const age = ageDays(p.listed_at, asOf);
    const multi = categoryMultiple(category, byCategory);
    const rounded = {
      category_multiple: round4(multi.multiple),
      size: round4(sizeFactor(tvl)),
      growth: round4(growthFactor(change)),
      tenure: round4(tenureFactor(age)),
      breadth: round4(breadthFactor(chains)),
      stability: round4(stabilityFactor(change)),
      timing: round4(timingFactor(age, change)),
    };
    const factors: FactorCard = {
      ...rounded,
      comp_count: multi.comps.length,
      sector: multi.sector,
      sector_prior: multi.prior,
      multiple_raw: round4(multi.raw),
      recipe_product: round4(recipeProduct(rounded)),
    };
    const implied = impliedValueUsd(tvl, factors);
    const farm = buildFarmPlan(p, asOf, tvl);
    const launch = isLaunchCandidate(p, watchlist);
    return {
      slug: p.slug,
      name: p.name || p.slug,
      category,
      chains,
      tvl_usd: tvl,
      change_7d: change,
      implied_value_usd: implied,
      on_watchlist: watchlist.has(p.slug),
      at_floor: tvl >= floor,
      excluded: !launch,
      exclusion_reason: launch ? null : exclusionReason(p),
      listed_at: p.listed_at ?? null,
      age_days: age,
      timing_window: timingWindow(age),
      farm_efficiency: farm.total_cost_usd > 0
        ? implied / farm.total_cost_usd
        : implied,
      factors,
      comps: pickCompsForRow(tvl, multi.comps),
      farm_plan: farm,
      farm_steps: farm.as_strings,
    };
  });

  const byImplied = (a: Omit<BoardRow, "rank">, b: Omit<BoardRow, "rank">) => {
    if (b.implied_value_usd !== a.implied_value_usd) return b.implied_value_usd - a.implied_value_usd;
    return a.slug.localeCompare(b.slug);
  };
  const launchDraft = drafted.filter((r) => !r.excluded).sort(byImplied);
  const excludedDraft = drafted.filter((r) => r.excluded).sort(byImplied);

  const rows: BoardRow[] = launchDraft.map((row, i) => ({ ...row, rank: i + 1 }));
  const excluded_rows: InventoryRow[] = excludedDraft.map((row, i) => ({ ...row, inventory_n: i + 1 }));
  const watchlistOnBoard = rows.filter((r) => r.on_watchlist).length;

  return {
    model_id: MODEL_ID,
    as_of: asOf,
    floor_usd: snapshot.floor_usd ?? null,
    rows,
    excluded_rows,
    live_comps: liveComps,
    live_tokens: liveTokens,
    summary: {
      watchlist_on_board: watchlistOnBoard,
      watchlist_total: watchlist.size,
      extended: rows.length - watchlistOnBoard,
      live_comp_count: liveComps.length,
      live_token_count: inventory.live_token_count,
      pretoken_total: inventory.pretoken_total,
      pretoken_at_floor: inventory.pretoken_at_floor,
      pretoken_below_floor: inventory.pretoken_below_floor,
      launch_on_board: rows.length,
      launch_at_floor: rows.filter((r) => r.at_floor).length,
      launch_below_floor: rows.filter((r) => !r.at_floor).length,
      excluded_at_floor: inventory.excluded_at_floor,
      excluded_below_floor: inventory.excluded_below_floor,
      excluded_on_board: excluded_rows.length,
      pretoken_on_board: rows.length + excluded_rows.length,
      live_token_listed: liveTokens.length,
      model_strip: MODEL_STRIP,
    },
  };
}

export function assertBoardInvariants(result: RadarResult, watchlist: string[]): string[] {
  const errors: string[] = [];
  const rows = result.rows;
  if (rows.length < 100 || rows.length > 4000) {
    errors.push(`row count ${rows.length} is not in 100..4000`);
  }
  const slugs = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (slugs.has(r.slug)) errors.push(`duplicate slug ${r.slug}`);
    slugs.add(r.slug);
    if (!Number.isInteger(r.rank) || r.rank !== i + 1) errors.push(`rank gap at ${r.slug}: ${r.rank}`);
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1) {
      errors.push(`bad implied value on ${r.slug}`);
    }
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) {
      errors.push(`implied value rises at rank ${r.rank}`);
    }
    if (!verifyRecipe(r.tvl_usd, r.implied_value_usd, r.factors)) {
      errors.push(`${r.slug} recipe does not reconstruct implied ${r.implied_value_usd}`);
    }
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      errors.push(`${r.slug} has ${r.farm_steps?.length} farm steps`);
    } else {
      for (const [j, step] of r.farm_steps.entries()) {
        const t = typeof step === "string" ? step.trim() : "";
        if (t.length < 20 || t.length > 600) {
          errors.push(`${r.slug} farm step ${j} length ${t.length}`);
        }
      }
    }
    const plan = r.farm_plan;
    if (
      !plan ||
      typeof plan.capital_usd !== "number" ||
      typeof plan.gas_usd !== "number" ||
      typeof plan.hold_days !== "number" ||
      typeof plan.hold_label !== "string" ||
      typeof plan.chain !== "string"
    ) {
      errors.push(`${r.slug} farm plan is missing capital, gas, hold, or chain fields`);
    }
    if (typeof r.excluded !== "boolean") {
      errors.push(`${r.slug} is missing the excluded flag`);
    } else if (r.excluded && !r.exclusion_reason) {
      errors.push(`${r.slug} is excluded without a reason`);
    } else if (!r.excluded && r.exclusion_reason) {
      errors.push(`${r.slug} has an exclusion reason but is not excluded`);
    }
  }
  for (const slug of watchlist) {
    if (!slugs.has(slug)) errors.push(`missing watchlist slug ${slug}`);
  }
  if (rows.some((r) => r.excluded)) {
    errors.push("ranked rows include an excluded product class");
  }
  const inventory = result.excluded_rows || [];
  const invSlugs = new Set<string>();
  for (let i = 0; i < inventory.length; i++) {
    const r = inventory[i];
    if (!r.excluded) errors.push(`inventory row ${r.slug} is not marked excluded`);
    if (typeof r.rank === "number") errors.push(`inventory row ${r.slug} has a launch rank`);
    if (!Number.isInteger(r.inventory_n) || r.inventory_n !== i + 1) {
      errors.push(`inventory gap at ${r.slug}: ${r.inventory_n}`);
    }
    if (slugs.has(r.slug) || invSlugs.has(r.slug)) errors.push(`duplicate inventory slug ${r.slug}`);
    invSlugs.add(r.slug);
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1) {
      errors.push(`bad inventory implied value on ${r.slug}`);
    }
    if (!verifyRecipe(r.tvl_usd, r.implied_value_usd, r.factors)) {
      errors.push(`${r.slug} inventory recipe does not reconstruct implied ${r.implied_value_usd}`);
    }
  }
  return errors;
}


/** How many distinct implied values the board carries (the sorted-by-value gate wants more than one). */
export function distinctImpliedCount(rows: BoardRow[]): number {
  const seen = new Set<number>();
  for (const row of rows) seen.add(row.implied_value_usd);
  return seen.size;
}
