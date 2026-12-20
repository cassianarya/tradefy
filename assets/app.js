/* ============================================================
   Tradefy — user app (login, market, trades, holdings, account)
   ============================================================ */
(function () {
  'use strict';
  const TFX = window.TFX, U = TFX.U, Feed = TFX.Feed, Store = TFX.Store, Engine = TFX.Engine, Api = TFX.Api;
  const root = document.getElementById('root');

  const S = {
    accId: null, tab: 'market', marketTab: 'ALL', search: '', sym: null,
    tf: 300, side: 'BUY', lots: 1, otype: 'MARKET', limit: '',
    tradesTab: 'ACTIVE', holdTab: 'ACTIVE', optUnder: null, accView: 'main', busy: false
  };
  const TFS = [{ l: '1m', v: 60 }, { l: '5m', v: 300 }, { l: '15m', v: 900 }, { l: '1h', v: 3600 }, { l: '1D', v: 86400 }];
  let live = [], chart = null, painted = false;

  /* ---------------- helpers ---------------- */
  function dec(sym) { return Feed.get(sym).dec; }
  function bal() { return Engine.acc(S.accId); }
  function online() { return !!(Api && Api.enabled && Store.remote); }
  function hideBoot() {
    const b = document.getElementById('boot');
    if (b) b.remove();
  }

  /* quote cache: one evaluation per symbol per tick, not per DOM node */
  let qCache = {}, qBucket = 0;
  function quote(sym) {
    const bucket = Math.floor(Date.now() / 900);
    if (bucket !== qBucket) { qCache = {}; qBucket = bucket; }
    const hit = qCache[sym];
    if (hit) return hit;
    const d = dec(sym), c = Feed.change(sym), r = Feed.dayRange(sym);
    const tick = Math.pow(10, -d);
    const spread = Math.max(tick, c.ltp * 0.00016);
    const rd = function (v) { return Math.round(v / tick) * tick; };
    const q = { ltp: c.ltp, chg: c.chg, pct: c.pct, prev: c.prevClose, high: r.high, low: r.low, bid: rd(c.ltp - spread / 2), ask: rd(c.ltp + spread / 2), dec: d };
    qCache[sym] = q;
    return q;
  }
  function toast(msg, kind) { TFX.toast(msg, kind); }

  function ico(name) {
    const p = {
      market: '<path d="M3 17l6-6 4 4 7-7"/><path d="M14 8h6v6"/>',
      trade: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
      hold: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/>',
      user: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0115 0"/>',
      bell: '<path d="M18 9a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.5 20a2 2 0 003 0"/>',
      out: '<path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
      chev: '<path d="M9 6l6 6-6 6"/>',
      back: '<path d="M15 18l-6-6 6-6"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
      star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
      gauge: '<path d="M12 14l4-4"/><path d="M4.5 18a9 9 0 1115 0"/><circle cx="12" cy="14" r="1.4"/>',
      chart: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15l3.5-5 3 3L20 7"/>',
      bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 21h18"/>'
    }[name] || '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  /* ---------------- login ---------------- */
  function loginHTML() {
    const conn = Api && Api.enabled
      ? '<div class="lg-demo" id="connNote">Connected to the desk. Your trades are shared.</div>'
      : '<div class="lg-demo">Demo account &nbsp;<b>TD1001</b> / <b>trade123</b></div>';
    return `
<div class="login">
  <div class="lg-card">
    <div class="lg-brand">
      <div class="logo">${ico('chart')}</div>
      <div><div class="lg-name">Tradefy</div><div class="lg-sub">Virtual trading terminal</div></div>
    </div>
    <label class="fld"><span>Client ID or email</span><input class="inp" id="lgId" autocomplete="username" placeholder="e.g. TD1001" /></label>
    <label class="fld"><span>Password</span><input class="inp" id="lgPass" type="password" autocomplete="current-password" placeholder="••••••••" /></label>
    <div class="lg-err" id="lgErr"></div>
    <button class="btn primary block" id="lgGo">Log in</button>
    ${conn}
    <div class="lg-note">Accounts are issued by the desk. There is no self sign-up.</div>
    <a class="lg-admin" href="admin.html">Desk control &rarr;</a>
    <a class="lg-admin" href="download.html" style="color:#8fb6ff">Download project files &darr;</a>
  </div>
</div>`;
  }
  function bindLogin() {
    const id = document.getElementById('lgId'), pass = document.getElementById('lgPass'), err = document.getElementById('lgErr'), btn = document.getElementById('lgGo');
    async function go() {
      err.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Logging in…';
      try {
        if (Api && Api.enabled) {
          const r = await Api.login(id.value.trim(), pass.value);
          Store.remote = true;
          const state = await Api.stateOrNull();
          if (state) Store.apply(state);
          S.accId = r.account.id;
        } else {
          const r = Engine.login(id.value, pass.value);
          if (!r.ok) { err.textContent = r.message; return; }
          S.accId = r.account.id;
        }
        S.tab = 'market'; S.sym = null;
        Store.setSession({ accId: S.accId, at: Date.now() });
        render();
      } catch (e) {
        err.textContent = e.message || 'Could not log in.';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Log in';
      }
    }
    btn.addEventListener('click', go);
    pass.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    id.addEventListener('keydown', function (e) { if (e.key === 'Enter') pass.focus(); });
  }

  /* ---------------- shell ---------------- */
  function shellHTML() {
    const a = bal();
    const tabs = [['market', 'Market', 'market'], ['trades', 'Trades', 'trade'], ['holdings', 'Holdings', 'hold'], ['account', 'Account', 'user']];
    return `
<div class="app">
  <div class="topbar">
    <div class="brand"><div class="logo">${ico('chart')}</div>
      <div><div class="bname">Tradefy</div><div class="btag">Paper Desk</div></div>
    </div>
    <div class="spacer"></div>
    <button class="iconbtn" data-act="go-account" title="${U.esc(a.name)}">${ico('user')}</button>
    <button class="iconbtn stackbadge" data-act="go-notif" title="Notifications">${ico('bell')}</button>
    <button class="iconbtn" data-act="logout" title="Sign out">${ico('out')}</button>
  </div>
  <div class="wrap">${connBar()}</div>
  <div class="wrap">${bodyHTML()}</div>
  <nav class="tabbar">
    ${tabs.map(function (t) {
      return `<button class="${S.tab === t[0] ? 'on' : ''}" data-act="tab" data-v="${t[0]}">${ico(t[2])}<span>${t[1]}</span></button>`;
    }).join('')}
  </nav>
</div>`;
  }

  function connBar() {
    if (!Api || !Api.enabled) return '';
    if (Store.remote) return '<div class="hint" style="display:flex;align-items:center;gap:6px;padding:6px 2px 0"><span class="livedot"><i></i>Connected</span><span>&middot; shared with the desk</span></div>';
    return '<div class="hint" style="color:#f5d072;padding:6px 2px 0">Server unreachable &middot; showing saved data, orders will not be shared</div>';
  }

  function bodyHTML() {
    if (S.tab === 'market') return marketHTML();
    if (S.tab === 'trades') return tradesHTML();
    if (S.tab === 'holdings') return holdingsHTML();
    return accountHTML();
  }

  /* ---------------- market ---------------- */
  function marketHTML() {
    const mk = [['ALL', 'All Market'], ['MCX', 'MCX'], ['NSE', 'NSE'], ['OPTIONS', 'Options']];
    let mid = '';
    if (S.marketTab === 'OPTIONS') {
      mid = S.optUnder ? chainHTML() : optionsHomeHTML();
    } else {
      mid = `
      <div class="searchbox">${ico('search')}<input id="msearch" placeholder="Search &amp; discover" value="${U.esc(S.search)}" /></div>
      <div id="mlistbox">${listHTML()}</div>`;
    }
    return `
  <div class="tabs">${mk.map(function (m) {
      return `<button class="${S.marketTab === m[0] ? 'on' : ''}" data-act="mtab" data-v="${m[0]}">${m[1]}</button>`;
    }).join('')}</div>
  <div class="market-grid">
    <div>
      ${watchHTML()}
      ${mid}
    </div>
    ${S.sym ? detailHTML() : '<div class="detail"><div class="empty">Pick an instrument to see the live candle chart.</div></div>'}
  </div>`;
  }

  function watchHTML() {
    const a = bal();
    const w = (a.watch || []).filter(function (s) { return Feed.get(s); });
    if (!w.length) return '';
    return `<div class="sectitle" style="margin-top:12px">Watchlist</div>
    <div class="chips" style="margin-bottom:4px">${w.map(function (s) {
      const q = quote(s);
      return `<button class="chip ${S.sym === s ? 'on' : ''}" data-act="sym" data-v="${U.esc(s)}">${U.esc(s)} <span class="${U.cls(q.pct)}">${U.signed(q.pct, 1)}%</span></button>`;
    }).join('')}</div>`;
  }

  function listHTML() {
    let list = S.search ? Feed.search(S.search) : Feed.list(S.marketTab);
    if (S.marketTab !== 'ALL' && S.search) list = list.filter(function (i) { return i.ex === S.marketTab || i.ex === 'OPTIONS'; });
    if (!list.length) return '<div class="empty">No instrument matches that search.</div>';
    const rows = list.map(function (i) {
      const q = quote(i.sym);
      return `
      <div class="mrow ${S.sym === i.sym ? 'on' : ''}" data-act="sym" data-v="${U.esc(i.sym)}">
        <div class="mrow-l">
          <div class="msym">${U.esc(i.sym)}</div>
          <div class="mexp">${U.esc(Feed.expiry(i.sym))}</div>
          <div class="mchg ${U.cls(q.chg)}" data-qsym="${U.esc(i.sym)}" data-qf="chgline">Chg: ${U.signed(q.chg, i.dec)} (${U.signed(q.pct, 1)}%)</div>
        </div>
        <div class="mrow-r">
          <button class="qbtn sell" data-act="quick" data-sym="${U.esc(i.sym)}" data-side="SELL"><span>Sell</span><b data-qsym="${U.esc(i.sym)}" data-qf="bid">${U.fmt(q.bid, i.dec)}</b></button>
          <button class="qbtn buy" data-act="quick" data-sym="${U.esc(i.sym)}" data-side="BUY"><span>Buy</span><b data-qsym="${U.esc(i.sym)}" data-qf="ask">${U.fmt(q.ask, i.dec)}</b></button>
        </div>
      </div>
      <div class="mmeta">
        <span>High: <b data-qsym="${U.esc(i.sym)}" data-qf="high">${U.fmt(q.high, i.dec)}</b></span>
        <span>Low: <b data-qsym="${U.esc(i.sym)}" data-qf="low">${U.fmt(q.low, i.dec)}</b></span>
        <span>Ltp: <b class="${U.cls(q.chg)}" data-qsym="${U.esc(i.sym)}" data-qf="ltp">${U.fmt(q.ltp, i.dec)}</b></span>
        <span style="margin-left:auto">Lot ${i.lot}</span>
      </div>`;
    }).join('');
    return '<div class="mlist">' + rows + '</div>';
  }

  function optionsHomeHTML() {
    return `
    <div class="sectitle" style="margin-top:14px">Indices Option Chain</div>
    <div class="opgrid">
      <button class="opcard" data-act="chain" data-v="NIFTY">${ico('chart')}<div class="oc-n">NIFTY</div><div class="oc-s">Option Chain</div></button>
      <button class="opcard" data-act="chain" data-v="BANKNIFTY">${ico('bank')}<div class="oc-n">BANK NIFTY</div><div class="oc-s">Option Chain</div></button>
    </div>
    <div class="sectitle">How it works</div>
    <div class="card pad hint">Pick a strike to trade a CE or PE. Options are cash-settled paper contracts; the full premium is blocked, so size positions accordingly.</div>`;
  }

  function chainHTML() {
    const c = Feed.chain(S.optUnder);
    const rows = c.rows.map(function (r) {
      return `<tr class="${r.atm ? 'atm' : ''}">
        <td class="ce" data-act="opt" data-v="${U.esc(r.ceSym)}" style="color:#7ff0c4">${U.fmt(r.ce, 2)}</td>
        <td class="ce ${U.cls(r.ceChg)}" data-act="opt" data-v="${U.esc(r.ceSym)}">${U.signed(r.ceChg, 2)}</td>
        <td class="strike">${U.fmt(r.strike, 0)}</td>
        <td class="pe ${U.cls(r.peChg)}" data-act="opt" data-v="${U.esc(r.peSym)}">${U.signed(r.peChg, 2)}</td>
        <td class="pe" data-act="opt" data-v="${U.esc(r.peSym)}" style="color:#ffa9b5">${U.fmt(r.pe, 2)}</td>
      </tr>`;
    }).join('');
    return `
    <div class="pagehead"><button class="iconbtn" data-act="chain" data-v="">${ico('back')}</button><h1>${S.optUnder} Option Chain</h1></div>
    <div class="hint" style="margin-bottom:10px">Spot ${U.fmt(c.spot, 2)} &middot; Expiry ${Feed.expiry(S.optUnder + ' 0 CE')} &middot; Step ${c.step}</div>
    <div class="tbl-wrap"><table class="chain">
      <thead><tr><th style="text-align:right">CE LTP</th><th style="text-align:right">CE Chg</th><th style="text-align:center">Strike</th><th style="text-align:right">PE Chg</th><th style="text-align:right">PE LTP</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <div class="hint" style="margin-top:10px">Tap any premium to open its live candle chart and place an order.</div>`;
  }

  /* ---------------- instrument detail ---------------- */
  function detailHTML() {
    const sym = S.sym, inst = Feed.get(sym), q = quote(sym), a = bal();
    const st = Engine.stats(S.accId);
    const inWatch = (a.watch || []).indexOf(sym) > -1;
    const notional = q.ltp * inst.lot * S.lots;
    const margin = Feed.isOption(sym) ? notional : notional * (Store.db.settings.marginPct / 100);
    return `
  <div class="detail open" id="detailPane">
    <div class="dhead">
      <button class="iconbtn dback" data-act="close-detail">${ico('back')}</button>
      <div style="flex:1"><div class="dname">${U.esc(sym)}</div><div class="dex">${U.esc(inst.name)} &middot; ${inst.ex} &middot; Expiry ${U.esc(Feed.expiry(sym))}</div></div>
      <button class="iconbtn" data-act="watch" data-v="${U.esc(sym)}" title="Watchlist" style="${inWatch ? 'color:#f0b90b' : ''}">${ico('star')}</button>
    </div>
    <div class="dprice">
      <div class="big ${U.cls(q.chg)}" data-qsym="${U.esc(sym)}" data-qf="ltp">${U.fmt(q.ltp, q.dec)}</div>
      <div class="chg ${U.cls(q.chg)}" data-qsym="${U.esc(sym)}" data-qf="chgline">${U.signed(q.chg, q.dec)} (${U.signed(q.pct, 2)}%)</div>
      <div style="margin-left:auto"><span class="livedot"><i></i>Live</span></div>
    </div>
    <div class="chartwrap">
      <div class="chips" style="padding:4px 8px 6px">${TFS.map(function (t) {
      return `<button class="chip ${S.tf === t.v ? 'on' : ''}" data-act="tf" data-v="${t.v}">${t.l}</button>`;
    }).join('')}</div>
      <canvas class="chart" id="pxchart"></canvas>
    </div>
    <div class="card" style="margin-top:10px">
      <div class="srow"><span class="k">Day open</span><span class="v" data-qsym="${U.esc(sym)}" data-qf="open">${U.fmt(q.prev, q.dec)}</span></div>
      <div class="srow"><span class="k">High</span><span class="v" data-qsym="${U.esc(sym)}" data-qf="high">${U.fmt(q.high, q.dec)}</span></div>
      <div class="srow"><span class="k">Low</span><span class="v" data-qsym="${U.esc(sym)}" data-qf="low">${U.fmt(q.low, q.dec)}</span></div>
      <div class="srow"><span class="k">Prev close</span><span class="v">${U.fmt(q.prev, q.dec)}</span></div>
      <div class="srow"><span class="k">Lot size</span><span class="v">${inst.lot}</span></div>
      <div class="srow"><span class="k">Brokerage / lot</span><span class="v">${U.inr(Engine.feeFor(sym), 2)}</span></div>
    </div>
    <div class="card pad ticket">
      <div class="side-toggle">
        <button class="${S.side === 'BUY' ? 'on-buy' : ''}" data-act="side" data-v="BUY">Buy / Long</button>
        <button class="${S.side === 'SELL' ? 'on-sell' : ''}" data-act="side" data-v="SELL">Sell / Short</button>
      </div>
      <div class="formrow" style="margin-top:12px">
        <label class="fld"><span>Lots</span><div class="stepper"><button data-act="lots" data-v="-1">&minus;</button><input class="inp" id="lotIn" inputmode="numeric" value="${S.lots}" /><button data-act="lots" data-v="1">+</button></div></label>
        <label class="fld"><span>Order type</span><div class="seg">
          <button class="${S.otype === 'MARKET' ? 'on' : ''}" data-act="otype" data-v="MARKET">Market</button>
          <button class="${S.otype === 'LIMIT' ? 'on' : ''}" data-act="otype" data-v="LIMIT">Limit</button>
        </div></label>
      </div>
      ${S.otype === 'LIMIT' ? `<label class="fld"><span>Limit price</span><input class="inp" id="limIn" inputmode="decimal" value="${S.limit || U.fmt(q.ltp, q.dec)}" /></label>` : ''}
      <div class="srow" style="padding-left:0;padding-right:0"><span class="k">Order value</span><span class="v">${U.inr(notional, 2)}</span></div>
      <div class="srow" style="padding-left:0;padding-right:0"><span class="k">Margin required (${Store.db.settings.marginPct}%)</span><span class="v">${U.inr(margin, 0)}</span></div>
      <div class="srow" style="padding-left:0;padding-right:0"><span class="k">Margin available</span><span class="v">${U.inr(st.marginAvail, 2)}</span></div>
      <button class="btn ${S.side === 'BUY' ? 'buy' : 'sell'} block" style="margin-top:12px" data-act="place" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Placing…' : S.side + ' ' + S.lots + ' lot' + (S.lots > 1 ? 's' : '') + ' ' + U.esc(sym)}</button>
    </div>
    <div class="detail-foot hint" style="text-align:center;padding-bottom:18px">Prices are simulated for practice. No real money.</div>
  </div>`;
  }

  /* ---------------- trades ---------------- */
  function tradesHTML() {
    const list = Engine.trades(S.accId);
    const groups = {
      PENDING: list.filter(function (t) { return t.status === 'PENDING'; }),
      ACTIVE: list.filter(function (t) { return t.status === 'ACTIVE'; }),
      CLOSED: list.filter(function (t) { return t.status === 'CLOSED'; })
    };
    const cur = groups[S.tradesTab] || [];
    const tabs = [['PENDING', 'Pending'], ['ACTIVE', 'Active'], ['CLOSED', 'Close']];
    let body = '';
    if (!cur.length) body = '<div class="empty">' + ico('trade') + '<div>Empty data</div><div class="hint" style="margin-top:6px">Place an order from the Market tab.</div></div>';
    else body = '<div class="tbl-wrap"><div>' + cur.map(tradeRowHTML).join('') + '</div></div>';
    return `
  <div class="pagehead"><h1>Trades</h1><div style="flex:1"></div><span class="hint">${list.length} total</span></div>
  <div class="tabs">${tabs.map(function (t) {
      return `<button class="${S.tradesTab === t[0] ? 'on' : ''}" data-act="ttab" data-v="${t[0]}">${t[1]}${groups[t[0]] ? ' (' + groups[t[0]].length + ')' : ''}</button>`;
    }).join('')}</div>
  ${body}`;
  }

  function tradeRowHTML(t) {
    const ltp = Feed.price(t.symbol);
    const dir = t.side === 'BUY' ? 1 : -1;
    const pnl = t.status === 'ACTIVE' ? (ltp - t.entry) * dir * t.mult * t.lots : (t.pnl || 0);
    const pct = t.margin ? (pnl / t.margin) * 100 : 0;
    const statusPill = t.status === 'ACTIVE' ? '' : t.status === 'PENDING' ? '<span class="pill pend">Pending</span>' : '<span class="pill closed">Closed</span>';
    const mid = t.status === 'PENDING'
      ? `<span>Limit ${U.fmt(t.limit, t.dec)}</span><span>Ltp ${U.fmt(ltp, t.dec)}</span><span>${U.time(t.createdAt)}</span>`
      : `<span>Entry ${U.fmt(t.entry, t.dec)}</span><span>Ltp <b data-tid="${t.id}" data-tf="ltp">${U.fmt(ltp, t.dec)}</b></span><span>${t.lots} lot${t.lots > 1 ? 's' : ''} &middot; ${t.mult}/lot</span>`;
    const act = t.status === 'ACTIVE'
      ? `<button class="btn sm danger" data-act="close" data-v="${t.id}">Close</button>`
      : t.status === 'PENDING' ? `<button class="btn sm" data-act="cancel" data-v="${t.id}">Cancel</button>` : `<span class="hint">${t.exit ? 'Exited ' + U.fmt(t.exit, t.dec) : ''} &middot; ${U.day(t.closedAt || t.createdAt)}</span>`;
    return `
    <div class="trow">
      <div class="trow-top">
        <span class="tsym">${U.esc(t.symbol)}</span>
        <span class="pill ${t.side === 'BUY' ? 'buy' : 'sell'}">${t.side}</span>
        ${statusPill}
        <span style="flex:1"></span>
        <span class="hint">#${t.id}</span>
      </div>
      <div class="trow-mid">${mid}</div>
      <div class="trow-bot">
        <div><span class="pnl ${U.cls(pnl)}" data-tid="${t.id}" data-tf="pnl">${U.signedInr(pnl)}</span>
          <span class="hint" data-tid="${t.id}" data-tf="pct">(${U.signed(pct, 2)}%)</span></div>
        ${act}
      </div>
    </div>`;
  }

  /* ---------------- holdings ---------------- */
  function holdingsHTML() {
    const st = Engine.stats(S.accId);
    const tabs = [['ACTIVE', 'Active'], ['CLOSED', 'Close']];
    let body;
    if (S.holdTab === 'ACTIVE') {
      const hs = Engine.holdings(S.accId);
      body = `
      <div class="card">
        <div class="srow"><span class="k">Ledger Balance</span><span class="v" data-st="ledger">${U.fmt(st.ledger)}</span></div>
        <div class="srow"><span class="k">Margin Available</span><span class="v" data-st="marginAvail">${U.fmt(st.marginAvail)}</span></div>
        <div class="srow"><span class="k">Active P/L</span><span class="v ${U.cls(st.unrealized)}" data-st="unrealized">${U.fmt(st.unrealized)}</span></div>
        <div class="srow"><span class="k">M2M</span><span class="v" data-st="m2m">${U.fmt(st.m2m)}</span></div>
        <div class="srow head"><span class="k"><b>Required Holding Margin :</b></span><span class="v" data-st="reqMargin">${U.fmt(st.reqMargin)}</span></div>
      </div>
      <div class="sectitle">Holdings</div>
      ${hs.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Avg</th><th>LTP</th><th>P&amp;L</th></tr></thead><tbody>' + hs.map(function (h) {
        return `<tr><td>${U.esc(h.symbol)}</td><td class="${h.side === 'BUY' ? 'up' : 'down'}">${h.side}</td><td>${h.lots}</td><td>${U.fmt(h.avg, h.dec)}</td><td>${U.fmt(Feed.price(h.symbol), h.dec)}</td><td class="${U.cls(h.pnl)}">${U.signedInr(h.pnl)}</td></tr>`;
      }).join('') + '</tbody></table></div>' : '<div class="empty">' + ico('hold') + '<div>Empty data</div><div class="hint" style="margin-top:6px">No open positions.</div></div>'}`;
    } else {
      body = `
      <div class="card">
        <div class="srow"><span class="k">Ledger Balance</span><span class="v" data-st="ledger">${U.fmt(st.ledger)}</span></div>
        <div class="srow"><span class="k">Profit/Loss</span><span class="v ${U.cls(st.grossRealized)}" data-st="grossRealized">${U.fmt(st.grossRealized)}</span></div>
        <div class="srow"><span class="k">Total Brokerage</span><span class="v" data-st="brokerage">${U.fmt(st.brokerage)}</span></div>
        <div class="srow"><span class="k">Net Profit/Loss</span><span class="v ${U.cls(st.netRealized)}" data-st="netRealized">${U.fmt(st.netRealized)}</span></div>
      </div>
      <div class="sectitle">Closed positions</div>
      ${st.closedCount ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Entry</th><th>Exit</th><th>Net P&amp;L</th></tr></thead><tbody>' + st.trades.filter(function (t) { return t.status === 'CLOSED'; }).map(function (t) {
        return `<tr><td>${U.esc(t.symbol)}</td><td class="${t.side === 'BUY' ? 'up' : 'down'}">${t.side}</td><td>${t.lots}</td><td>${U.fmt(t.entry, t.dec)}</td><td>${U.fmt(t.exit, t.dec)}</td><td class="${U.cls(t.pnl)}">${U.signedInr(t.pnl - (t.entryFee + t.exitFee))}</td></tr>`;
      }).join('') + '</tbody></table></div>' : '<div class="empty">' + ico('hold') + '<div>Empty data</div></div>'}`;
    }
    return `
  <div class="pagehead"><h1>Holdings</h1><div style="flex:1"></div><span class="hint">${bal().id}</span></div>
  <div class="tabs">${tabs.map(function (t) {
      return `<button class="${S.holdTab === t[0] ? 'on' : ''}" data-act="htab" data-v="${t[0]}">${t[1]}</button>`;
    }).join('')}</div>
  ${body}`;
  }

  /* ---------------- account ---------------- */
  function accountHTML() {
    const a = bal(), st = Engine.stats(S.accId);
    if (S.accView !== 'main') return accSubHTML();
    const menu = function (act, ic, t, s, cls) {
      return `<button class="mitem ${cls || ''}" data-act="${act}"><span class="micon">${ico(ic)}</span><span class="mtext"><b>${t}</b><span>${s}</span></span><span class="marrow">${ico('chev')}</span></button>`;
    };
    return `
  <div class="profile">
    <div class="avatar">${U.initials(a.name)}</div>
    <div class="pname">${U.esc(a.name)}</div>
    <div class="idchip">ID: ${a.id}</div>
  </div>
  <div class="marquee"><div>${U.esc(Store.db.settings.ticker)}</div></div>
  <div class="card" style="margin-bottom:12px">
    <div class="srow"><span class="k">Ledger Balance</span><span class="v" data-st="ledger">${U.fmt(st.ledger)}</span></div>
    <div class="srow"><span class="k">Active P/L</span><span class="v ${U.cls(st.unrealized)}" data-st="unrealized">${U.fmt(st.unrealized)}</span></div>
    <div class="srow"><span class="k">Open positions</span><span class="v">${st.openCount}</span></div>
  </div>
  <div class="menu">
    ${menu('acc-wallet', 'clock', 'Wallet History', 'Practice sessions and score history')}
    ${menu('acc-profile', 'user', 'User Profile', 'Personal identification details')}
    ${menu('acc-limits', 'gauge', 'Practice Limits', 'Current simulation parameters')}
  </div>
  <div class="menu" style="margin-top:12px">
    ${menu('acc-pass', 'lock', 'Update Password', 'Change account access code')}
    ${menu('acc-notif', 'bell', 'Notification', 'Important updates for your journey')}
  </div>
  <div class="menu" style="margin-top:12px">
    ${menu('acc-terms', 'info', 'Terms &amp; Policy', 'Guidelines and privacy terms')}
    ${menu('logout', 'out', 'Sign Out', 'Safely exit your current session', 'faint')}
  </div>
  <div class="hint" style="text-align:center;margin:18px 0 8px">Tradefy &middot; virtual trading only &middot; v1.0</div>`;
  }

  function accSubHTML() {
    const a = bal(), st = Engine.stats(S.accId);
    const head = function (t) { return `<div class="pagehead"><button class="iconbtn" data-act="acc-back">${ico('back')}</button><h1>${t}</h1></div>`; };
    if (S.accView === 'wallet') {
      const w = Engine.wallet(S.accId);
      return head('Wallet History') + `<div class="card">${w.map(function (r) {
        return `<div class="srow"><span class="k" style="max-width:60%">${U.esc(r.label)}<br><span class="dim" style="font-size:11px">${U.time(r.at)}</span></span><span class="v ${U.cls(r.amount)}">${U.signedInr(r.amount)}</span></div>`;
      }).join('')}</div>`;
    }
    if (S.accView === 'profile') {
      return head('User Profile') + `
      <div class="card">
        <div class="srow"><span class="k">Name</span><span class="v">${U.esc(a.name)}</span></div>
        <div class="srow"><span class="k">Client ID</span><span class="v">${a.id}</span></div>
        <div class="srow"><span class="k">Email</span><span class="v">${U.esc(a.email || '--')}</span></div>
        <div class="srow"><span class="k">Phone</span><span class="v">${U.esc(a.phone || '--')}</span></div>
        <div class="srow"><span class="k">Opening capital</span><span class="v">${U.fmt(a.capital, 2)}</span></div>
        <div class="srow"><span class="k">Sections enabled</span><span class="v">${(a.sections || []).join(', ')}</span></div>
        <div class="srow"><span class="k">Member since</span><span class="v">${U.day(a.createdAt)}</span></div>
        <div class="srow"><span class="k">Last login</span><span class="v">${a.lastLogin ? U.time(a.lastLogin) : 'First session'}</span></div>
      </div>`;
    }
    if (S.accView === 'limits') {
      const groups = [['Equity', 'NSE'], ['Options', 'OPTIONS'], ['MCX', 'MCX']];
      return head('Practice Limits') + groups.map(function (g) {
        const list = g[0] === 'Options'
          ? [['NIFTY', Engine.feeFor('NIFTY'), Engine.capFor('NIFTY')], ['BANKNIFTY', Engine.feeFor('BANKNIFTY'), Engine.capFor('BANKNIFTY')]]
          : Feed.list(g[1]).map(function (i) { return [i.sym, Engine.feeFor(i.sym), Engine.capFor(i.sym)]; });
        return `<div class="card"><div class="card-h"><h3>${g[0]}</h3><span class="badge on">Open</span></div>
          <div class="srow" style="align-items:flex-start"><span class="k" style="flex:none">Virtual Fee</span><span class="v" style="text-align:right;font-size:12px">${list.slice(0, 20).map(function (r) { return r[0] + ': ' + U.fmt(r[1], 2); }).join(', ')} per lot</span></div>
          <div class="srow"><span class="k">Session Capacity</span><span class="v">Lots / ${list.reduce(function (s, r) { return s + r[2]; }, 0)}</span></div>
          <div class="srow"><span class="k">Used lots</span><span class="v">${st.openLots}</span></div>
          </div>`;
      }).join('');
    }
    if (S.accView === 'pass') {
      return head('Update Password') + `
      <div class="card pad" style="max-width:440px">
        <label class="fld"><span>Current password</span><input class="inp" id="p0" type="password" /></label>
        <label class="fld"><span>New password</span><input class="inp" id="p1" type="password" /></label>
        <label class="fld"><span>Confirm new password</span><input class="inp" id="p2" type="password" /></label>
        <button class="btn primary block" data-act="save-pass">Update password</button>
        <div class="hint" style="margin-top:10px">Minimum 5 characters.</div>
      </div>`;
    }
    if (S.accView === 'notif') {
      return head('Notification') + (Store.db.settings.notices.length ? Store.db.settings.notices.map(function (n) {
        return `<div class="card pad" style="margin-bottom:10px"><div style="display:flex;gap:8px;align-items:center"><b style="font-weight:400">${U.esc(n.title)}</b><span class="hint" style="margin-left:auto">${U.time(n.at)}</span></div><div class="hint" style="margin-top:6px">${U.esc(n.body)}</div></div>`;
      }).join('') : '<div class="empty">No notices.</div>');
    }
    return head('Terms &amp; Policy') + `
    <div class="card pad" style="line-height:1.65;font-size:13px;color:#c6d4e6">
      <b>1. Virtual, not real</b><br>Tradefy is a paper-trading simulator. No money is deposited, withdrawn or transferred. Nothing here is a security, a bet or an investment product.<br><br>
      <b>2. No advice</b><br>We are not a registered broker or adviser. Prices are simulated or delayed, and must not be used to execute real trades.<br><br>
      <b>3. Accounts</b><br>Accounts are created by the desk only. Credentials are personal and non-transferable. The desk may suspend or reset an account at any time.<br><br>
      <b>4. Data we hold</b><br>Name, phone, email, login timestamps and your order history. Used to run the simulator and support you.<br><br>
      <b>5. Privacy</b><br>We do not sell your data. Devices, usage and cookies may be used to improve the product.<br><br>
      <b>6. No guarantee</b><br>Markets shown may be interrupted. Balances are practice points only and are never redeemable.<br><br>
      <b>7. Age</b><br>The service is intended for users 18 and above.<br><br>
      <b>8. Contact</b><br>Reach the desk through the contact shared with your account.
    </div>`;
  }

  /* ---------------- live binding ---------------- */
  function registerLive() {
    live = [];
    document.querySelectorAll('[data-qsym]').forEach(function (el) {
      const sym = el.getAttribute('data-qsym'), f = el.getAttribute('data-qf');
      live.push(function () {
        const q = quote(sym);
        if (f === 'ltp') {
          el.textContent = U.fmt(q.ltp, q.dec);
          if (el.classList.contains('big')) el.className = 'big ' + U.cls(q.chg);
          else if (el.classList.contains('up') || el.classList.contains('down')) el.className = U.cls(q.chg);
        }
        else if (f === 'open') el.textContent = U.fmt(q.prev, q.dec);
        else if (f === 'bid') el.textContent = U.fmt(q.bid, q.dec);
        else if (f === 'ask') el.textContent = U.fmt(q.ask, q.dec);
        else if (f === 'high') el.textContent = U.fmt(q.high, q.dec);
        else if (f === 'low') el.textContent = U.fmt(q.low, q.dec);
        else if (f === 'chgline') { el.textContent = (el.classList.contains('mchg') ? 'Chg: ' : '') + U.signed(q.chg, q.dec) + ' (' + U.signed(q.pct, 2) + '%)'; el.className = (el.classList.contains('mchg') ? 'mchg ' : 'chg ') + U.cls(q.chg); }
      });
    });
    document.querySelectorAll('[data-tid]').forEach(function (el) {
      const id = el.getAttribute('data-tid'), f = el.getAttribute('data-tf');
      live.push(function () {
        const t = Engine.find(id); if (!t) return;
        if (t.status !== 'ACTIVE') return;
        const ltp = Feed.price(t.symbol), dir = t.side === 'BUY' ? 1 : -1;
        const pnl = (ltp - t.entry) * dir * t.mult * t.lots;
        if (f === 'ltp') el.textContent = U.fmt(ltp, t.dec);
        else if (f === 'pnl') { el.textContent = U.signedInr(pnl); el.className = 'pnl ' + U.cls(pnl); }
        else if (f === 'pct') el.textContent = '(' + U.signed(t.margin ? (pnl / t.margin) * 100 : 0, 2) + '%)';
      });
    });
    document.querySelectorAll('[data-st]').forEach(function (el) {
      const k = el.getAttribute('data-st');
      live.push(function () {
        const st = Engine.stats(S.accId);
        el.textContent = U.fmt(st[k]);
        if (k === 'unrealized' || k === 'netRealized' || k === 'grossRealized') el.className = 'v ' + U.cls(st[k]);
      });
    });
  }

  /* ---------------- chart ---------------- */
  function setupChart() {
    const c = document.getElementById('pxchart');
    if (!c || !S.sym) { chart = null; return; }
    chart = new TFX.CandleChart(c);
    drawChart();
  }
  function drawChart() {
    if (!chart || !S.sym) return;
    const inst = Feed.get(S.sym);
    chart.setData(Feed.candles(S.sym, S.tf, 140), inst.dec, S.sym + '  ' + (TFS.filter(function (t) { return t.v === S.tf; })[0] || { l: '' }).l + '  MA20');
    chart.draw();
  }

  /* ---------------- render ---------------- */
  function render() {
    painted = true;
    hideBoot();
    if (!S.accId || !Engine.acc(S.accId)) { root.innerHTML = loginHTML(); bindLogin(); live = []; return; }
    root.innerHTML = shellHTML();
    registerLive();
    setupChart();
  }

  function tick() {
    if (!S.accId) return;
    for (let i = 0; i < live.length; i++) { try { live[i](); } catch (e) {} }
    if (chart) drawChart();
  }

  /* pull the shared book from the server now and then, and fill any
     pending order that the market has reached */
  let lastSync = 0;
  async function sync() {
    if (!Api || !Api.enabled || !Store.remote) return;
    if (Date.now() - lastSync < 4000) return;
    lastSync = Date.now();
    try {
      if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const filled = Engine.processPending();
      for (let i = 0; i < filled.length; i++) {
        await Api.call('POST', '/api/fill', { id: filled[i].id, ltp: Feed.price(filled[i].symbol) });
      }
      const state = await Api.stateOrNull();
      if (!state) return;
      Store.apply(state);
      if (filled.length) render();
      else { registerLive(); }
    } catch (e) { /* keep last good data on screen */ }
  }

  /* ---------------- events ---------------- */
  root.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    const a = bal();
    switch (act) {
      case 'tab': S.tab = v; S.accView = 'main'; render(); break;
      case 'mtab': S.marketTab = v; S.optUnder = null; if (v === 'OPTIONS') S.sym = null; render(); break;
      case 'chain': S.optUnder = v || null; S.sym = null; render(); break;
      case 'sym': S.sym = v; S.lots = 1; S.otype = 'MARKET'; S.limit = ''; render(); break;
      case 'opt': S.sym = v; S.marketTab = 'ALL'; S.lots = 1; render(); break;
      case 'close-detail': S.sym = null; render(); break;
      case 'tf': S.tf = Number(v); render(); break;
      case 'side': S.side = v; render(); break;
      case 'otype': S.otype = v; render(); break;
      case 'lots': {
        const i = document.getElementById('lotIn');
        const cur = Math.max(1, parseInt(i ? i.value : S.lots, 10) || 1);
        S.lots = Math.max(1, cur + Number(v));
        render(); break;
      }
      case 'quick': {
        S.sym = el.getAttribute('data-sym'); S.side = el.getAttribute('data-side'); S.lots = 1; S.otype = 'MARKET';
        render();
        const detail = document.getElementById('detailPane');
        if (detail && window.innerWidth < 1024) detail.scrollIntoView({ block: 'start' });
        break;
      }
      case 'watch': {
        a.watch = a.watch || [];
        const i = a.watch.indexOf(v);
        if (i > -1) a.watch.splice(i, 1); else a.watch.push(v);
        Store.save(); render(); break;
      }
      case 'place': doPlace(a); break;
      case 'close': doClose(v, a); break;
      case 'cancel': doCancel(v, a); break;
      case 'ttab': S.tradesTab = v; render(); break;
      case 'htab': S.holdTab = v; render(); break;
      case 'go-account': S.tab = 'account'; S.accView = 'main'; render(); break;
      case 'go-notif': S.tab = 'account'; S.accView = 'notif'; render(); break;
      case 'acc-back': S.accView = 'main'; render(); break;
      case 'acc-wallet': S.accView = 'wallet'; render(); break;
      case 'acc-profile': S.accView = 'profile'; render(); break;
      case 'acc-limits': S.accView = 'limits'; render(); break;
      case 'acc-pass': S.accView = 'pass'; render(); break;
      case 'acc-notif': S.accView = 'notif'; render(); break;
      case 'acc-terms': S.accView = 'terms'; render(); break;
      case 'save-pass': doPassword(a); break;
      case 'logout': {
        S.accId = null; chart = null;
        if (Api && Api.enabled) Api.logout();
        Store.remote = false;
        Store.setSession(null);
        render(); break;
      }
    }
  });

  root.addEventListener('input', function (e) {
    if (e.target.id === 'msearch') {
      S.search = e.target.value;
      const box = document.getElementById('mlistbox');
      if (box) box.innerHTML = listHTML();
      registerLive();
    } else if (e.target.id === 'lotIn') {
      S.lots = Math.max(1, parseInt(e.target.value, 10) || 1);
      const lbl = document.querySelector('[data-act="place"]');
      if (lbl) lbl.textContent = S.side + ' ' + S.lots + ' lot' + (S.lots > 1 ? 's' : '') + ' ' + S.sym;
    } else if (e.target.id === 'limIn') {
      S.limit = e.target.value;
    }
  });

  async function doPlace(a) {
    const lim = document.getElementById('limIn');
    if (S.otype === 'LIMIT' && lim) S.limit = lim.value;
    const inst = Feed.get(S.sym);
    const ltp = Feed.price(S.sym);

    if (Api && Api.enabled && Store.remote) {
      if (S.busy) return;
      S.busy = true; render();
      try {
        const r = await Api.trade({
          symbol: S.sym, name: inst.name, side: S.side, lots: S.lots, mult: inst.lot, dec: inst.dec,
          type: S.otype, limit: S.limit, ltp: ltp
        });
        if (r.state) Store.apply(r.state);
        toast(r.message, 'ok');
        S.lots = 1;
      } catch (e) {
        toast(e.message, 'err');
      } finally {
        S.busy = false; render();
      }
      return;
    }

    const r = Engine.place(a, { sym: S.sym, side: S.side, lots: S.lots, type: S.otype, limit: S.limit });
    toast(r.message, r.ok ? 'ok' : 'err');
    if (r.ok) { S.lots = 1; render(); }
  }

  async function doClose(id, a) {
    const t = Engine.find(id);
    if (!t) return;
    if (Api && Api.enabled && Store.remote) {
      try {
        const r = await Api.call('POST', '/api/close', { id: id, ltp: Feed.price(t.symbol) });
        if (r.state) Store.apply(r.state);
        toast(r.message, 'ok');
      } catch (e) { toast(e.message, 'err'); }
      render(); return;
    }
    const r = Engine.close(t);
    toast(r.message, r.ok ? 'ok' : 'err');
    render();
  }

  async function doCancel(id, a) {
    const t = Engine.find(id);
    if (!t) return;
    if (Api && Api.enabled && Store.remote) {
      try {
        const r = await Api.cancel(id);
        if (r.state) Store.apply(r.state);
        toast(r.message, 'ok');
      } catch (e) { toast(e.message, 'err'); }
      render(); return;
    }
    const r = Engine.cancel(t);
    toast(r.message, r.ok ? 'ok' : 'err');
    render();
  }

  async function doPassword(a) {
    const p0 = document.getElementById('p0').value, p1 = document.getElementById('p1').value, p2 = document.getElementById('p2').value;
    if (p1.length < 5) return toast('New password needs 5+ characters', 'err');
    if (p1 !== p2) return toast('Passwords do not match', 'err');
    if (Api && Api.enabled && Store.remote) {
      try {
        const r = await Api.password(p0, p1);
        toast(r.message || 'Password updated', 'ok');
        S.accView = 'main'; render();
      } catch (e) { toast(e.message, 'err'); }
      return;
    }
    if (p0 !== a.password) return toast('Current password is incorrect', 'err');
    a.password = p1; Store.save(); toast('Password updated', 'ok'); S.accView = 'main'; render();
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    await Store.load();
    const s = await Store.session();
    if (s && s.accId && Engine.acc(s.accId)) S.accId = s.accId;
    render();
    setInterval(tick, 1000);
    setInterval(sync, 4000);
    Store.watch(function () { if (S.accId) registerLive(); });
  }

  /* watchdog: if nothing has painted shortly after start, force the login
     screen. The app must never sit on the loading screen. */
  setTimeout(function () {
    if (painted) return;
    try {
      if (!Store.db) Store.db = Store.seed();
      render();
    } catch (e) {
      if (window.__tfxFail) window.__tfxFail('Could not draw the app: ' + (e && e.message ? e.message : e));
    }
  }, 1400);

  window.__tfxReady = true;

  boot().catch(function (e) {
    const b = document.getElementById('boot');
    if (b) {
      b.className = 'err';
      const m = document.getElementById('bootMsg');
      if (m) m.textContent = 'Could not start: ' + (e && e.message ? e.message : 'unknown error');
    }
  });
})();
