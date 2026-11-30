/* iv-comps-2 — same formula as lib/model.ts. No network. */
(function (root) {
  "use strict";

  var MULTIPLE_FLOOR = 0.02;
  var MULTIPLE_CEILING = 1.0;
  var SHRINK_K = 10;
  var MIN_COMPS = 3;
  var SIZE_PIVOT_USD = 100000000;
  var SIZE_FLOOR_USD = 5000000;
  var SIZE_CEILING_USD = 50000000000;
  var SIZE_EXPONENT = -0.08;
  var GROWTH_WEIGHT = 0.45;
  var GROWTH_FLOOR_PCT = -50;
  var GROWTH_CEILING_PCT = 80;
  var TENURE_FLOOR = 0.8;
  var TENURE_SPAN_DAYS = 730;
  var DEFAULT_AGE_DAYS = 365;
  var BREADTH_PER_CHAIN = 0.012;
  var BREADTH_CHAIN_CAP = 10;
  var STABILITY_WEIGHT = 0.15;
  var STABILITY_FLOOR = 0.85;

  var SECTOR_PRIORS = {
    trading: 0.34, credit: 0.14, yield: 0.18, allocator: 0.08, rwa: 0.25,
    basis: 0.4, staking: 0.05, bridge: 0.25, infra: 0.22, insurance: 0.15, other: 0.21
  };

  var CATEGORY_TO_SECTOR = {
    Dexes: "trading", Dexs: "trading", "DEX Aggregator": "trading", Derivatives: "trading",
    Perpetuals: "trading", Options: "trading", "Options Vault": "trading",
    "Prediction Market": "trading", Launchpad: "trading", Synthetics: "trading",
    Lending: "credit", CDP: "credit", "Uncollateralized Lending": "credit",
    "RWA Lending": "credit", "Risk Curators": "credit", "Leveraged Farming": "credit",
    Yield: "yield", "Yield Aggregator": "yield", "Liquidity Manager": "yield",
    "Onchain Capital Allocator": "allocator", Indexes: "allocator", "Treasury Manager": "allocator",
    RWA: "rwa", "RWA Yield": "rwa", "Basis Trading": "basis", "Funding Rate": "basis",
    "Liquid Staking": "staking", "Liquid Restaking": "staking", "Restaked BTC": "staking",
    "Staking Pool": "staking", Bridge: "bridge", "Canonical Bridge": "bridge",
    "Cross Chain": "bridge", Infrastructure: "infra", "Developer Tools": "infra",
    Oracle: "infra", Oracles: "infra", Privacy: "infra", Payments: "infra",
    "Chain Services": "infra", Insurance: "insurance"
  };

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function round4(n) { return Math.round(n * 10000) / 10000; }

  function sectorForCategory(category) {
    if (!category) return "other";
    return CATEGORY_TO_SECTOR[category] || "other";
  }
  function sectorPrior(category) {
    var sector = sectorForCategory(category);
    return SECTOR_PRIORS[sector] != null ? SECTOR_PRIORS[sector] : SECTOR_PRIORS.other;
  }

  function ageDays(listedAt, asOf) {
    if (!listedAt) return DEFAULT_AGE_DAYS;
    var listed = Date.parse(listedAt);
    if (!isFinite(listed)) return DEFAULT_AGE_DAYS;
    var end = asOf ? Date.parse(asOf) : Date.now();
    var asOfMs = isFinite(end) ? end : Date.now();
    var days = Math.floor((asOfMs - listed) / 86400000);
    return Math.max(0, days);
  }

  function sizeFactor(tvlUsd) {
    var tvl = clamp(tvlUsd, SIZE_FLOOR_USD, SIZE_CEILING_USD);
    return Math.pow(tvl / SIZE_PIVOT_USD, SIZE_EXPONENT);
  }
  function growthFactor(change7d) {
    var change = change7d == null || !isFinite(change7d) ? 0 : change7d;
    return 1 + (clamp(change, GROWTH_FLOOR_PCT, GROWTH_CEILING_PCT) * GROWTH_WEIGHT) / 100;
  }
  function tenureFactor(days) {
    var t = clamp(days, 0, TENURE_SPAN_DAYS);
    return TENURE_FLOOR + (1 - TENURE_FLOOR) * (t / TENURE_SPAN_DAYS);
  }
  function breadthFactor(chains) {
    var extra = Math.max(0, (chains || []).length - 1);
    return 1 + BREADTH_PER_CHAIN * Math.min(extra, BREADTH_CHAIN_CAP);
  }
  function stabilityFactor(change7d) {
    var change = change7d == null || !isFinite(change7d) ? 0 : change7d;
    var abs = Math.min(Math.abs(change) / 100, 1);
    return Math.max(STABILITY_FLOOR, 1 - STABILITY_WEIGHT * abs);
  }
  function clampMultiple(raw) { return clamp(raw, MULTIPLE_FLOOR, MULTIPLE_CEILING); }

  function median(values) {
    if (!values.length) return NaN;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function shrinkTowardPrior(sampleMedian, n, prior, k) {
    if (k == null) k = SHRINK_K;
    if (n <= 0) return prior;
    return (n * sampleMedian + k * prior) / (n + k);
  }

  function compsByCategory(liveComps) {
    var map = Object.create(null);
    var list = liveComps || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var cat = c.category || "Unknown";
      if (!map[cat]) map[cat] = [];
      map[cat].push(c);
    }
    return map;
  }

  function categoryMultiple(category, byCat) {
    var sector = sectorForCategory(category);
    var prior = sectorPrior(category);
    var comps = (byCat[category] || []).slice();
    if (comps.length < MIN_COMPS) {
      return { multiple: prior, raw: prior, comps: comps, prior: prior, sector: sector };
    }
    var ratios = comps.map(function (c) { return clampMultiple(c.mcap_tvl); });
    var mid = median(ratios);
    return { multiple: shrinkTowardPrior(mid, comps.length, prior), raw: mid, comps: comps, prior: prior, sector: sector };
  }

  function recipeProduct(factors) {
    return factors.category_multiple * factors.size * factors.growth * factors.tenure * factors.breadth * factors.stability;
  }

  function impliedValueUsd(tvlUsd, factors) {
    return Math.max(1, Math.round(tvlUsd * recipeProduct(factors)));
  }

  function impliedOf(row, ctx) {
    ctx = ctx || {};
    var tvl = typeof row.tvl_usd === "number" && isFinite(row.tvl_usd) ? Math.max(0, row.tvl_usd) : 0;
    var chains = Array.isArray(row.chains) ? row.chains : [];
    var category = row.category || "Unknown";
    var change = typeof row.change_7d === "number" && isFinite(row.change_7d) ? row.change_7d : null;
    var asOf = ctx.as_of || null;
    var age = ageDays(row.listed_at, asOf);
    var byCat = ctx._byCat || compsByCategory(ctx.live_comps || []);
    var multi = categoryMultiple(category, byCat);
    var rounded = {
      category_multiple: round4(multi.multiple),
      size: round4(sizeFactor(tvl)),
      growth: round4(growthFactor(change)),
      tenure: round4(tenureFactor(age)),
      breadth: round4(breadthFactor(chains)),
      stability: round4(stabilityFactor(change))
    };
    var recipe = round4(recipeProduct(rounded));
    var implied = impliedValueUsd(tvl, rounded);
    return {
      implied_value_usd: implied,
      age_days: age,
      factors: {
        category_multiple: rounded.category_multiple,
        size: rounded.size,
        growth: rounded.growth,
        tenure: rounded.tenure,
        breadth: rounded.breadth,
        stability: rounded.stability,
        comp_count: multi.comps.length,
        sector: multi.sector,
        sector_prior: multi.prior,
        multiple_raw: round4(multi.raw),
        recipe_product: recipe
      }
    };
  }

  function checkBoard(rows, ctx) {
    ctx = ctx || {};
    ctx._byCat = compsByCategory(ctx.live_comps || []);
    var mismatches = [];
    for (var i = 0; i < (rows || []).length; i++) {
      var row = rows[i];
      var got = impliedOf(row, ctx);
      if (got.implied_value_usd !== row.implied_value_usd) {
        mismatches.push({
          slug: row.slug,
          board: row.implied_value_usd,
          model: got.implied_value_usd
        });
      }
    }
    return { ok: mismatches.length === 0, checked: (rows || []).length, mismatches: mismatches };
  }

  var api = {
    impliedOf: impliedOf,
    checkBoard: checkBoard,
    MODEL_STRIP: "implied ≈ TVL × category_multiple × size × growth × tenure × breadth × stability"
  };
  root.RadarImplied = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
/* checkBoard walks every board row; a mismatch must never be papered over. */
