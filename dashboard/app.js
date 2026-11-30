// Launch Radar dashboard: static, no network. Reads window.RADAR from ../data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;

  var state = { q: '', category: 'all', chain: 'all', cohort: 'all', growth: 'all', tab: 'board', sort: 'implied', dir: -1, selected: null };

  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var abs = Math.abs(n), sign = n < 0 ? '-' : '';
    if (abs >= 1e9) return sign + '$' + (abs / 1e9).toFixed(abs >= 10e9 ? 1 : 2) + 'B';
    if (abs >= 1e6) return sign + '$' + (abs / 1e6).toFixed(abs >= 100e6 ? 0 : 1) + 'M';
    if (abs >= 1e3) return sign + '$' + (abs / 1e3).toFixed(abs >= 100e3 ? 0 : 1) + 'K';
    return sign + '$' + Math.round(abs);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function age(days) {
    if (days === null || days === undefined) return 'unknown age';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.round(days) + 'd';
  }
  function impliedOf(row) {
    return Math.max(1, Math.round(row.tvl_usd * row.sector_multiple * row.size_adjustment * row.growth_adjustment * row.tenure_adjustment * row.breadth_adjustment));
  }
  function parseStep(s) {
    var cost = '', time = '', text = s;
    var c = s.lastIndexOf(' Cost: ');
    if (c >= 0) {
      text = s.slice(0, c);
      var rest = s.slice(c + 7);
      var t = rest.lastIndexOf('. Time: ');
      if (t >= 0) { cost = rest.slice(0, t); time = rest.slice(t + 8).replace(/\.$/, ''); }
      else cost = rest.replace(/\.$/, '');
    }
    return { text: text, cost: cost, time: time };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function categories() {
    var set = {};
    DATA.rows.forEach(function (r) { set[r.category || 'Uncategorized'] = true; });
    return Object.keys(set).sort();
  }
  function chains() {
    var set = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { set[c] = true; }); });
    return Object.keys(set).sort();
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.cohort !== 'all' && r.cohort !== state.cohort) return false;
      if (state.growth === 'up' && !(r.change_7d > 0)) return false;
      if (state.growth === 'down' && !(r.change_7d < 0)) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function sorted(rows) {
    var key = state.sort, dir = state.dir;
    var copy = rows.slice();
    copy.sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'category') { av = (a.category || '').toLowerCase(); bv = (b.category || '').toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'change') { av = a.change_7d; bv = b.change_7d; }
      else if (key === 'age') { av = a.age_days; bv = b.age_days; }
      else if (key === 'multiple') { av = a.implied_value_usd / a.tvl_usd; bv = b.implied_value_usd / b.tvl_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av === null || av === undefined) av = dir > 0 ? Infinity : -Infinity;
      if (bv === null || bv === undefined) bv = dir > 0 ? Infinity : -Infinity;
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return a.slug < b.slug ? -1 : 1;
    });
    return copy;
  }

  function farmSummary(row) {
    var steps = row.farm_steps || [];
    var n = steps.length;
    var core = parseStep(steps[1] || steps[0] || '');
    var short = core.text ? core.text.replace(/\.$/, '') : 'see plan';
    if (short.length > 132) short = short.slice(0, 129) + '...';
    return n + ' steps · ' + short;
  }

  function writeHash() {
    var p = new URLSearchParams();
    if (state.tab !== 'board') p.set('tab', state.tab);
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.cohort !== 'all') p.set('cohort', state.cohort);
    if (state.growth !== 'all') p.set('growth', state.growth);
    if (state.selected) p.set('p', state.selected);
    var s = p.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }
  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('q')) state.q = p.get('q');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('cohort')) state.cohort = p.get('cohort');
    if (p.get('growth')) state.growth = p.get('growth');
    if (p.get('p')) state.selected = p.get('p');
  }

  function optionList(values, current, allLabel) {
    var sel = el('select');
    sel.appendChild(el('option', { value: 'all', text: allLabel }));
    values.forEach(function (v) {
      var o = el('option', { value: v, text: v });
      if (v === current) o.selected = true;
      sel.appendChild(o);
    });
    if (current === 'all') sel.value = 'all';
    return sel;
  }

  function renderToolbar() {
    var bar = document.getElementById('toolbar');
    bar.innerHTML = '';
    var tabs = el('div', { class: 'seg' },
      el('button', { class: state.tab === 'board' ? 'active' : '', type: 'button', text: 'Board', onclick: function () { state.tab = 'board'; render(); } }),
      el('button', { class: state.tab === 'live' ? 'active' : '', type: 'button', text: 'Live comps', onclick: function () { state.tab = 'live'; state.selected = null; render(); } })
    );
    var search = el('input', { type: 'search', placeholder: 'Search name, slug or chain', value: state.q, 'aria-label': 'Search' });
    search.addEventListener('input', function () { state.q = search.value; render(); });
    var cat = optionList(categories(), state.category, 'All categories');
    cat.setAttribute('aria-label', 'Category');
    cat.addEventListener('change', function () { state.category = cat.value; render(); });
    var ch = optionList(chains(), state.chain, 'All chains');
    ch.setAttribute('aria-label', 'Chain');
    ch.addEventListener('change', function () { state.chain = ch.value; render(); });
    var cohort = optionList(['watchlist', 'extended'], state.cohort, 'All cohorts');
    cohort.setAttribute('aria-label', 'Cohort');
    cohort.addEventListener('change', function () { state.cohort = cohort.value; render(); });
    var growth = optionList(['up', 'down'], state.growth, 'Any 7d change');
    growth.setAttribute('aria-label', 'Seven-day change');
    if (state.growth === 'up') growth.value = 'up';
    if (state.growth === 'down') growth.value = 'down';
    growth.addEventListener('change', function () { state.growth = growth.value; render(); });
    var clear = el('button', { type: 'button', text: 'Clear filters', onclick: function () {
      state.q = ''; state.category = 'all'; state.chain = 'all'; state.cohort = 'all'; state.growth = 'all'; render();
    } });
    bar.appendChild(tabs);
    bar.appendChild(search);
    bar.appendChild(cat);
    bar.appendChild(ch);
    bar.appendChild(cohort);
    bar.appendChild(growth);
    bar.appendChild(clear);
  }

  function renderMeta() {
    var asOf = DATA.as_of;
    document.getElementById('meta').textContent =
      'Snapshot ' + asOf + ' · model ' + DATA.model_version + ' · ' +
      DATA.watchlist_size + '/' + DATA.watchlist_size + ' watchlist covered · ' +
      DATA.extended_size + ' extended · ' + DATA.board_size + ' rows';
  }

  function header(key, label, cls) {
    var th = el('th', { text: label, class: cls || '' });
    if (state.sort === key) th.setAttribute('aria-sort', state.dir < 0 ? 'descending' : 'ascending');
    th.addEventListener('click', function () {
      if (state.sort === key) state.dir *= -1;
      else { state.sort = key; state.dir = key === 'name' || key === 'category' ? 1 : -1; }
      render();
    });
    return th;
  }

  function renderBoard(rows) {
    var main = document.getElementById('board');
    main.innerHTML = '';
    main.setAttribute('aria-busy', 'false');
    if (state.tab === 'live') {
      main.appendChild(el('p', { class: 'note', text: 'These protocols already record a token. The board does not rank them; their market cap / TVL ratios are the comps behind the category multiples. Values below are the market’s, not the model’s.' }));
      var lt = el('table', { class: 'live-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Protocol' }), el('th', { text: 'Category' }), el('th', { class: 'num', text: 'TVL' }), el('th', { class: 'num', text: 'Market cap' }), el('th', { class: 'num', text: 'Cap / TVL' }), el('th', { class: 'num', text: '7d' }))),
        el('tbody', null, (DATA.live || []).map(function (r) {
          var ratio = r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + '×' : 'n/a';
          return el('tr', null,
            el('td', null, el('span', { class: 'name', text: r.name }), el('span', { class: 'sub', text: (r.chains || []).slice(0, 3).join(' · ') })),
            el('td', { text: r.category || '—' }),
            el('td', { class: 'num', text: money(r.tvl_usd) }),
            el('td', { class: 'num', text: money(r.mcap_usd) }),
            el('td', { class: 'num', text: ratio }),
            el('td', { class: 'num ' + (r.change_7d > 0 ? 'up' : r.change_7d < 0 ? 'down' : ''), text: pct(r.change_7d) })
          );
        }))
      );
      main.appendChild(lt);
      return;
    }
    if (!rows.length) {
      main.appendChild(el('p', { class: 'empty', text: 'No protocols match these filters.' }));
      return;
    }
    var body = el('tbody', null, rows.map(function (r) {
      var chg = r.change_7d > 0 ? 'up' : r.change_7d < 0 ? 'down' : '';
      var tr = el('tr', { 'data-slug': r.slug, class: r.slug === state.selected ? 'selected' : '' },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null,
          el('span', { class: 'name', text: r.name }),
          el('span', { class: 'sub' }, r.category || 'Uncategorized', ' · ', (r.chains || []).slice(0, 2).join(', ') || 'no chain named')
        ),
        el('td', { class: 'num implied', text: money(r.implied_value_usd) }),
        el('td', { class: 'num', text: (r.implied_value_usd / r.tvl_usd).toFixed(2) + '×' }),
        el('td', { class: 'num', text: money(r.tvl_usd) }),
        el('td', { class: 'num ' + chg, text: pct(r.change_7d) }),
        el('td', { class: 'num', text: age(r.age_days) }),
        el('td', null,
          el('span', { class: 'chip ' + (r.cohort === 'watchlist' ? 'watch' : 'ext'), text: r.cohort === 'watchlist' ? 'watchlist' : 'extended' })
        ),
        el('td', { class: 'farm-preview', text: farmSummary(r) })
      );
      tr.addEventListener('click', function () {
        state.selected = state.selected === r.slug ? null : r.slug;
        render();
      });
      return tr;
    }));
    main.appendChild(el('table', { 'aria-label': 'Ranked board' },
      el('thead', null, el('tr', null,
        header('implied', 'Rank', 'num'),
        header('name', 'Protocol'),
        header('implied', 'Implied', 'num'),
        header('multiple', 'IV / TVL', 'num'),
        header('tvl', 'TVL', 'num'),
        header('change', '7d', 'num'),
        header('age', 'Age', 'num'),
        header('category', 'Cohort'),
        el('th', { text: 'Farm plan' })
      )),
      body
    ));
  }

  function renderKpis(rows) {
    var elp = document.getElementById('kpis');
    if (state.tab === 'live') {
      elp.textContent = (DATA.live || []).length + ' live-token protocols with a market cap, shown for context, not ranked.';
      return;
    }
    var sum = 0, i;
    for (i = 0; i < rows.length; i++) sum += rows[i].implied_value_usd;
    var filters = [];
    if (state.q) filters.push('search “' + state.q + '”');
    if (state.category !== 'all') filters.push('category ' + state.category);
    if (state.chain !== 'all') filters.push('chain ' + state.chain);
    if (state.cohort !== 'all') filters.push(state.cohort);
    if (state.growth === 'up') filters.push('7d rising');
    if (state.growth === 'down') filters.push('7d falling');
    var label = filters.length ? 'Filtered: ' + filters.join(' · ') + ' — ' : '';
    elp.textContent = label + rows.length + ' of ' + DATA.board_size + ' protocols · ' + money(sum) + ' combined implied value';
  }

  function renderDetail() {
    var side = document.getElementById('detail');
    var row = null;
    if (state.tab === 'board' && state.selected) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) { row = DATA.rows[i]; break; }
    }
    document.body.classList.toggle('split', !!row);
    if (!row) { side.hidden = true; side.innerHTML = ''; return; }
    side.hidden = false;
    side.innerHTML = '';
    var recomputed = impliedOf(row);
    var match = recomputed === row.implied_value_usd;
    var recipe = el('ul', { class: 'recipe' },
      el('li', null, el('span', { text: 'TVL' }), el('span', { text: money(row.tvl_usd) })),
      el('li', null, el('span', { text: 'Category multiple (' + (row.category || 'other') + ', ' + row.sector + ')' }), el('span', { text: row.sector_multiple.toFixed(3) + '×' })),
      el('li', null, el('span', { text: 'Size adjustment' }), el('span', { text: row.size_adjustment.toFixed(3) })),
      el('li', null, el('span', { text: 'Growth adjustment' }), el('span', { text: row.growth_adjustment.toFixed(3) })),
      el('li', null, el('span', { text: 'Tenure adjustment' }), el('span', { text: row.tenure_adjustment.toFixed(3) })),
      el('li', null, el('span', { text: 'Breadth adjustment' }), el('span', { text: row.breadth_adjustment.toFixed(3) })),
      el('li', { class: 'total' }, el('span', { text: 'Implied value' }), el('span', { text: money(row.implied_value_usd) }))
    );
    var steps = el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
      var p = parseStep(s);
      var item = el('li', null, p.text);
      if (p.cost || p.time) item.appendChild(el('span', { class: 'step-meta', text: [p.cost ? 'Cost: ' + p.cost : '', p.time ? 'Time: ' + p.time : ''].filter(Boolean).join(' · ') }));
      return item;
    }));
    side.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('h2', { text: row.name }),
        el('p', { class: 'sub' },
          el('span', { class: 'chip ' + (row.cohort === 'watchlist' ? 'watch' : 'ext'), text: row.cohort }),
          ' ', row.category || 'Uncategorized', ' · rank ', String(row.rank),
          ' · listed ', row.listed_at || 'unknown', ' (', age(row.age_days), ')'
        )
      ),
      el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { state.selected = null; render(); } })
    ));
    side.appendChild(el('p', { class: 'iv-hero', text: money(row.implied_value_usd) }));
    var chainList = row.chains || [];
    var chainText = chainList.length <= 3 ? chainList.join(', ') : chainList.slice(0, 3).join(', ') + ' +' + (chainList.length - 3) + ' more';
    side.appendChild(el('p', { class: 'iv-sub', text: money(row.tvl_usd) + ' TVL · ' + (row.implied_value_usd / row.tvl_usd).toFixed(2) + '× multiple · 7d ' + pct(row.change_7d) + ' · ' + (chainText || 'no chain named') }));
    side.appendChild(el('p', { class: 'match', text: match ? 'The page recomputes this implied value from the same inputs and it matches the board.' : 'Recomputed value ' + money(recomputed) + ' differs from the board — treat the board figure as the entry’s claim.' }));
    side.appendChild(el('h3', { text: 'Value recipe' }));
    side.appendChild(recipe);
    side.appendChild(el('h3', { text: 'Farm plan' }));
    side.appendChild(steps);
    side.appendChild(el('p', { class: 'note', text: 'The snapshot records no token for this protocol (no market cap, CoinGecko id or symbol). That is not proof it has none. Implied value is this entry’s claim, not a promise of an airdrop.' }));
  }

  function render() {
    var rows = state.tab === 'board' ? sorted(filtered()) : [];
    renderMeta();
    renderToolbar();
    renderKpis(state.tab === 'board' ? rows : []);
    renderBoard(rows);
    renderDetail();
    writeHash();
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) { state.selected = null; render(); }
    if (e.key !== 'j' && e.key !== 'k') return;
    if (state.tab !== 'board') return;
    var rows = sorted(filtered());
    if (!rows.length) return;
    var i = 0;
    if (state.selected) for (i = 0; i < rows.length; i++) if (rows[i].slug === state.selected) break;
    if (state.selected === null) i = e.key === 'j' ? 0 : rows.length - 1;
    else i = e.key === 'j' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
    state.selected = rows[i].slug;
    render();
    var node = document.querySelector('tr[data-slug="' + state.selected + '"]');
    if (node) node.scrollIntoView({ block: 'nearest' });
  });

  window.addEventListener('hashchange', function () {
    readHash();
    render();
  });
  readHash();
  render();
})();
