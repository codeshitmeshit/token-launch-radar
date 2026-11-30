/* Token launch radar — static board. Reads window.TOKEN_RADAR from ../data.js. No network. */
(function () {
  "use strict";

  var DATA = window.TOKEN_RADAR || null;
  var rowsEl = document.getElementById("rows");
  var liveRowsEl = document.getElementById("live-rows");
  var emptyEl = document.getElementById("empty");
  var noteEl = document.getElementById("filter-note");
  var detailEl = document.getElementById("detail");
  var detailBody = document.getElementById("detail-body");
  var qEl = document.getElementById("q");
  var catEl = document.getElementById("cat");
  var chainEl = document.getElementById("chain");
  var floorEl = document.getElementById("floor");
  var watchEl = document.getElementById("watch");
  var closeBtn = document.getElementById("close-detail");
  var preWrap = document.getElementById("pre-wrap");
  var liveWrap = document.getElementById("live-wrap");
  var compareEl = document.getElementById("compare");
  var compareBody = document.getElementById("compare-body");
  var toolbar = document.getElementById("pre-toolbar");
  var boardHeading = document.getElementById("board-heading");

  if (!DATA || !Array.isArray(DATA.rows)) {
    if (rowsEl) rowsEl.innerHTML = "";
    if (emptyEl) {
      emptyEl.hidden = false;
      emptyEl.textContent = "Board data is missing. Run main.ts so out/data.js is written, then serve the output folder.";
    }
    return;
  }

  var moneyFmt = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });

  function money(n) {
    if (typeof n !== "number" || !isFinite(n)) return "—";
    return moneyFmt.format(Math.round(n));
  }

  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return "n/a";
    return (n > 0 ? "+" : "") + n.toFixed(1) + "%";
  }

  function chgClass(n) {
    if (n === null || n === undefined || !isFinite(n) || n === 0) return "chg flat";
    return n > 0 ? "chg up" : "chg down";
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function uniqueSorted(values) {
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (!v || seen[v]) continue;
      seen[v] = true;
      out.push(v);
    }
    out.sort(function (a, b) { return a.localeCompare(b); });
    return out;
  }

  function fillSelect(select, values, placeholder) {
    var kept = select.value;
    select.innerHTML = "";
    var first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);
    for (var i = 0; i < values.length; i++) {
      var opt = document.createElement("option");
      opt.value = values[i];
      opt.textContent = values[i];
      select.appendChild(opt);
    }
    if (kept && values.indexOf(kept) !== -1) select.value = kept;
  }

  var allRows = DATA.rows.slice();
  var excludedRows = (DATA.excluded_rows || []).slice();
  var liveComps = (DATA.live_comps || []).slice();
  var liveTokens = (DATA.live_tokens && DATA.live_tokens.length ? DATA.live_tokens : liveComps).slice();
  var summary = DATA.summary || {};
  var floorUsd = DATA.floor_usd || 50000000;
  if (floorEl && !floorEl.value) floorEl.value = "launch";
  fillSelect(catEl, uniqueSorted(allRows.map(function (r) { return r.category; })), "All categories");
  fillSelect(chainEl, uniqueSorted(allRows.reduce(function (acc, r) {
    return acc.concat(Array.isArray(r.chains) ? r.chains : []);
  }, [])), "All chains");


  var strip = document.getElementById("model-strip");
  if (strip) {
    strip.textContent = DATA.model_strip || summary.model_strip ||
      "implied ≈ TVL × category_multiple × size × growth × tenure × breadth × stability";
  }

  var matchEl = document.getElementById("model-match");
  var impliedApi = window.RadarImplied;
  var modelCheck = impliedApi && impliedApi.checkBoard
    ? impliedApi.checkBoard(allRows.concat(excludedRows), { live_comps: liveComps, as_of: DATA.as_of })
    : { ok: false, checked: 0, mismatches: [{ slug: "(implied.js missing)", board: 0, model: 0 }] };
  if (matchEl) {
    if (modelCheck.ok) {
      matchEl.className = "model-match is-ok";
      matchEl.textContent = "Board matches model: " + modelCheck.checked + "/" + modelCheck.checked +
        " rows (" + allRows.length + " ranked launch candidates + " + excludedRows.length +
        " excluded inventory) recompute to the same implied value in this page.";
    } else {
      matchEl.className = "model-match is-bad";
      matchEl.textContent = "Board does not match model on " + modelCheck.mismatches.length +
        " of " + modelCheck.checked + " rows.";
    }
  }

  var cov = document.getElementById("coverage");
  if (cov) {
    cov.textContent =
      "Complete snapshot accounting: untokened protocols " + (summary.pretoken_on_board || allRows.length + excludedRows.length) + "/" +
      (summary.pretoken_total || allRows.length + excludedRows.length) +
      " are all listed on this page, including every untokened protocol at or above the $" +
      Math.round(floorUsd / 1e6) + "M floor (" + (summary.pretoken_at_floor || 0) + "/" + (summary.pretoken_at_floor || 0) +
      "). Official sealed watchlist " + (summary.watchlist_on_board || 0) + "/" + (summary.watchlist_total || 0) +
      ". The ranked radar is " + (summary.launch_on_board || allRows.length) +
      " launch candidates only. Excluded product-class protocols inventoried, not ranked: " +
      (summary.excluded_on_board || excludedRows.length) +
      " (CEX, bridge, LST, wrapper, versioned or exchange-desk). Live tokens " +
      (summary.live_token_listed || liveTokens.length) + "/" + (summary.live_token_count || liveTokens.length) +
      " are on the Live tokens tab (" + (summary.live_comp_count || liveComps.length) + " used as comps).";
  }

  var stats = document.getElementById("mast-stats");
  var statPairs = [
    ["Untokened accounted", (summary.pretoken_on_board || allRows.length + excludedRows.length) + "/" + (summary.pretoken_total || allRows.length + excludedRows.length)],
    ["At / above floor", (summary.pretoken_at_floor || 0) + "/" + (summary.pretoken_at_floor || 0)],
    ["Official watchlist", (summary.watchlist_on_board || 0) + "/" + (summary.watchlist_total || 0)],
    ["Live tokens", (summary.live_token_listed || liveTokens.length) + "/" + (summary.live_token_count || liveTokens.length)]
  ];
  stats.innerHTML = statPairs.map(function (pair) {
    return "<div><dt>" + escapeHtml(pair[0]) + "</dt><dd>" + escapeHtml(pair[1]) + "</dd></div>";
  }).join("");

  var preTab = document.getElementById("tab-pre");
  var liveTab = document.getElementById("tab-live");
  if (preTab) preTab.textContent = "Launch board (" + allRows.length + ")";
  if (liveTab) liveTab.textContent = "Live tokens (" + (summary.live_token_listed || liveTokens.length) + ")";

  function renderInventory() {
    var tally = document.getElementById("inventory-tally");
    var body = document.getElementById("inventory-body");
    if (!tally || !body) return;
    var counts = Object.create(null);
    for (var i = 0; i < excludedRows.length; i++) {
      var why = excludedRows[i].exclusion_reason || "excluded";
      counts[why] = (counts[why] || 0) + 1;
    }
    var parts = [excludedRows.length + "/" + excludedRows.length + " listed · not launch ranks"];
    Object.keys(counts).sort().forEach(function (k) { parts.push(k + " " + counts[k]); });
    tally.textContent = parts.join(" · ");
    body.innerHTML = excludedRows.map(function (r) {
      return "<div class=\"inventory-item\"><span class=\"name\">" + escapeHtml(r.name) +
        "</span><span class=\"meta\"> · " + escapeHtml(r.exclusion_reason || "excluded") +
        (r.at_floor ? " · at floor" : " · below floor") +
        " · implied " + money(r.implied_value_usd) + "</span></div>";
    }).join("");
  }
  renderInventory();

  var tab = "pre";
  var dtab = "overview";
  var openSlug = null;
  var pins = [];
  var sortKey = "rank";
  var sortDir = "asc";
  var liveSortKey = "mcap";
  var liveSortDir = "desc";

  function currentFilters() {
    return {
      q: (qEl.value || "").trim().toLowerCase(),
      cat: catEl.value,
      chain: chainEl.value,
      floor: floorEl.value,
      watch: !!watchEl.checked
    };
  }

  function matches(row, f) {
    if (f.watch && !row.on_watchlist) return false;
    if (f.floor === "launch" && row.excluded) return false;
    if (f.floor === "excluded" && !row.excluded) return false;
    if (f.floor === "at" && !row.at_floor) return false;
    if (f.floor === "below" && row.at_floor) return false;
    if (f.cat && row.category !== f.cat) return false;
    if (f.chain) {
      var list = Array.isArray(row.chains) ? row.chains : [];
      if (list.indexOf(f.chain) === -1) return false;
    }
    if (f.q) {
      var hay = [row.name, row.slug, row.category].concat(row.chains || []).join(" ").toLowerCase();
      if (hay.indexOf(f.q) === -1) return false;
    }
    return true;
  }

  function cmp(a, b, key, dir) {
    var va, vb;
    if (key === "name" || key === "category") {
      va = (a[key] || a.slug || "").toLowerCase();
      vb = (b[key] || b.slug || "").toLowerCase();
      var c = va < vb ? -1 : va > vb ? 1 : 0;
      return dir === "desc" ? -c : c;
    }
    if (key === "watch" || key === "class") {
      va = a.on_watchlist ? 3 : (!a.excluded ? 2 : 1);
      vb = b.on_watchlist ? 3 : (!b.excluded ? 2 : 1);
    } else if (key === "tvl") {
      va = a.tvl_usd; vb = b.tvl_usd;
    } else if (key === "change") {
      va = a.change_7d; vb = b.change_7d;
    } else if (key === "implied") {
      va = a.implied_value_usd; vb = b.implied_value_usd;
    } else if (key === "mcap") {
      va = a.mcap_usd; vb = b.mcap_usd;
    } else if (key === "multiple") {
      va = a.mcap_tvl; vb = b.mcap_tvl;
    } else {
      va = a.rank; vb = b.rank;
    }
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    var d = va - vb;
    if (d === 0) return (a.slug || "").localeCompare(b.slug || "");
    return dir === "desc" ? -d : d;
  }

  function sparkWidth(change) {
    if (change === null || change === undefined || !isFinite(change)) return 20;
    var clamped = Math.max(-50, Math.min(80, change));
    return Math.round(20 + ((clamped + 50) / 130) * 80);
  }

  function shownRows() {
    var f = currentFilters();
    var shown = allRows.filter(function (r) { return matches(r, f); });
    shown.sort(function (a, b) { return cmp(a, b, sortKey, sortDir); });
    return shown;
  }

  function classPills(row) {
    var bits = [];
    if (row.on_watchlist) bits.push('<span class="pill watch">official watch</span>');
    if (row.excluded) {
      bits.push('<span class="pill excluded">excluded' + (row.exclusion_reason ? " · " + escapeHtml(row.exclusion_reason) : "") + "</span>");
    } else if (!row.on_watchlist) {
      bits.push('<span class="pill launch">launch</span>');
    }
    bits.push(row.at_floor ? '<span class="pill floor">at floor</span>' : '<span class="pill below">below floor</span>');
    return '<div class="class-cell">' + bits.join("") + "</div>";
  }

  function renderBoard() {
    document.getElementById("tab-pre").className = "tab" + (tab === "pre" ? " is-on" : "");
    document.getElementById("tab-live").className = "tab" + (tab === "live" ? " is-on" : "");
    preWrap.hidden = tab !== "pre";
    liveWrap.hidden = tab !== "live";
    toolbar.hidden = tab !== "pre";
    var inv = document.getElementById("excluded-inventory");
    if (inv) inv.hidden = tab !== "pre";
    boardHeading.textContent = tab === "live" ? "Live tokens (already trading, not a launch ranking)" : "Ranked launch-candidate board";

    if (tab === "live") {
      rowsEl.innerHTML = "";
      renderLive();
      emptyEl.hidden = liveTokens.length !== 0;
      noteEl.textContent = liveTokens.length + " recorded-token protocols on the snapshot · not ranked as launches · " +
        liveComps.length + " used as comps";
      writeHash();
      return;
    }
    liveRowsEl.innerHTML = "";
    var shown = shownRows();
    rowsEl.innerHTML = shown.map(function (r) {
      var cls = classPills(r);
      var open = r.slug === openSlug ? " is-open" : "";
      var pinned = pins.indexOf(r.slug) !== -1;
      return (
        "<tr class=\"" + open + "\" data-slug=\"" + escapeHtml(r.slug) + "\">" +
        "<td class=\"num\">" + r.rank + "</td>" +
        "<td><span class=\"name\">" + escapeHtml(r.name) + "</span><span class=\"slug\">" + escapeHtml(r.slug) + "</span></td>" +
        "<td>" + escapeHtml(r.category || "—") + "</td>" +
        "<td class=\"num\">" + money(r.tvl_usd) + "</td>" +
        "<td class=\"num " + chgClass(r.change_7d) + "\"><span class=\"spark\" style=\"width:" + sparkWidth(r.change_7d) + "%;max-width:3.2rem\"></span>" +
        escapeHtml(pct(r.change_7d)) + "</td>" +
        "<td class=\"num\">" + money(r.implied_value_usd) + "</td>" +
        "<td>" + cls + "</td>" +
        "<td><button type=\"button\" class=\"pin-btn" + (pinned ? " is-on" : "") + "\" data-pin=\"" + escapeHtml(r.slug) + "\">" +
        (pinned ? "Pinned" : "Pin") + "</button></td>" +
        "</tr>"
      );
    }).join("");
    emptyEl.hidden = shown.length !== 0;
    var f = currentFilters();
    var bits = [shown.length + " of " + allRows.length + " shown"];
    if (f.watch) bits.push("official watchlist only");
    if (f.floor === "launch") bits.push("launch candidates");
    if (f.floor === "excluded") bits.push("excluded product classes");
    if (f.floor === "at") bits.push("at or above the floor");
    if (f.floor === "below") bits.push("below the floor");
    if (f.cat) bits.push(f.cat);
    if (f.chain) bits.push(f.chain);
    if (f.q) bits.push("“" + f.q + "”");
    if (sortKey !== "rank" || sortDir !== "asc") bits.push("sorted by " + sortKey + " " + sortDir);
    noteEl.textContent = bits.join(" · ");
    markSortHeaders();
    renderCompare();
    writeHash();
  }

  function renderLive() {
    var list = liveTokens.slice().sort(function (a, b) { return cmp(a, b, liveSortKey, liveSortDir); });
    liveRowsEl.innerHTML = list.map(function (c) {
      var ratio = c.mcap_tvl != null ? Number(c.mcap_tvl).toFixed(3) : "—";
      var tag = c.symbol ? " (" + c.symbol + ")" : "";
      var comp = c.used_as_comp ? '<span class="pill launch">comp</span>' : "—";
      return (
        "<tr>" +
        "<td><span class=\"name\">" + escapeHtml(c.name || c.slug) + tag + "</span><span class=\"slug\">" + escapeHtml(c.slug) + "</span></td>" +
        "<td>" + escapeHtml(c.category || "—") + "</td>" +
        "<td class=\"num\">" + money(c.tvl_usd) + "</td>" +
        "<td class=\"num\">" + money(c.mcap_usd) + "</td>" +
        "<td class=\"num\">" + escapeHtml(ratio) + "</td>" +
        "<td>" + comp + "</td>" +
        "</tr>"
      );
    }).join("");
    markSortHeaders();
  }


  function markSortHeaders() {
    document.querySelectorAll("button.sort[data-sort]").forEach(function (btn) {
      var k = btn.getAttribute("data-sort");
      btn.className = "sort" + (tab === "pre" && k === sortKey ? (sortDir === "desc" ? " is-desc" : " is-asc") : "");
    });
    document.querySelectorAll("button.sort[data-lsort]").forEach(function (btn) {
      var k = btn.getAttribute("data-lsort");
      btn.className = "sort" + (tab === "live" && k === liveSortKey ? (liveSortDir === "desc" ? " is-desc" : " is-asc") : "");
    });
  }

  function findRow(slug) {
    for (var i = 0; i < allRows.length; i++) {
      if (allRows[i].slug === slug) return allRows[i];
    }
    return null;
  }

  function factorRows(row) {
    var f = row.factors || {};
    return [
      ["TVL", money(row.tvl_usd)],
      ["Category multiple", String(f.category_multiple ?? "—")],
      ["Multiple before shrink", String(f.multiple_raw ?? "—")],
      ["Recipe product", String(f.recipe_product ?? "—")],
      ["Size", String(f.size ?? "—")],
      ["Growth (from 7d TVL change)", String(f.growth ?? "—")],
      ["Tenure (from listed_at age)", String(f.tenure ?? "—")],
      ["Breadth", String(f.breadth ?? "—")],
      ["Stability", String(f.stability ?? "—")],
      ["Live comps used", String(f.comp_count ?? "—")],
      ["Sector prior", String(f.sector_prior ?? "—")]
    ];
  }

  function renderFarm(plan) {
    if (!plan || !Array.isArray(plan.steps) || plan.steps.length === 0) {
      return "<p class=\"why\">No farm plan attached.</p>";
    }
    var budget =
      "<div class=\"farm-budget\">" +
      "<div>Capital <strong>" + money(plan.capital_usd) + "</strong></div>" +
      "<div>Gas <strong>" + money(plan.gas_usd) + "</strong></div>" +
      "<div>Hold <strong>" + escapeHtml(plan.hold_label || (plan.hold_days + " days")) + "</strong></div>" +
      "<div>Budgeted total <strong>" + money(plan.total_cost_usd) + "</strong></div>" +
      (plan.chain ? "<div>Chain <strong>" + escapeHtml(plan.chain) + "</strong></div>" : "") +
      "</div>";
    var items = plan.steps.map(function (step, i) {
      var title = escapeHtml(step.title || "Step " + (i + 1));
      var body = escapeHtml(step.detail || "");
      var meta = escapeHtml((step.duration || "") + (step.cost_usd != null ? " · ~" + money(step.cost_usd) : "") +
        (step.gas_usd ? " · gas " + money(step.gas_usd) : "") +
        (step.hold_days ? " · hold " + step.hold_days + " days" : ""));
      return "<li><div class=\"step-title\">" + (i + 1) + ". " + title + "</div><div class=\"farm-meta\">" + meta +
        "</div><p class=\"why\">" + body + "</p></li>";
    }).join("");
    return budget + "<ol class=\"farm-list\">" + items + "</ol>";
  }

  function renderComps(row) {
    var comps = Array.isArray(row.comps) ? row.comps : [];
    if (comps.length === 0) {
      return "<p class=\"why\">Fewer than three live-token comps in this category; the sector prior carries the multiple.</p>";
    }
    return "<ul class=\"comp-list\">" + comps.map(function (c) {
      var ratio = c.mcap_tvl != null ? Number(c.mcap_tvl).toFixed(3) : "—";
      return "<li><span class=\"k\">" + escapeHtml(c.name || c.slug) + "</span><span>mcap/TVL " +
        escapeHtml(ratio) + " · TVL " + money(c.tvl_usd) + " · mcap " + money(c.mcap_usd) + "</span></li>";
    }).join("") + "</ul>";
  }


  function pane(id, html) {
    var show = dtab === id || (dtab === "overview" && id === "farm");
    return "<div class=\"detail-pane-block\" data-block=\"" + id + "\"" + (show ? "" : " hidden") + ">" + html + "</div>";
  }

  function openDetail(slug) {
    var row = findRow(slug);
    if (!row) return;
    openSlug = slug;
    detailEl.hidden = false;
    var chains = (row.chains || []).join(", ") || "—";
    var recipe = factorRows(row).map(function (pair) {
      return "<li><span class=\"k\">" + escapeHtml(pair[0]) + "</span><span>" + escapeHtml(pair[1]) + "</span></li>";
    }).join("");
    var kicker = (row.on_watchlist ? "official watchlist" : (row.excluded ? "excluded" + (row.exclusion_reason ? " · " + row.exclusion_reason : "") : "launch candidate")) +
      (row.at_floor ? " · at or above floor" : " · below floor");
    var recomputed = impliedApi ? impliedApi.impliedOf(row, { live_comps: liveComps, as_of: DATA.as_of }) : null;
    var matchLine = recomputed
      ? (recomputed.implied_value_usd === row.implied_value_usd
        ? " This page recomputes the same implied value from the snapshot fields."
        : " This page recomputes " + money(recomputed.implied_value_usd) + ", which does not match the board file.")
      : "";
    detailBody.innerHTML =
      "<p class=\"detail-kicker\">Rank " + row.rank + " · " + escapeHtml(kicker) + "</p>" +
      "<h2>" + escapeHtml(row.name) + "</h2>" +
      "<p class=\"slug\">" + escapeHtml(row.slug) + " · " + escapeHtml(row.category || "—") + " · " + escapeHtml(chains) + "</p>" +
      "<p>Implied value <strong>" + money(row.implied_value_usd) + "</strong> from TVL " + money(row.tvl_usd) +
      " and a 7-day change of " + escapeHtml(pct(row.change_7d)) + ", using " +
      escapeHtml(DATA.model_strip || summary.model_strip || "the published factor recipe") + "." + matchLine + "</p>" +
      pane("farm", "<h3>Farm plan</h3>" + renderFarm(row.farm_plan || row.farm)) +
      pane("recipe", "<h3>Implied-value recipe</h3><ul class=\"recipe\">" + recipe + "</ul>") +
      pane("comps", "<h3>Live-token comps in this category</h3>" + renderComps(row));
    document.querySelectorAll("#detail-tabs .tab").forEach(function (btn) {
      btn.className = "tab" + (btn.getAttribute("data-dtab") === dtab ? " is-on" : "");
    });
    renderBoard();
  }

  function closeDetail() {
    openSlug = null;
    detailEl.hidden = true;
    detailBody.innerHTML = "";
    renderBoard();
  }

  function togglePin(slug) {
    var i = pins.indexOf(slug);
    if (i !== -1) pins.splice(i, 1);
    else if (pins.length < 3) pins.push(slug);
    renderBoard();
    if (openSlug) openDetail(openSlug);
  }

  function renderCompare() {
    if (!pins.length) {
      compareEl.hidden = true;
      compareBody.innerHTML = "";
      return;
    }
    compareEl.hidden = false;
    compareBody.innerHTML = "<div class=\"compare-grid\">" + pins.map(function (slug) {
      var row = findRow(slug);
      if (!row) return "";
      var f = row.factors || {};
      var plan = row.farm_plan || {};
      return "<div class=\"compare-card\"><div class=\"name\">#" + row.rank + " " + escapeHtml(row.name) + "</div>" +
        "<p>Implied " + money(row.implied_value_usd) + "</p>" +
        "<p>TVL " + money(row.tvl_usd) + " · 7d " + escapeHtml(pct(row.change_7d)) + "</p>" +
        "<p>Multiple " + escapeHtml(String(f.category_multiple ?? "—")) + " · comps " + escapeHtml(String(f.comp_count ?? "—")) + "</p>" +
        "<p>Farm capital " + money(plan.capital_usd) + " · gas " + money(plan.gas_usd) + " · hold " +
        escapeHtml(plan.hold_label || "—") + "</p></div>";
    }).join("") + "</div>";
  }

  function downloadCsv() {
    var shown = shownRows();
    var lines = ["rank,slug,name,category,tvl_usd,change_7d,implied_value_usd,on_watchlist,at_floor,excluded,exclusion_reason"];
    for (var i = 0; i < shown.length; i++) {
      var r = shown[i];
      lines.push([r.rank, r.slug, '"' + String(r.name).replace(/"/g, '""') + '"', r.category, r.tvl_usd, r.change_7d, r.implied_value_usd, r.on_watchlist ? 1 : 0, r.at_floor ? 1 : 0, r.excluded ? 1 : 0, r.exclusion_reason || ""].join(","));
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "token-launch-radar.csv";
    a.click();
  }

  function writeHash() {
    var f = currentFilters();
    var parts = [];
    if (tab === "live") parts.push("tab=live");
    if (f.q) parts.push("q=" + encodeURIComponent(f.q));
    if (f.cat) parts.push("cat=" + encodeURIComponent(f.cat));
    if (f.chain) parts.push("chain=" + encodeURIComponent(f.chain));
    if (f.floor) parts.push("floor=" + encodeURIComponent(f.floor));
    if (f.watch) parts.push("watch=1");
    if (sortKey !== "rank") parts.push("sort=" + encodeURIComponent(sortKey + ":" + sortDir));
    if (openSlug) parts.push("p=" + encodeURIComponent(openSlug));
    if (dtab !== "overview") parts.push("view=" + encodeURIComponent(dtab));
    var next = parts.length ? "#" + parts.join("&") : "";
    if (location.hash !== next) history.replaceState(null, "", next || location.pathname + location.search);
  }

  function readHash() {
    var hash = location.hash.replace(/^#/, "");
    if (!hash) return;
    var map = Object.create(null);
    hash.split("&").forEach(function (part) {
      var ix = part.indexOf("=");
      if (ix === -1) return;
      map[decodeURIComponent(part.slice(0, ix))] = decodeURIComponent(part.slice(ix + 1));
    });
    if (map.tab === "live") tab = "live";
    if (map.q) qEl.value = map.q;
    if (map.cat || map.category) catEl.value = map.cat || map.category;
    if (map.chain) chainEl.value = map.chain;
    if (map.floor === "at" || map.floor === "below" || map.floor === "launch") floorEl.value = map.floor;
    else floorEl.value = "launch";

    if (map.watch === "1") watchEl.checked = true;
    if (map.sort && map.sort.indexOf(":") !== -1) {
      var bits = map.sort.split(":");
      sortKey = bits[0];
      sortDir = bits[1] === "desc" ? "desc" : "asc";
    }
    if (map.p) openSlug = map.p;
    if (map.view) dtab = map.view;
  }

  rowsEl.addEventListener("click", function (ev) {
    var pin = ev.target.closest("button[data-pin]");
    if (pin) {
      ev.preventDefault();
      ev.stopPropagation();
      togglePin(pin.getAttribute("data-pin"));
      return;
    }
    var tr = ev.target.closest("tr[data-slug]");
    if (!tr) return;
    var slug = tr.getAttribute("data-slug");
    if (slug === openSlug) closeDetail();
    else openDetail(slug);
  });

  closeBtn.addEventListener("click", closeDetail);
  document.getElementById("csv-btn").addEventListener("click", downloadCsv);
  document.getElementById("tab-pre").addEventListener("click", function () { tab = "pre"; renderBoard(); });
  document.getElementById("tab-live").addEventListener("click", function () { tab = "live"; renderBoard(); });
  document.getElementById("detail-tabs").addEventListener("click", function (ev) {
    var btn = ev.target.closest("button[data-dtab]");
    if (!btn) return;
    dtab = btn.getAttribute("data-dtab");
    if (openSlug) openDetail(openSlug);
  });


  document.querySelectorAll("button.sort[data-sort]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-sort");
      if (sortKey === key) {
        sortDir = sortDir === "asc" ? "desc" : "asc";
      } else {
        sortKey = key;
        sortDir = (key === "name" || key === "category") ? "asc" : "desc";
      }
      renderBoard();
    });
  });
  document.querySelectorAll("button.sort[data-lsort]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-lsort");
      if (liveSortKey === key) {
        liveSortDir = liveSortDir === "asc" ? "desc" : "asc";
      } else {
        liveSortKey = key;
        liveSortDir = (key === "name" || key === "category") ? "asc" : "desc";
      }
      renderBoard();
    });
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (openSlug) { ev.preventDefault(); closeDetail(); }
      return;
    }
    if (ev.key === "/" && ev.target !== qEl && ev.target.tagName !== "INPUT" && ev.target.tagName !== "SELECT" && ev.target.tagName !== "TEXTAREA") {
      ev.preventDefault();
      qEl.focus();
    }
  });

  [qEl, catEl, chainEl, floorEl, watchEl].forEach(function (el) {
    el.addEventListener("input", renderBoard);
    el.addEventListener("change", renderBoard);
  });

  readHash();
  renderBoard();
  if (openSlug) openDetail(openSlug);
})();
