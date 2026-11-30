/* Token launch radar — static board. Reads window.TOKEN_RADAR from ../data.js. No network. */
(function () {
  "use strict";

  var DATA = window.TOKEN_RADAR || null;
  var rowsEl = document.getElementById("rows");
  var emptyEl = document.getElementById("empty");
  var noteEl = document.getElementById("filter-note");
  var detailEl = document.getElementById("detail");
  var detailBody = document.getElementById("detail-body");
  var qEl = document.getElementById("q");
  var catEl = document.getElementById("cat");
  var chainEl = document.getElementById("chain");
  var watchEl = document.getElementById("watch");
  var closeBtn = document.getElementById("close-detail");

  if (!DATA || !Array.isArray(DATA.rows)) {
    if (rowsEl) {
      rowsEl.innerHTML = "";
    }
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
    var sign = n > 0 ? "+" : "";
    return sign + n.toFixed(1) + "%";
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
    out.sort(function (a, b) {
      return a.localeCompare(b);
    });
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
  var categories = uniqueSorted(allRows.map(function (r) { return r.category; }));
  var chains = uniqueSorted(
    allRows.reduce(function (acc, r) {
      var list = Array.isArray(r.chains) ? r.chains : [];
      return acc.concat(list);
    }, [])
  );
  fillSelect(catEl, categories, "All categories");
  fillSelect(chainEl, chains, "All chains");

  var stats = document.getElementById("mast-stats");
  var summary = DATA.summary || {};
  var statPairs = [
    ["On the board", String(allRows.length)],
    ["Watchlist", String(summary.watchlist_on_board ?? allRows.filter(function (r) { return r.on_watchlist; }).length)],
    ["Live comps", String((DATA.live_comps || []).length)],
    ["Model", DATA.model_id || "—"]
  ];
  stats.innerHTML = statPairs
    .map(function (pair) {
      return "<div><dt>" + escapeHtml(pair[0]) + "</dt><dd>" + escapeHtml(pair[1]) + "</dd></div>";
    })
    .join("");

  var modelIdEl = document.getElementById("model-id");
  var asOfEl = document.getElementById("as-of");
  var genEl = document.getElementById("generated-at");
  if (modelIdEl) modelIdEl.textContent = DATA.model_id || "—";
  if (asOfEl) asOfEl.textContent = DATA.as_of || "—";
  if (genEl) genEl.textContent = DATA.generated_at || "—";

  var openSlug = null;

  function currentFilters() {
    return {
      q: (qEl.value || "").trim().toLowerCase(),
      cat: catEl.value,
      chain: chainEl.value,
      watch: !!watchEl.checked
    };
  }

  function matches(row, f) {
    if (f.watch && !row.on_watchlist) return false;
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

  function sparkWidth(change) {
    if (change === null || change === undefined || !isFinite(change)) return 20;
    var clamped = Math.max(-50, Math.min(80, change));
    return Math.round(20 + ((clamped + 50) / 130) * 80);
  }

  function renderBoard() {
    var f = currentFilters();
    var shown = allRows.filter(function (r) { return matches(r, f); });
    rowsEl.innerHTML = shown
      .map(function (r) {
        var watch = r.on_watchlist ? '<span class="pill watch">watch</span>' : "—";
        var open = r.slug === openSlug ? " is-open" : "";
        var width = sparkWidth(r.change_7d);
        return (
          "<tr class=\"" + open + "\" data-slug=\"" + escapeHtml(r.slug) + "\">" +
          "<td class=\"num\">" + r.rank + "</td>" +
          "<td><span class=\"name\">" + escapeHtml(r.name) + "</span><span class=\"slug\">" + escapeHtml(r.slug) + "</span></td>" +
          "<td>" + escapeHtml(r.category || "—") + "</td>" +
          "<td class=\"num\">" + money(r.tvl_usd) + "</td>" +
          "<td class=\"num " + chgClass(r.change_7d) + "\"><span class=\"spark\" style=\"width:" + width + "%;max-width:3.2rem\"></span>" +
          escapeHtml(pct(r.change_7d)) + "</td>" +
          "<td class=\"num\">" + money(r.implied_value_usd) + "</td>" +
          "<td>" + watch + "</td>" +
          "</tr>"
        );
      })
      .join("");
    emptyEl.hidden = shown.length !== 0;
    var bits = [shown.length + " of " + allRows.length + " shown"];
    if (f.watch) bits.push("watchlist only");
    if (f.cat) bits.push(f.cat);
    if (f.chain) bits.push(f.chain);
    if (f.q) bits.push("“" + f.q + "”");
    noteEl.textContent = bits.join(" · ");
    if (openSlug && !shown.some(function (r) { return r.slug === openSlug; })) {
      /* Keep the open detail even if the row is filtered out; just don't highlight it. */
    }
    writeHash();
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
      ["Growth", String(f.growth ?? "—")],
      ["Tenure", String(f.tenure ?? "—")],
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
    var items = plan.steps
      .map(function (step, i) {
        var title = escapeHtml(step.title || "Step " + (i + 1));
        var body = escapeHtml(step.detail || step.body || "");
        var cost = step.cost_usd != null ? " · ~" + money(step.cost_usd) : "";
        var dur = step.duration || step.hold || "";
        var meta = escapeHtml((dur ? dur : "") + cost);
        return (
          "<li><div class=\"step-title\">" + (i + 1) + ". " + title + "</div>" +
          "<div class=\"farm-meta\">" + meta + "</div>" +
          "<p class=\"why\">" + body + "</p></li>"
        );
      })
      .join("");
    var total = plan.total_cost_usd != null ? "<p class=\"farm-meta\">Budgeted capital: " + money(plan.total_cost_usd) + "</p>" : "";
    return total + "<ol class=\"farm-list\">" + items + "</ol>";
  }

  function renderComps(row) {
    var comps = Array.isArray(row.comps) ? row.comps : [];
    if (comps.length === 0) {
      return "<p class=\"why\">Fewer than three live-token comps in this category; the sector prior carries the multiple.</p>";
    }
    return (
      "<ul class=\"comp-list\">" +
      comps
        .map(function (c) {
          var ratio = c.mcap_tvl != null ? Number(c.mcap_tvl).toFixed(3) : "—";
          return (
            "<li><span class=\"k\">" + escapeHtml(c.name || c.slug) + "</span>" +
            "<span>mcap/TVL " + escapeHtml(ratio) + " · TVL " + money(c.tvl_usd) + " · mcap " + money(c.mcap_usd) + "</span></li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }

  function openDetail(slug) {
    var row = findRow(slug);
    if (!row) return;
    openSlug = slug;
    detailEl.hidden = false;
    var chains = (row.chains || []).join(", ") || "—";
    var recipe = factorRows(row)
      .map(function (pair) {
        return "<li><span class=\"k\">" + escapeHtml(pair[0]) + "</span><span>" + escapeHtml(pair[1]) + "</span></li>";
      })
      .join("");
    detailBody.innerHTML =
      "<p class=\"detail-kicker\">Rank " + row.rank + (row.on_watchlist ? " · watchlist" : "") + "</p>" +
      "<h2>" + escapeHtml(row.name) + "</h2>" +
      "<p class=\"slug\">" + escapeHtml(row.slug) + " · " + escapeHtml(row.category || "—") + " · " + escapeHtml(chains) + "</p>" +
      "<p>Implied value <strong>" + money(row.implied_value_usd) + "</strong> from TVL " + money(row.tvl_usd) +
      " and a 7-day change of " + escapeHtml(pct(row.change_7d)) + ".</p>" +
      "<h3>Implied-value recipe</h3>" +
      "<ul class=\"recipe\">" + recipe + "</ul>" +
      "<h3>Live-token comps in this category</h3>" +
      renderComps(row) +
      "<h3>Farm plan</h3>" +
      renderFarm(row.farm_plan || row.farm);
    renderBoard();
  }

  function closeDetail() {
    openSlug = null;
    detailEl.hidden = true;
    detailBody.innerHTML = "";
    renderBoard();
  }

  function writeHash() {
    var f = currentFilters();
    var parts = [];
    if (f.q) parts.push("q=" + encodeURIComponent(f.q));
    if (f.cat) parts.push("cat=" + encodeURIComponent(f.cat));
    if (f.chain) parts.push("chain=" + encodeURIComponent(f.chain));
    if (f.watch) parts.push("watch=1");
    if (openSlug) parts.push("p=" + encodeURIComponent(openSlug));
    var next = parts.length ? "#" + parts.join("&") : "";
    if (location.hash !== next) {
      history.replaceState(null, "", next || location.pathname + location.search);
    }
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
    if (map.q) qEl.value = map.q;
    if (map.cat || map.category) catEl.value = map.cat || map.category;
    if (map.chain) chainEl.value = map.chain;
    if (map.watch === "1") watchEl.checked = true;
    if (map.p) openSlug = map.p;
  }

  rowsEl.addEventListener("click", function (ev) {
    var tr = ev.target.closest("tr[data-slug]");
    if (!tr) return;
    var slug = tr.getAttribute("data-slug");
    if (slug === openSlug) closeDetail();
    else openDetail(slug);
  });

  closeBtn.addEventListener("click", closeDetail);

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (openSlug) {
        ev.preventDefault();
        closeDetail();
      }
      return;
    }
    if (ev.key === "/" && ev.target !== qEl && ev.target.tagName !== "INPUT" && ev.target.tagName !== "SELECT" && ev.target.tagName !== "TEXTAREA") {
      ev.preventDefault();
      qEl.focus();
    }
  });

  [qEl, catEl, chainEl, watchEl].forEach(function (el) {
    el.addEventListener("input", renderBoard);
    el.addEventListener("change", renderBoard);
  });

  readHash();
  renderBoard();
  if (openSlug) openDetail(openSlug);
})();
