// Launch Radar's implied-value model.
//
// A protocol's implied value is what a token would be worth if today's record
// stayed as it is. It is not a forecast of whether or when a token is issued.
// The snapshot records no token for a protocol; that is not proof it has none.
//
// The value is built only from the snapshot's own figures:
//
//   1. Category multiple — median market-cap / TVL of live-token protocols in the
//      same DefiLlama category, ratios clamped to [0.02, 1], shrinked toward a
//      documented sector prior. Used only when the category has at least three
//      live comps; otherwise the sector prior applies. No protocol name is special-cased.
//   2. Size adjustment — a mild large-cap discount / small-cap premium so the
//      multiple is not strictly linear in TVL (elasticity -0.08 around $100M).
//   3. Growth adjustment — seven-day TVL change, clamped, as a multiplier.
//   4. Tenure adjustment — how long the protocol has run with no token recorded
//      (unknown age treated as 365 days). Younger TVL is discounted as less proven.
//   5. Breadth adjustment — a small, capped lift for being listed on more chains.
//
//   implied = max(1, round(tvl × multiple × size × growth × tenure × breadth))

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export type SectorId =
  | 'trading'
  | 'credit'
  | 'yield'
  | 'allocator'
  | 'rwa'
  | 'basis'
  | 'staking'
  | 'bridge'
  | 'infra'
  | 'insurance'
  | 'other';

export interface ModelConstants {
  size_ref_usd: number;
  size_elasticity: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  tenure_floor: number;
  tenure_range: number;
  tenure_days: number;
  unknown_age_days: number;
  breadth_weight: number;
  breadth_cap: number;
  shrink_k: number;
  ratio_floor: number;
  ratio_cap: number;
  min_comps: number;
}

export const MODEL: ModelConstants = {
  size_ref_usd: 100_000_000,
  size_elasticity: -0.08,
  growth_weight: 0.45,
  growth_floor: -50,
  growth_cap: 80,
  tenure_floor: 0.8,
  tenure_range: 0.2,
  tenure_days: 730,
  unknown_age_days: 365,
  breadth_weight: 0.012,
  breadth_cap: 10,
  shrink_k: 10,
  ratio_floor: 0.02,
  ratio_cap: 1,
  min_comps: 3,
};

export const MODEL_VERSION = 'iv-comps-1';

/** Documented priors used when a sector has few live comps. Grounded in typical fee capture and, where the sample is thick, this snapshot's own medians. */
export const SECTOR_PRIOR: Record<SectorId, number> = {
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

const CATEGORY_SECTOR: Record<string, SectorId> = {
  Dexs: 'trading',
  Derivatives: 'trading',
  Options: 'trading',
  'Options Vault': 'trading',
  'Interest Rate Derivatives': 'trading',
  Synthetics: 'trading',
  Launchpad: 'trading',
  'OTC Marketplace': 'trading',
  'Prediction Market': 'trading',
  'NFT Marketplace': 'trading',
  Lending: 'credit',
  'Uncollateralized Lending': 'credit',
  CDP: 'credit',
  'CDP Manager': 'credit',
  'Collateral Markets': 'credit',
  'Collateral Management': 'credit',
  Yield: 'yield',
  'Yield Aggregator': 'yield',
  Farm: 'yield',
  'Leveraged Farming': 'yield',
  'Liquidity Manager': 'yield',
  Indexes: 'yield',
  'Basis Trading': 'basis',
  'Risk Curators': 'allocator',
  'Onchain Capital Allocator': 'allocator',
  RWA: 'rwa',
  'Stablecoin Wrapper': 'rwa',
  'Dual-Token Stablecoin': 'rwa',
  'Algo-Stables': 'rwa',
  'Stablecoin Issuer': 'rwa',
  'Liquid Staking': 'staking',
  'Liquid Restaking': 'staking',
  Restaking: 'staking',
  'Staking Pool': 'staking',
  'Restaked BTC': 'staking',
  'Anchor BTC': 'staking',
  'Decentralized BTC': 'staking',
  Bridge: 'bridge',
  'Canonical Bridge': 'bridge',
  'Cross Chain Bridge': 'bridge',
  Chain: 'infra',
  Payments: 'infra',
  Privacy: 'infra',
  CeDeFi: 'infra',
  'Crypto Card Issuer': 'infra',
  'Governance Incentives': 'infra',
  'AI Agents': 'infra',
  'Decentralized AI': 'infra',
  DOR: 'infra',
  'Token Locker': 'infra',
  Insurance: 'insurance',
};

export function sectorOf(category: string | null): SectorId {
  if (category === null) return 'other';
  return CATEGORY_SECTOR[category] ?? 'other';
}

export interface SectorMultiple {
  sector: SectorId;
  n: number;
  prior: number;
  median: number | null;
  multiple: number;
}

/** A category's own shrinked multiple, falling back to its sector when it has no live comps. */
export interface CategoryMultiple {
  category: string;
  sector: SectorId;
  n: number;
  prior: number;
  median: number | null;
  multiple: number;
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  cohort: 'watchlist' | 'extended';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    sector: SectorId;
    sector_multiple: number;
    size_adjustment: number;
    growth_pct: number;
    growth_adjustment: number;
    tenure_adjustment: number;
    breadth_adjustment: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  sector: SectorId;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  cohort: 'watchlist' | 'extended';
  sector_multiple: number;
  size_adjustment: number;
  growth_adjustment: number;
  tenure_adjustment: number;
  breadth_adjustment: number;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  sector_multiples: SectorMultiple[];
  category_multiples: CategoryMultiple[];
  watchlist_size: number;
  board_size: number;
  extended_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const PRODUCT_CATEGORY = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether the snapshot records no token (no market cap, no CoinGecko id, no symbol). */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Wrapped, staked, bridged, versioned or exchange products of a token that already trades. */
export function isProductOfExistingToken(p: SnapshotProtocol): boolean {
  const name = p.name;
  if (p.category !== null && PRODUCT_CATEGORY.has(p.category)) return true;
  if (VERSIONED.test(name) || PRODUCT_WORD.test(name) || EXCHANGE_PREFIX.test(name)) return true;
  return false;
}

export function isLiveToken(p: SnapshotProtocol): boolean {
  return !recordsNoToken(p) && p.category !== 'CEX';
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function shrink(n: number, med: number | null, prior: number, k: number): number {
  if (n === 0 || med === null) return prior;
  return (n * med + k * prior) / (n + k);
}

function liveRatios(snapshot: Snapshot, model: ModelConstants): { sector: SectorId; category: string; ratio: number }[] {
  const rows: { sector: SectorId; category: string; ratio: number }[] = [];
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p) || p.category === 'CEX') continue;
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = Math.min(model.ratio_cap, Math.max(model.ratio_floor, p.mcap_usd / p.tvl_usd));
    rows.push({ sector: sectorOf(p.category), category: p.category ?? 'Uncategorized', ratio });
  }
  return rows;
}

/** Sector multiples from this snapshot's live-token mcap/TVL ratios, shrunk toward the prior. */
export function sectorMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): Map<SectorId, SectorMultiple> {
  const buckets = new Map<SectorId, number[]>();
  for (const row of liveRatios(snapshot, model)) {
    const list = buckets.get(row.sector);
    if (list) list.push(row.ratio);
    else buckets.set(row.sector, [row.ratio]);
  }
  const out = new Map<SectorId, SectorMultiple>();
  for (const sector of Object.keys(SECTOR_PRIOR) as SectorId[]) {
    const prior = SECTOR_PRIOR[sector];
    const samples = buckets.get(sector) ?? [];
    const n = samples.length;
    const med = n > 0 ? median(samples) : null;
    out.set(sector, { sector, n, prior, median: med === null ? null : round4(med), multiple: round4(shrink(n, med, prior, model.shrink_k)) });
  }
  return out;
}

/** Category multiples: each category shrinks toward its sector prior, so one outlier cannot reprice a whole sector. */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { sectors: Map<SectorId, SectorMultiple>; categories: Map<string, CategoryMultiple> } {
  const sectors = sectorMultiples(snapshot, model);
  const buckets = new Map<string, { sector: SectorId; ratios: number[] }>();
  for (const row of liveRatios(snapshot, model)) {
    const cur = buckets.get(row.category);
    if (cur) cur.ratios.push(row.ratio);
    else buckets.set(row.category, { sector: row.sector, ratios: [row.ratio] });
  }
  const categories = new Map<string, CategoryMultiple>();
  for (const [category, { sector, ratios }] of buckets) {
    const prior = SECTOR_PRIOR[sector];
    const n = ratios.length;
    const med = n > 0 ? median(ratios) : null;
    const usable = n >= model.min_comps;
    categories.set(category, {
      category,
      sector,
      n,
      prior,
      median: med === null ? null : round4(med),
      multiple: round4(usable ? shrink(n, med, prior, model.shrink_k) : prior),
    });
  }
  return { sectors, categories };
}

export function multipleFor(category: string | null, _sectors: Map<SectorId, SectorMultiple>, categories: Map<string, CategoryMultiple>): { sector: SectorId; multiple: number } {
  const sector = sectorOf(category);
  if (category !== null && categories.has(category)) return { sector, multiple: categories.get(category)!.multiple };
  return { sector, multiple: SECTOR_PRIOR[sector] };
}

export interface ImpliedBreakdown {
  implied: number;
  sector: SectorId;
  sectorMultiple: number;
  sizeAdj: number;
  growthPct: number;
  growthAdj: number;
  tenureAdj: number;
  breadthAdj: number;
  age: number | null;
}

export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  sectors: Map<SectorId, SectorMultiple>,
  categories: Map<string, CategoryMultiple>,
  model: ModelConstants = MODEL,
): ImpliedBreakdown {
  const age = ageDays(asOf, protocol.listed_at);
  const { sector, multiple: sectorMultiple } = multipleFor(protocol.category, sectors, categories);
  const tvl = Math.max(protocol.tvl_usd, 1);
  const sizeAdj = Math.pow(Math.min(Math.max(tvl, 5_000_000), 50_000_000_000) / model.size_ref_usd, model.size_elasticity);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthAdj = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const tenureAdj = model.tenure_floor + (Math.min(Math.max(ageForModel, 0), model.tenure_days) / model.tenure_days) * model.tenure_range;
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_cap);
  const breadthAdj = 1 + model.breadth_weight * extraChains;
  // Round the published factors first so the dashboard recipe multiplies back to the same dollar figure.
  const sectorMultipleR = round4(sectorMultiple);
  const sizeAdjR = round4(sizeAdj);
  const growthAdjR = round4(growthAdj);
  const tenureAdjR = round4(tenureAdj);
  const breadthAdjR = round4(breadthAdj);
  const implied = Math.max(1, Math.round(tvl * sectorMultipleR * sizeAdjR * growthAdjR * tenureAdjR * breadthAdjR));
  return { implied, sector, sectorMultiple: sectorMultipleR, sizeAdj: sizeAdjR, growthPct, growthAdj: growthAdjR, tenureAdj: tenureAdjR, breadthAdj: breadthAdjR, age };
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { sectors, categories } = categoryMultiples(snapshot, model);
  const watch = new Set(snapshot.watchlist);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) continue;
    if (recordsNoToken(p) && !isProductOfExistingToken(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, ...impliedValue(p, snapshot.as_of, sectors, categories, model) }));
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    cohort: watch.has(s.p.slug) ? 'watchlist' : 'extended',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      sector: s.sector,
      sector_multiple: round4(s.sectorMultiple),
      size_adjustment: round4(s.sizeAdj),
      growth_pct: s.growthPct,
      growth_adjustment: round4(s.growthAdj),
      tenure_adjustment: round4(s.tenureAdj),
      breadth_adjustment: round4(s.breadthAdj),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 200_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null || age < 120) return 60;
  if (age < 365) return 45;
  return 30;
}

interface GasNote {
  setup: string;
  weekly: string;
}

function gasFor(chain: string): GasNote {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return { setup: 'about $8–25 of gas on Ethereum', weekly: 'about $4–12 of gas a week on Ethereum' };
  if (c === 'bitcoin') return { setup: 'Bitcoin network fees, often $1–8', weekly: 'Bitcoin fees as needed, often $1–8' };
  if (c === 'solana') return { setup: 'about $0.10 of Solana fees', weekly: 'about $0.05 of Solana fees a week' };
  if (c === 'tron') return { setup: 'about $1–3 of energy or TRX', weekly: 'about $1 of TRX a week' };
  if (c === 'algorand') return { setup: 'about $0.01 of Algorand fees', weekly: 'about $0.01 of Algorand fees a week' };
  const cheap = new Set([
    'base', 'arbitrum', 'optimism', 'ink', 'polygon', 'scroll', 'linea', 'blast', 'mode',
    'zksync era', 'zksync', 'manta', 'world chain', 'unichain', 'soneium', 'robinhood chain',
    'avalanche', 'binance', 'bsc', 'gnosis', 'fantom', 'mantle', 'sonic',
  ]);
  if (cheap.has(c)) return { setup: `about $0.20–2 of gas on ${chain}`, weekly: `about $0.20–1 of gas a week on ${chain}` };
  return { setup: `about $1–6 of gas on ${chain}`, weekly: `about $0.50–3 of gas a week on ${chain}` };
}

function coreAction(p: SnapshotProtocol, capital: number, chain: string): { text: string; risk: string } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return {
      text: `On ${chain}, supply $${capital} of a blue-chip stablecoin (USDC or USDT) to ${name}'s main market and leave the deposit unborrowed at first so the account is already a supplier.`,
      risk: `If you later borrow, keep the loan under 25% of collateral and repay before the health factor nears the liquidation line. Do not loop the deposit just to raise a points rate.`,
    };
  }
  if (c.includes('risk curator') || c.includes('allocator') || c.includes('curator')) {
    return {
      text: `On ${chain}, deposit $${capital} of USDC into a conservative ${name} vault (stable or blue-chip collateral, not an experimental strategy) and keep the shares.`,
      risk: `Read the vault's curator, exposure and withdrawal lag before you deposit. A curator vault can lose money even if the underlying chain is fine; size the position as you would an uninsured fund.`,
    };
  }
  if (c.includes('dex') || c.includes('otc') || c.includes('spot')) {
    return {
      text: `Provide $${capital} of liquidity to ${name}'s deepest stable or major-pair pool on ${chain} and keep the position open.`,
      risk: `Prefer a stable or correlated pair so impermanent loss stays small. Avoid thin or newly listed pools just to chase a higher points rate.`,
    };
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged farm') || c.includes('index') || c.includes('liquidity manager')) {
    return {
      text: `Deposit $${capital} into ${name}'s primary vault or strategy on ${chain} and keep the shares in the same wallet.`,
      risk: `Stay in the plain vanilla vault first. Levered or looping strategies can unwind in a drawdown and are a poor way to farm a possible token.`,
    };
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option') || c.includes('synthe')) {
    return {
      text: `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedge, not a directional bet.`,
      risk: `Keep leverage at or under 2x and use a tight stop or a fully hedged pair. A liquidated account usually fails a points program and loses the capital.`,
    };
  }
  if (c.includes('prediction')) {
    return {
      text: `Fund $${capital} on ${name} and place at least one market position, then leave a residual balance in the account.`,
      risk: `Treat the first position as a qualifying trade, not a wager. Prefer a small, near-settlement market and never use the whole deposit on one outcome.`,
    };
  }
  if (c.includes('rwa') || c.includes('stable') || c.includes('basis')) {
    return {
      text: `Mint or deposit $${capital} of ${name}'s yield or stable asset on ${chain} and hold the receipt in the farming wallet.`,
      risk: `Check settlement, redemption lag and the off-chain custodian or issuer. An RWA or basis product can halt withdrawals while its TVL still looks fine.`,
    };
  }
  if (c.includes('staking') || c.includes('restak') || c.includes('btc')) {
    return {
      text: `Stake $${capital} of the chain's native or supported asset through ${name} on ${chain} and keep the receipt token in the same wallet.`,
      risk: `Unbonding can take days to weeks. Do not restake the receipt into an unaudited third protocol just to stack points.`,
    };
  }
  if (c.includes('bridge')) {
    return {
      text: `Bridge $${capital} of USDC to ${chain} through ${name} and then use the bridged funds in a protocol transaction on the destination, so the account is more than a pass-through.`,
      risk: `Bridge only what you can afford to have delayed. Confirm the official app before you sign, and wait for finality before you move the funds again.`,
    };
  }
  if (c.includes('insurance')) {
    return {
      text: `Buy $${capital} of cover from ${name} on ${chain}, or underwrite a conservative pool if buying is not offered, and keep the policy or shares.`,
      risk: `Read the covered event, the waiting period and how claims are paid. Cover that never applies is a spent premium, not a farm.`,
    };
  }
  if (c.includes('payment')) {
    return {
      text: `Move $${capital} through ${name} on ${chain} as a real payment or channel and leave a residual balance so the account stays active.`,
      risk: `Start with a small test transfer. Payment channels and routing balances can be locked or delayed; do not put the whole farm in one channel.`,
    };
  }
  if (c.includes('chain')) {
    return {
      text: `Hold or use $${capital} of ${name}'s native activity on ${chain} (a transfer, a stake, or a deposit in a first-party app) and keep the account funded.`,
      risk: `A chain with no token recorded is not the same as a chain with no asset. Use official endpoints only and keep a gas reserve.`,
    };
  }
  return {
    text: `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open in the same wallet.`,
    risk: `Start with a reversible deposit. Avoid signing token approvals that look broader than the protocol's own app, and keep a gas reserve on ${chain}.`,
  };
}

/**
 * A protocol's farm plan: seven concrete steps with cost and time, derived from
 * category, chain, TVL and age. No protocol name is special-cased.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const { text, risk } = coreAction(p, capital, chain);
  const moreChains = p.chains.length > 1 ? ` It also lists ${p.chains.length} chains; farm on ${chain} first unless the protocol's own page names a points chain.` : '';
  return [
    {
      text: `Open a fresh wallet that holds only this farm, fund it with the gas token of ${chain}, and keep the seed phrase offline.${moreChains}`,
      cost: `${gas.setup} for the first transfer`,
      time: '10 minutes',
    },
    {
      text,
      cost: `$${capital} of capital plus ${gas.setup}`,
      time: '20 minutes to set up',
    },
    {
      text: `Add one extra qualifying action in the same wallet after the first deposit confirms (a second market, a dust withdraw-and-redeposit, a vote, or a small hedge) so the record is more than a single transfer.`,
      cost: `under $10 of extra capital plus ${gas.weekly}`,
      time: '15 minutes',
    },
    {
      text: `Keep the position open for at least ${hold} days and make one on-protocol action each week so activity lands in more than one snapshot.`,
      cost: gas.weekly,
      time: `10 minutes a week for ${hold} days`,
    },
    {
      text: risk,
      cost: 'nothing but attention, plus gas if you need to unwind',
      time: '5 minutes, twice a week',
    },
    {
      text: `Claim points or rewards only from ${p.name}'s own app or the official link it publishes; never sign a transaction that asks you to pay to claim.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates, the market or vault, and every transaction in a farm log, then unwind through the same app you used to enter.`,
      cost: `${gas.setup} to exit, plus time for the log`,
      time: '20 minutes',
    },
  ];
}

const LIVE_ROWS = 24;

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => isLiveToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    sector: row.model.sector,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    cohort: row.cohort,
    sector_multiple: row.model.sector_multiple,
    size_adjustment: row.model.size_adjustment,
    growth_adjustment: row.model.growth_adjustment,
    tenure_adjustment: row.model.tenure_adjustment,
    breadth_adjustment: row.model.breadth_adjustment,
    farm_steps: row.farm_steps,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = categoryMultiples(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const extended = board.filter((r) => r.cohort === 'extended').length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    sector_multiples: [...comps.sectors.values()],
    category_multiples: [...comps.categories.values()].sort((a, b) => (a.category < b.category ? -1 : 1)),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    extended_size: extended,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board has ${board.length} rows, under the 100 the gate requires`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
