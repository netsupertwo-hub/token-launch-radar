// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, filters, a per-protocol detail view and the live-token comparison. No network:
// every byte it shows is in data.js. Hash routing: #p=<slug> opens a detail, #cat=<category>
// filters the board, so a filtered view and a detail view are linkable states.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var state = { q: '', cat: '', chain: '', watch: false, sort: 'value', sel: null };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function $(id) { return document.getElementById(id); }

  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(r, m) {
    var g = Math.min(m.growth_cap, Math.max(m.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var w = g >= 0 ? m.growth_weight_up : m.growth_weight_down;
    var growthMult = 1 + (g / 100) * w;
    var age = r.age_days === null ? m.unknown_age_days : r.age_days;
    var mat = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var chains = 1 + m.chain_step * Math.min(Math.max((r.chains || []).length - 1, 0), m.chain_cap);
    return Math.max(1, Math.round(r.tvl_usd * r.category_multiple * growthMult * mat * chains));
  }

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('cat')) state.cat = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('watch') === '1') state.watch = true;
    if (p.get('sort')) state.sort = p.get('sort');
    if (p.get('p')) state.sel = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.cat) p.set('cat', state.cat);
    if (state.chain) p.set('chain', state.chain);
    if (state.watch) p.set('watch', '1');
    if (state.sort !== 'value') p.set('sort', state.sort);
    if (state.sel) p.set('p', state.sel);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = DATA.rows.filter(function (r) {
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watch && r.tvl_usd < DATA.floor_usd) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var key = state.sort;
    list.sort(function (a, b) {
      var av, bv;
      if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? -Infinity : a.age_days; bv = b.age_days === null ? -Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av !== bv) return bv - av;
      return a.slug < b.slug ? -1 : 1;
    });
    return list;
  }

  function renderStats() {
    var top = DATA.rows[0];
    $('stats').innerHTML =
      '<span>Snapshot <b>' + esc(DATA.as_of) + '</b></span>' +
      '<span>Board <b>' + DATA.board_size + ' rows</b></span>' +
      '<span>Watchlist <b>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</b></span>' +
      '<span>Early rows <b>' + DATA.early_size + '</b></span>' +
      '<span>Top implied <b>' + esc(fmtUsd(top ? top.implied_value_usd : 0)) + '</b></span>';
  }

  function isFiltered() { return !!(state.q || state.cat || state.chain || state.watch); }

  function chainsShort(r, n) {
    var c = r.chains || [];
    if (c.length <= n) return c.join(', ');
    return c.slice(0, n).join(', ') + ' +' + (c.length - n) + ' more';
  }

  // The spotlight follows the current filter, so a filtered view shows its own top three, not the
  // board's. The Top 10 below always shows the board's overall top ten.
  function renderTop3() {
    var list = isFiltered() ? filtered() : DATA.rows;
    var top = list.slice(0, 3);
    $('top3').innerHTML = top.map(function (r) {
      return '<div class="card" data-slug="' + esc(r.slug) + '" tabindex="0"><div class="rk">RANK #' + r.rank + ' · ' +
        esc((r.category || 'Other').toUpperCase()) + '</div><h3>' + esc(r.name) + '</h3><div class="val">' +
        esc(fmtUsd(r.implied_value_usd)) + '</div><div class="meta">TVL ' + esc(fmtUsd(r.tvl_usd)) +
        ' · 7d ' + esc(fmtPct(r.change_7d)) + ' · ' + esc(chainsShort(r, 2)) + '</div><div class="why">' +
        esc(r.why || '') + '</div></div>';
    }).join('');
    $('spotcap').textContent = top.length
      ? (isFiltered() ? 'Top 3 in this view — the filter above changes these cards.' : 'Top 3 overall — filter the board below and these cards follow it.')
      : 'Nothing matches this filter.';
  }

  function renderTop10() {
    $('top10').innerHTML = DATA.rows.slice(0, 10).map(function (r) {
      return '<li data-slug="' + esc(r.slug) + '" tabindex="0"><span class="t10-rank">#' + r.rank + '</span>' +
        '<span class="t10-main"><b>' + esc(r.name) + '</b><span class="t10-why">' + esc(r.why || '') + '</span></span>' +
        '<span class="t10-val num">' + esc(fmtUsd(r.implied_value_usd)) + '</span>' +
        '<span class="t10-tvl num">TVL ' + esc(fmtUsd(r.tvl_usd)) + '</span></li>';
    }).join('');
  }

  function renderOptions() {
    var cats = [], chains = [];
    DATA.rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
      (r.chains || []).forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort(); chains.sort();
    $('cat').innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    $('chain').innerHTML = '<option value="">All chains</option>' + chains.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }

  function renderRows() {
    var list = filtered();
    var max = 1;
    DATA.rows.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    if (!list.length) {
      $('rows').innerHTML = '<tr><td colspan="7"><div class="empty">No protocol matches that filter. Clear the search or pick another category.</div></td></tr>';
    } else {
      $('rows').innerHTML = list.map(function (r) {
        var g = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
        var gc = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
        // Square-root bar scale: on a linear scale rank 10's bar is 8% wide and unreadable; on a
        // root scale it is 28%, so the drop from #1 to #10 is visible instead of invisible.
        var pct = Math.max(4, Math.round(Math.sqrt(r.implied_value_usd / max) * 100));
        return '<tr data-slug="' + esc(r.slug) + '" class="' + (state.sel === r.slug ? 'sel' : '') + (r.rank <= 3 ? ' top3row' : '') + '" tabindex="0">' +
          '<td class="num rankcell">' + r.rank + '</td>' +
          '<td><b>' + esc(r.name) + '</b><br><span class="sub">' + esc((r.chains || []).slice(0, 3).join(', ') || '—') + '</span></td>' +
          '<td><span class="tag">' + esc(r.category || 'Other') + '</span></td>' +
          '<td class="num">' + esc(fmtUsd(r.tvl_usd)) + '</td>' +
          '<td class="num ' + gc + '">' + esc(g) + '</td>' +
          '<td class="num">' + esc(fmtAge(r.age_days)) + '</td>' +
          '<td class="num"><span class="bar"><i style="width:' + pct + '%"></i></span>' + esc(fmtUsd(r.implied_value_usd)) + '</td></tr>';
      }).join('');
    }
    $('count').textContent = list.length + ' of ' + DATA.board_size + ' rows shown';
    renderTop3();
  }

  function renderDetail() {
    var box = $('detail');
    var r = null;
    if (state.sel) DATA.rows.forEach(function (x) { if (x.slug === state.sel) r = x; });
    if (!r) { box.innerHTML = ''; return; }
    var recomputed = impliedOf(r, DATA.model);
    var ok = recomputed === r.implied_value_usd;
    var caveat = r.caveat ? '<p class="caveat">' + esc(r.caveat) + '</p>' : '';
    var steps = (r.farm_steps || []).map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return '<li>' + esc(action) + '<span class="cost">' + esc(tail) + '</span></li>';
    }).join('');
    box.innerHTML =
      '<p class="kicker">DETAIL · RANK #' + r.rank + ' OF ' + DATA.board_size + '</p>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'Other') + ' · ' + esc((r.chains || []).join(', ') || '—') +
      ' · listed ' + esc(r.listed_at || 'unknown') + ' · records no token (no market cap, no CoinGecko id, no symbol)</p>' +
      '<p class="whyline"><strong>Why #' + r.rank + ':</strong> ' + esc(r.why || '') + '</p>' + caveat +
      '<div class="grid">' +
      '<div class="cell"><span>Implied value</span><b>' + esc(fmtUsd(r.implied_value_usd)) + '</b></div>' +
      '<div class="cell"><span>TVL</span><b>' + esc(fmtUsd(r.tvl_usd)) + '</b></div>' +
      '<div class="cell"><span>7-day growth</span><b>' + esc(fmtPct(r.change_7d)) + '</b></div>' +
      '<div class="cell"><span>Age with no token</span><b>' + esc(fmtAge(r.age_days)) + '</b></div></div>' +
      '<h3>How the number is built</h3>' +
      '<div class="mrow"><span>TVL × category multiple (' + r.category_multiple + ')</span><b>' + esc(fmtUsd(Math.round(r.tvl_usd * r.category_multiple))) + '</b></div>' +
      '<div class="mrow"><span>Growth multiplier</span><b>×' + r.growth_multiplier + '</b></div>' +
      '<div class="mrow"><span>Maturity multiplier</span><b>×' + r.maturity_multiplier + '</b></div>' +
      '<div class="mrow"><span>Chain multiplier (' + (r.chains || []).length + ' chains)</span><b>×' + r.chain_multiplier + '</b></div>' +
      '<div class="mrow"><span>Page recomputes the row</span><b>' + esc(fmtUsd(recomputed)) + (ok ? ' — matches board.json' : ' — differs from board.json') + '</b></div>' +
      '<h3 style="margin-top:14px">Farm plan — what to do, what it costs, how long it takes</h3>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="sub" style="margin-top:10px">This is a plan for a token that may never launch. Implied value is the model&rsquo;s claim, not a price and not a promise.</p>';
  }

  function renderLive() {
    $('live-rows').innerHTML = DATA.live.map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b><br><span class="sub">' + esc((r.chains || []).slice(0, 2).join(', ') || '—') + '</span></td>' +
        '<td><span class="tag">' + esc(r.category || 'Other') + '</span></td>' +
        '<td class="num">' + esc(fmtUsd(r.tvl_usd)) + '</td>' +
        '<td class="num">' + esc(fmtUsd(r.mcap_usd)) + '</td></tr>';
    }).join('');
  }

  function select(slug) { state.sel = slug; writeHash(); renderRows(); renderDetail(); }
  function renderAll() { renderStats(); renderTop3(); renderTop10(); renderOptions(); renderRows(); renderDetail(); renderLive(); }

  $('q').value = state.q;
  $('watch').checked = state.watch;
  $('sort').value = state.sort;
  $('q').addEventListener('input', function () { state.q = $('q').value; writeHash(); renderRows(); });
  $('cat').addEventListener('change', function () { state.cat = $('cat').value; writeHash(); renderRows(); });
  $('chain').addEventListener('change', function () { state.chain = $('chain').value; writeHash(); renderRows(); });
  $('watch').addEventListener('change', function () { state.watch = $('watch').checked; writeHash(); renderRows(); });
  $('sort').addEventListener('change', function () { state.sort = $('sort').value; writeHash(); renderRows(); });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-slug]');
    if (t) select(t.getAttribute('data-slug'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest ? e.target.closest('[data-slug]') : null;
    if (t) { e.preventDefault(); select(t.getAttribute('data-slug')); }
  });

  readHash();
  $('q').value = state.q;
  $('watch').checked = state.watch;
  $('sort').value = state.sort;
  renderAll();
  window.addEventListener('hashchange', function () {
    state = { q: '', cat: '', chain: '', watch: false, sort: 'value', sel: null };
    readHash();
    $('q').value = state.q;
    $('watch').checked = state.watch;
    $('sort').value = state.sort;
    renderAll();
  });
  document.getElementById('app').setAttribute('aria-busy', 'false');
})();
