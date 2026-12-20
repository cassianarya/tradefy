/* ============================================================
   Tradefy Desk — admin console (developer only)
   ------------------------------------------------------------
   Works in two modes:
     shared  — a server is configured; all accounts and trades
               live on the server and every client is visible
     local   — no server; the console reads this browser only
   ============================================================ */
(function () {
  'use strict';
  const TFX = window.TFX, U = TFX.U, Feed = TFX.Feed, Store = TFX.Store, Engine = TFX.Engine, Api = TFX.Api;
  const root = document.getElementById('root');
  const AKEY = 'tradefy.admin.v1';

  const S = { authed: false, sec: 'dash', q: '', drawer: null, modal: null, busy: false };
  function serverMode() { return !!(Api && Api.enabled); }
  function hideBoot() { const b = document.getElementById('boot'); if (b) b.remove(); }

  /* ---------------- icons ---------------- */
  function ico(n) {
    const p = {
      dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
      users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0112 0"/><path d="M16.5 5.5a3 3 0 010 5.4"/><path d="M18 20a5.5 5.5 0 00-2-4"/>',
      live: '<path d="M3 17l5-5 3.5 3.5L21 6"/><path d="M15 6h6v6"/>',
      pie: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9h9"/>',
      sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
      close: '<path d="M6 6l12 12M18 6L6 18"/>',
      out: '<path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>',
      chart: '<path d="M3 17l5-5 3.5 3.5L21 6"/><path d="M15 6h6v6"/>',
      key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 3h4v4"/>',
      pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
      play: '<path d="M7 4l13 8-13 8z"/>',
      trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
      eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
      bell: '<path d="M18 9a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.5 20a2 2 0 003 0"/>'
    }[n] || '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  /* ---------------- derived metrics ---------------- */
  function accMetrics(a) {
    const st = Engine.stats(a.id);
    return { st: st, equity: st.ledger + st.unrealized, ret: a.capital ? (st.netRealized / a.capital) * 100 : 0 };
  }
  function bookTotals() {
    const t = { capital: 0, ledger: 0, unrealized: 0, realized: 0, brokerage: 0, open: 0, pending: 0, accounts: Store.db.accounts.length, active: 0, equity: 0 };
    Store.db.accounts.forEach(function (a) {
      const m = accMetrics(a);
      t.capital += a.capital; t.ledger += m.st.ledger; t.unrealized += m.st.unrealized;
      t.realized += m.st.grossRealized; t.brokerage += m.st.brokerage;
      t.open += m.st.openCount; t.pending += m.st.pendingCount;
      if (a.status === 'active') t.active++;
    });
    t.equity = t.ledger + t.unrealized;
    return t;
  }

  /* ---------------- login gate ---------------- */
  function loginHTML() {
    const note = serverMode()
      ? 'Shared mode: signed in with your <b>server</b> desk password.'
      : 'Default: <b>admin</b> / <b>tradefy@2026</b>';
    return `<div class="login"><div class="lg-card">
      <div class="lg-brand"><div class="logo" style="background:linear-gradient(145deg,#5b93ff,#2d5fe0);box-shadow:0 8px 22px -8px rgba(61,125,255,.8)">${ico('chart')}</div>
        <div><div class="lg-name">Tradefy Desk</div><div class="lg-sub">Developer control panel</div></div></div>
      <label class="fld"><span>User</span><input class="inp" id="adUser" value="admin" autocomplete="username" /></label>
      <label class="fld"><span>Password</span><input class="inp" id="adPass" type="password" placeholder="••••••••" /></label>
      <div class="lg-err" id="adErr"></div>
      <button class="btn primary block" id="adGo">Enter console</button>
      <div class="lg-note">${note}<br>Accounts created here are what users log in with.</div>
      <a class="lg-admin" href="index.html">&larr; Back to user app</a>
    </div></div>`;
  }

  /* ---------------- shell ---------------- */
  const NAV = [
    ['dash', 'Overview', 'dash'], ['accounts', 'Accounts', 'users'], ['trades', 'Live Trades', 'live'],
    ['risk', 'Positions & Risk', 'pie'], ['instruments', 'Instruments', 'sliders'], ['settings', 'Desk Settings', 'bell']
  ];

  function connBadge() {
    if (!serverMode()) return '<span class="badge" title="No server configured — console shows this browser only">This device</span>';
    if (Store.remote) return '<span class="badge on">Shared &middot; live</span>';
    return '<span class="badge off">Server offline</span>';
  }

  function shellHTML() {
    const b = bookTotals();
    return `<div class="adm">
      <aside class="adm-side">
        <div class="brand"><div class="logo" style="background:linear-gradient(145deg,#5b93ff,#2d5fe0)">${ico('chart')}</div>
          <div><div class="bname">Tradefy</div><div class="btag">Desk</div></div></div>
        ${NAV.map(function (n) {
          return `<button class="navlink ${S.sec === n[0] ? 'on' : ''}" data-act="sec" data-v="${n[0]}">${ico(n[2])}<span>${n[1]}</span></button>`;
        }).join('')}
        <div class="side-foot">
          <div>${b.accounts} accounts &middot; ${b.active} active</div>
          <button class="navlink" data-act="logout" style="margin-top:6px;padding-left:0">${ico('out')}<span>Lock console</span></button>
        </div>
      </aside>
      <main class="adm-main">
        <div class="adm-top">
          <h2>${(NAV.filter(function (n) { return n[0] === S.sec; })[0] || ['', 'Overview'])[1]}</h2>
          ${connBadge()}
          <div style="flex:1"></div>
          <span class="hint">Equity ${U.inr(b.equity, 0)}</span>
          <button class="btn sm primary" data-act="new-account">${ico('plus')} New account</button>
        </div>
        <div class="adm-body" id="admBody">${sectionHTML()}</div>
      </main>
    </div>
    ${S.drawer ? drawerHTML() : ''}
    ${S.modal ? modalHTML() : ''}`;
  }

  function sectionHTML() {
    if (S.sec === 'dash') return dashHTML();
    if (S.sec === 'accounts') return accountsHTML();
    if (S.sec === 'trades') return liveTradesHTML();
    if (S.sec === 'risk') return riskHTML();
    if (S.sec === 'instruments') return instrumentsHTML();
    return settingsHTML();
  }

  /* ---------------- overview ---------------- */
  function dashHTML() {
    const b = bookTotals();
    const kpi = function (l, v, s, cls) {
      return `<div class="kpi"><div class="kl">${l}</div><div class="kv ${cls || ''}">${v}</div><div class="ks">${s || ''}</div></div>`;
    };
    const ranked = Store.db.accounts.map(function (a) { return { a: a, m: accMetrics(a) }; })
      .sort(function (x, y) { return (y.m.st.netRealized + y.m.st.unrealized) - (x.m.st.netRealized + x.m.st.unrealized); });
    const topMovers = Store.db.trades.filter(function (t) { return t.status === 'ACTIVE'; })
      .map(function (t) { return { t: t, m: Engine.mtm(t), acc: Engine.acc(t.accountId) }; })
      .sort(function (x, y) { return Math.abs(y.m) - Math.abs(x.m); }).slice(0, 6);

    return `
    <div class="kpis">
      ${kpi('Total equity (M2M)', U.inr(b.equity, 0), 'Ledger ' + U.inr(b.ledger, 0), U.cls(b.unrealized))}
      ${kpi('Open P&L', U.signedInr(b.unrealized), b.open + ' open positions', U.cls(b.unrealized))}
      ${kpi('Realised P&L', U.signedInr(b.realized - b.brokerage), 'after brokerage ' + U.inr(b.brokerage, 0), U.cls(b.realized - b.brokerage))}
      ${kpi('Capital issued', U.inr(b.capital, 0), b.accounts + ' accounts &middot; ' + b.active + ' active')}
    </div>
    <div style="display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:14px;margin-top:14px" class="dashgrid">
      <div class="card">
        <div class="card-h"><h3>Account leaderboard</h3><span class="hint">net P&L incl. open</span></div>
        <div class="tbl-wrap" style="border:0;border-radius:0;background:none"><table class="tbl">
          <thead><tr><th>Account</th><th>Equity</th><th>Open</th><th>Return</th><th></th></tr></thead>
          <tbody>${ranked.map(function (r) {
            const tot = r.m.st.netRealized + r.m.st.unrealized;
            return `<tr><td><b style="font-weight:400">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
              <td>${U.fmt(r.m.st.ledger + r.m.st.unrealized, 0)}</td>
              <td class="${U.cls(r.m.st.unrealized)}">${U.signed(r.m.st.unrealized, 0)}</td>
              <td class="${U.cls(tot)}">${U.signed(tot, 0)}</td>
              <td><button class="btn sm" data-act="open-acc" data-v="${r.a.id}">Open</button></td></tr>`;
          }).join('')}</tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-h"><h3>Biggest live exposures</h3><button class="btn sm ghost" data-act="sec" data-v="trades">All</button></div>
        ${topMovers.length ? topMovers.map(function (x) {
          return `<div class="srow"><span class="k">${U.esc(x.t.symbol)} <span class="pill ${x.t.side === 'BUY' ? 'buy' : 'sell'}" style="margin-left:4px">${x.t.side}</span><br><span class="dim" style="font-size:11px">${U.esc(x.acc ? x.acc.name : '')} &middot; ${x.t.lots} lot</span></span><span class="v ${U.cls(x.m)}">${U.signedInr(x.m)}</span></div>`;
        }).join('') : '<div class="empty">No open positions.</div>'}
      </div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="card-h"><h3>Desk-wide instrument exposure</h3><span class="hint">lots held across all accounts</span></div>
      <div class="tbl-wrap" style="border:0;border-radius:0;background:none"><table class="tbl">
        <thead><tr><th>Instrument</th><th>Long lots</th><th>Short lots</th><th>Net lots</th><th>Open P&L</th></tr></thead><tbody>
        ${exposureRows()}
      </tbody></table></div>
    </div>`;
  }

  function exposureRows() {
    const map = {};
    Store.db.trades.forEach(function (t) {
      if (t.status !== 'ACTIVE') return;
      if (!map[t.symbol]) map[t.symbol] = { sym: t.symbol, l: 0, s: 0, pnl: 0 };
      if (t.side === 'BUY') map[t.symbol].l += t.lots; else map[t.symbol].s += t.lots;
      map[t.symbol].pnl += Engine.mtm(t);
    });
    const rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.l + b.s - (a.l + a.s); });
    if (!rows.length) return '<tr><td colspan="5" class="hint" style="text-align:center;padding:20px">No exposure yet.</td></tr>';
    return rows.map(function (r) {
      const net = r.l - r.s;
      return `<tr><td>${U.esc(r.sym)}</td><td class="up">${r.l}</td><td class="down">${r.s}</td><td class="${U.cls(net)}">${net > 0 ? '+' : ''}${net}</td><td class="${U.cls(r.pnl)}">${U.signedInr(r.pnl)}</td></tr>`;
    }).join('');
  }

  /* ---------------- accounts ---------------- */
  function accountsHTML() {
    const q = S.q.trim().toUpperCase();
    const list = Store.db.accounts.filter(function (a) {
      if (!q) return true;
      return (a.name + ' ' + a.id + ' ' + (a.email || '') + ' ' + (a.phone || '')).toUpperCase().indexOf(q) > -1;
    });
    return `
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
      <div class="searchbox" style="flex:1;min-width:220px;margin:0">${ico('search')}<input id="accQ" placeholder="Search name, client ID, email or phone" value="${U.esc(S.q)}" /></div>
      <button class="btn primary" data-act="new-account">${ico('plus')} Create account</button>
    </div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Holder</th><th>Client ID</th><th>Phone</th><th>Capital</th><th>Ledger</th><th>Open P&L</th><th>Open</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.map(function (a) {
                const m = accMetrics(a);
        return `<tr class="rowclick" data-act="open-acc" data-v="${a.id}" style="cursor:pointer">
          <td><b style="font-weight:400">${U.esc(a.name)}</b><div class="hint">${U.esc(a.email || '')}</div></td>
          <td class="hint" style="color:#b9d1ff">${a.id}</td>
          <td class="hint">${U.esc(a.phone || '--')}</td>
          <td>${U.fmt(a.capital, 0)}</td>
          <td>${U.fmt(m.st.ledger, 0)}</td>
          <td class="${U.cls(m.st.unrealized)}">${U.signed(m.st.unrealized, 0)}</td>
          <td>${m.st.openCount}</td>
          <td><span class="badge ${a.status === 'active' ? 'on' : 'off'}">${a.status}</span></td>
                    <td class="wrap2" style="vertical-align:middle">
            <div style="display:flex;gap:5px;justify-content:flex-end">
              <button class="btn sm" data-act="open-acc" data-v="${a.id}" title="Open account">${ico('eye')}</button>
              <button class="btn sm" data-act="reset-pass" data-v="${a.id}" title="Reset password">${ico('key')}</button>
              <button class="btn sm" data-act="toggle-acc" data-v="${a.id}" title="Suspend / activate">${ico(a.status === 'active' ? 'pause' : 'play')}</button>
            </div>
          </td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <div class="hint" style="margin-top:10px">In shared mode a password is shown once when you create or reset it — copy it and send it to the holder. Users can change it later from Account &rarr; Update Password.</div>`;
  }

  /* ---------------- live trades ---------------- */
  function liveTradesHTML() {
    const rows = Store.db.trades.map(function (t) { return { t: t, m: t.status === 'ACTIVE' ? Engine.mtm(t) : (t.pnl || 0), acc: Engine.acc(t.accountId) }; });
    const open = rows.filter(function (r) { return r.t.status === 'ACTIVE'; }).sort(function (a, b) { return b.m - a.m; });
    const pend = rows.filter(function (r) { return r.t.status === 'PENDING'; });
    const closed = rows.filter(function (r) { return r.t.status === 'CLOSED'; }).sort(function (a, b) { return b.t.closedAt - a.t.closedAt; }).slice(0, 40);

    function table(list, kind) {
      if (!list.length) return '<div class="empty" style="padding:26px">Empty data</div>';
      return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Holder</th><th>Instrument</th><th>Side</th><th>Lots</th><th>${kind === 'closed' ? 'Entry / Exit' : kind === 'pending' ? 'Limit' : 'Entry / LTP'}</th><th>${kind === 'closed' ? 'Realised' : 'Live P&L'}</th><th>${kind === 'closed' ? 'Closed at' : 'Opened'}</th><th></th></tr></thead><tbody>
        ${list.map(function (r) {
          const t = r.t;
          return `<tr>
            <td>${U.esc(r.acc ? r.acc.name : '--')}<div class="hint">${t.accountId}</div></td>
            <td>${U.esc(t.symbol)}</td>
            <td class="${t.side === 'BUY' ? 'up' : 'down'}">${t.side}</td>
            <td>${t.lots}</td>
            <td>${kind === 'pending' ? U.fmt(t.limit, t.dec) : U.fmt(t.entry, t.dec) + ' / ' + U.fmt(kind === 'closed' ? t.exit : Feed.price(t.symbol), t.dec)}</td>
            <td class="${U.cls(r.m)}">${U.signedInr(r.m)}</td>
            <td class="hint">${U.time(kind === 'closed' ? t.closedAt : t.createdAt)}</td>
            <td>${t.status === 'ACTIVE' ? `<button class="btn sm danger" data-act="force-close" data-v="${t.id}">Close</button>` : t.status === 'PENDING' ? `<button class="btn sm" data-act="cancel-trade" data-v="${t.id}">Cancel</button>` : ''}</td>
          </tr>`;
        }).join('')}</tbody></table></div>`;
    }
    return `
    <div class="kpis" style="margin-bottom:14px">
      <div class="kpi"><div class="kl">Open positions</div><div class="kv">${open.length}</div><div class="ks">${open.reduce(function (s, r) { return s + r.t.lots; }, 0)} lots</div></div>
      <div class="kpi"><div class="kl">Open P&L</div><div class="kv ${U.cls(open.reduce(function (s, r) { return s + r.m; }, 0))}">${U.signedInr(open.reduce(function (s, r) { return s + r.m; }, 0))}</div><div class="ks">mark to market</div></div>
      <div class="kpi"><div class="kl">Pending orders</div><div class="kv">${pend.length}</div><div class="ks">awaiting fill</div></div>
    </div>
    <div class="sectitle" style="margin-top:6px">Active positions</div>${table(open, 'open')}
    <div class="sectitle">Pending orders</div>${table(pend, 'pending')}
    <div class="sectitle">Recently closed</div>${table(closed, 'closed')}`;
  }

  /* ---------------- risk ---------------- */
  function riskHTML() {
    const list = Store.db.accounts.map(function (a) {
      const st = Engine.stats(a.id);
      return { a: a, st: st, util: st.ledger > 0 ? (st.reqMargin / st.ledger) * 100 : 0 };
    }).sort(function (x, y) { return y.util - x.util; });
    return `
    <div class="card" style="margin-bottom:14px"><div class="card-h"><h3>Margin utilisation</h3><span class="hint">blocked margin vs ledger</span></div>
      <div class="tbl-wrap" style="border:0;background:none;border-radius:0"><table class="tbl">
        <thead><tr><th>Holder</th><th>Ledger</th><th>Blocked margin</th><th>Free margin</th><th>Utilisation</th><th>Open lots</th></tr></thead>
        <tbody>${list.map(function (r) {
          return `<tr><td>${U.esc(r.a.name)}<div class="hint">${r.a.id}</div></td><td>${U.fmt(r.st.ledger, 0)}</td><td>${U.fmt(r.st.reqMargin, 0)}</td><td class="${U.cls(r.st.marginAvail)}">${U.fmt(r.st.marginAvail, 0)}</td><td class="${r.util > 80 ? 'down' : r.util > 50 ? '' : 'up'}">${U.fmt(r.util, 1)}%</td><td>${r.st.openLots}</td></tr>`;
        }).join('')}</tbody></table></div></div>
    <div class="card"><div class="card-h"><h3>Concentration by instrument</h3><span class="hint">where the desk is long or short</span></div>
      <div class="tbl-wrap" style="border:0;background:none;border-radius:0"><table class="tbl">
        <thead><tr><th>Instrument</th><th>Long lots</th><th>Short lots</th><th>Net lots</th><th>Open P&L</th></tr></thead><tbody>${exposureRows()}</tbody></table></div></div>`;
  }

  /* ---------------- instruments ---------------- */
  function instrumentsHTML() {
    const ov = Store.db.settings.overrides || {};
    const rows = Feed.instruments.map(function (i) {
      const o = ov[i.sym] || {};
      return `<tr>
        <td>${i.sym}<div class="hint">${U.esc(i.name)} &middot; ${i.ex}</div></td>
        <td>${i.lot}</td>
        <td>${U.fmt(Feed.price(i.sym), i.dec)}</td>
        <td><input class="inp" style="padding:6px 9px;width:96px;text-align:right" data-fee="${i.sym}" value="${o.fee !== undefined ? o.fee : i.fee}" inputmode="decimal" /></td>
        <td><input class="inp" style="padding:6px 9px;width:82px;text-align:right" data-cap="${i.sym}" value="${o.cap !== undefined ? o.cap : i.cap}" inputmode="numeric" /></td>
      </tr>`;
    }).join('');
    return `
    <div class="hint" style="margin-bottom:12px">Virtual brokerage per lot and the max lots a client may hold in one instrument. Changes apply to the next order.</div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Instrument</th><th>Lot</th><th>LTP</th><th>Fee / lot</th><th>Session cap</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <button class="btn primary" style="margin-top:14px" data-act="save-instruments">Save instrument settings</button>`;
  }

  /* ---------------- settings ---------------- */
  function settingsHTML() {
    const s = Store.db.settings;
    return `
    <div class="card pad" style="max-width:620px">
      <label class="fld"><span>Margin block on notional (%)</span><input class="inp" id="stMargin" type="number" step="0.5" value="${s.marginPct}" /></label>
      <label class="fld"><span>Default opening capital for new accounts (&#8377;)</span><input class="inp" id="stCap" type="number" value="${s.defaultCapital}" /></label>
      <label class="fld"><span>Account ticker (shows in the user app)</span><textarea class="inp" id="stTicker" rows="2">${U.esc(s.ticker)}</textarea></label>
      <button class="btn primary" data-act="save-settings">Save settings</button>
    </div>
    <div class="card"><div class="card-h"><h3>Desk notices</h3><button class="btn sm" data-act="new-notice">${ico('plus')} Add</button></div>
      ${s.notices.length ? s.notices.map(function (n) {
        return `<div class="srow" style="align-items:flex-start"><span class="k" style="max-width:70%"><b style="font-weight:400;color:var(--text)">${U.esc(n.title)}</b><br><span class="dim" style="font-size:11.5px">${U.esc(n.body)}</span><br><span class="hint" style="font-size:11px">${U.time(n.at)}</span></span><button class="btn sm" data-act="del-notice" data-v="${n.id}">${ico('trash')}</button></div>`;
      }).join('') : '<div class="empty">No notices.</div>'}
    </div>
    <div class="card"><div class="card-h"><h3>Console password</h3></div>
      <div class="pad"><div class="formrow"><label class="fld"><span>Current</span><input class="inp" id="adP0" type="password" /></label><label class="fld"><span>New</span><input class="inp" id="adP1" type="password" /></label></div>
      <button class="btn" data-act="save-admin-pass">Update console password</button></div>
    </div>
    <div class="card"><div class="card-h"><h3>Danger zone</h3></div>
      <div class="pad" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" data-act="export-json">Export full data (JSON)</button>
        <button class="btn danger" data-act="reset-demo">Reset to demo data</button>
      </div>
      <div class="hint" style="padding:0 14px 14px">Export gives you a backup of accounts and every trade. Reset wipes the book and re-seeds the demo accounts (local mode only).</div>
    </div>`;
  }

  /* ---------------- drawer (account detail) ---------------- */
  function drawerHTML() {
    const a = Engine.acc(S.drawer);
    if (!a) return '';
    const m = accMetrics(a);
    const trades = Engine.trades(a.id).slice().sort(function (x, y) { return y.createdAt - x.createdAt; });
    const hs = Engine.holdings(a.id);
    const pw = serverMode()
      ? '<span class="hint">hidden &middot; reset to reveal a new one</span>'
      : U.esc(a.password);
    return `<div class="drawer">
      <div class="modal-h"><h3 style="margin:0;font-size:15px">${U.esc(a.name)}</h3><button class="iconbtn" data-act="close-drawer">${ico('close')}</button></div>
      <div style="padding:16px 18px">
        <div class="kpis" style="grid-template-columns:1fr 1fr">
          <div class="kpi"><div class="kl">Ledger</div><div class="kv">${U.fmt(m.st.ledger, 0)}</div></div>
          <div class="kpi"><div class="kl">Equity (M2M)</div><div class="kv">${U.fmt(m.st.ledger + m.st.unrealized, 0)}</div></div>
          <div class="kpi"><div class="kl">Open P&L</div><div class="kv ${U.cls(m.st.unrealized)}">${U.signed(m.st.unrealized, 0)}</div></div>
          <div class="kpi"><div class="kl">Realised (net)</div><div class="kv ${U.cls(m.st.netRealized)}">${U.signed(m.st.netRealized, 0)}</div></div>
        </div>
        <div class="card" style="margin-top:12px">
          <div class="srow"><span class="k">Client ID</span><span class="v">${a.id}</span></div>
          <div class="srow"><span class="k">Password</span><span class="v" style="display:flex;gap:8px;align-items:center">${pw}
            <button class="btn sm" data-act="reset-pass" data-v="${a.id}">Reset</button></span></div>
          <div class="srow"><span class="k">Email</span><span class="v">${U.esc(a.email || '--')}</span></div>
          <div class="srow"><span class="k">Phone</span><span class="v">${U.esc(a.phone || '--')}</span></div>
          <div class="srow"><span class="k">Opening capital</span><span class="v">${U.fmt(a.capital, 2)}</span></div>
          <div class="srow"><span class="k">Status</span><span class="v"><span class="badge ${a.status === 'active' ? 'on' : 'off'}">${a.status}</span></span></div>
          <div class="srow"><span class="k">Created</span><span class="v">${U.day(a.createdAt)}</span></div>
          <div class="srow"><span class="k">Last login</span><span class="v">${a.lastLogin ? U.time(a.lastLogin) : 'never'}</span></div>
          <div class="srow"><span class="k">Brokerage paid</span><span class="v">${U.inr(m.st.brokerage, 2)}</span></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="btn sm" data-act="edit-acc" data-v="${a.id}">Edit details</button>
          <button class="btn sm" data-act="add-capital" data-v="${a.id}">Add capital</button>
          <button class="btn sm" data-act="toggle-acc" data-v="${a.id}">${a.status === 'active' ? 'Suspend' : 'Activate'}</button>
          <button class="btn sm danger" data-act="del-acc" data-v="${a.id}">Delete</button>
        </div>
        <div class="sectitle">Holdings</div>
        ${hs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Avg</th><th>P&L</th></tr></thead><tbody>
          ${hs.map(function (h) { return `<tr><td>${U.esc(h.symbol)}</td><td class="${h.side === 'BUY' ? 'up' : 'down'}">${h.side}</td><td>${h.lots}</td><td>${U.fmt(h.avg, h.dec)}</td><td class="${U.cls(h.pnl)}">${U.signedInr(h.pnl)}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<div class="hint" style="padding:8px 0">No open positions.</div>'}
        <div class="sectitle">Order history (${trades.length})</div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Entry</th><th>Status</th><th>P&L</th></tr></thead><tbody>
          ${trades.map(function (t) {
            const pnl = t.status === 'ACTIVE' ? Engine.mtm(t) : t.status === 'PENDING' ? 0 : t.pnl;
            return `<tr><td>${U.esc(t.symbol)}<div class="hint">${U.time(t.createdAt)}</div></td><td class="${t.side === 'BUY' ? 'up' : 'down'}">${t.side}</td><td>${t.lots}</td><td>${t.entry ? U.fmt(t.entry, t.dec) : U.fmt(t.limit, t.dec)}</td><td class="hint">${t.status}</td><td class="${U.cls(pnl)}">${U.signedInr(pnl)}</td></tr>`;
          }).join('')}
        </tbody></table></div>
      </div>
    </div>`;
  }

  /* ---------------- modal ---------------- */
  function modalHTML() {
    const k = S.modal.kind;
    let inner = '';
    if (k === 'new' || k === 'edit') {
      const a = k === 'edit' ? Engine.acc(S.modal.id) : null;
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">${k === 'edit' ? 'Edit account' : 'Create account'}</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b">
        <label class="fld"><span>Full name</span><input class="inp" id="fName" value="${a ? U.esc(a.name) : ''}" placeholder="As it should appear in the app" /></label>
        <div class="formrow">
          <label class="fld"><span>Email</span><input class="inp" id="fEmail" value="${a ? U.esc(a.email || '') : ''}" placeholder="name@email.com" /></label>
          <label class="fld"><span>Phone</span><input class="inp" id="fPhone" value="${a ? U.esc(a.phone || '') : ''}" placeholder="+91 ..." /></label>
        </div>
        <div class="formrow">
          <label class="fld"><span>Opening capital (&#8377;)</span><input class="inp" id="fCap" type="number" value="${a ? a.capital : Store.db.settings.defaultCapital}" /></label>
          <label class="fld"><span>${k === 'edit' ? 'New password (optional)' : 'Password to hand out'}</span><input class="inp" id="fPass" value="${a && !serverMode() ? U.esc(a.password) : ''}" placeholder="leave blank to auto-generate" /></label>
        </div>
        <label class="fld"><span>Note</span><input class="inp" id="fNote" value="${a ? U.esc(a.note || '') : ''}" placeholder="e.g. referred by..." /></label>
      </div>
      <div class="modal-f"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="${k === 'edit' ? 'save-edit' : 'create-acc'}" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Saving…' : (k === 'edit' ? 'Save changes' : 'Create &amp; show credentials')}</button></div>`;
    } else if (k === 'creds') {
      const a = Engine.acc(S.modal.id);
      const pass = S.modal.pass || (a && a.password) || '';
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">Credentials ready</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b">
        <div class="hint" style="margin-bottom:12px">Send exactly this to ${U.esc(a ? a.name : '')}. They log in with the Client ID and password — there is no sign-up screen.</div>
        <div class="card pad" style="font-size:15px;line-height:2">
          <div>App: <b>${location.host || 'tradefy.app'}</b></div>
          <div>Client ID: <b style="color:#b9d1ff;letter-spacing:.06em">${S.modal.id}</b></div>
          <div>Password: <b>${U.esc(pass)}</b></div>
          <div>Opening capital: <b>${U.inr(a ? a.capital : 0, 2)}</b></div>
        </div>
        <div class="hint" style="margin-top:10px">This password is shown once. Copy it now — if you lose it, use Reset to make a new one.</div>
        <button class="btn block" style="margin-top:12px" data-act="copy-creds" data-v="${S.modal.id}" data-pass="${U.esc(pass)}">Copy message</button>
      </div>
      <div class="modal-f"><button class="btn primary" data-act="close-modal">Done</button></div>`;
    } else if (k === 'capital') {
      const a = Engine.acc(S.modal.id);
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">Adjust capital — ${U.esc(a.name)}</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b"><label class="fld"><span>Amount (negative to withdraw)</span><input class="inp" id="capAmt" type="number" placeholder="50000" /></label>
      <div class="hint">Current opening capital: ${U.inr(a.capital, 2)}</div></div>
      <div class="modal-f"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="apply-capital" data-v="${a.id}">Apply</button></div>`;
    } else if (k === 'notice') {
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">New notice</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b"><label class="fld"><span>Title</span><input class="inp" id="nTitle" placeholder="Contract rollover" /></label>
      <label class="fld"><span>Body</span><textarea class="inp" id="nBody" rows="3" placeholder="Details for your clients"></textarea></label></div>
      <div class="modal-f"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="save-notice">Publish</button></div>`;
    }
    return `<div class="modal" data-act="modal-bg"><div class="modal-card">${inner}</div></div>`;
  }

  /* ---------------- render ---------------- */
  function render() {
    hideBoot();
    if (!S.authed) {
      root.innerHTML = loginHTML();
      const u = document.getElementById('adUser'), p = document.getElementById('adPass'), e = document.getElementById('adErr'), btn = document.getElementById('adGo');
      async function go() {
        e.textContent = '';
        btn.disabled = true; btn.textContent = 'Checking…';
        try {
          if (serverMode()) {
            await Api.adminLogin(u.value.trim(), p.value);
            Store.remote = true;
            const st = await Api.stateOrNull();
            if (st) Store.apply(st);
          } else {
            const ad = Store.db.admin;
            if (!(u.value.trim() === ad.user && p.value === ad.pass)) { e.textContent = 'Wrong console credentials.'; return; }
          }
          S.authed = true;
          try { sessionStorage.setItem(AKEY, '1'); } catch (err) {}
          render();
        } catch (err) {
          e.textContent = err.message || 'Could not sign in.';
        } finally {
          btn.disabled = false; btn.textContent = 'Enter console';
        }
      }
      btn.addEventListener('click', go);
      p.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go(); });
      p.focus();
      return;
    }
    root.innerHTML = shellHTML();
  }

  /* live refresh: keep scroll position, update values */
  function softRefresh() {
    if (!S.authed || S.modal) return;
    if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const y = window.scrollY;
    const dscroll = S.drawer ? (document.querySelector('.drawer') || {}).scrollTop || 0 : 0;
    const body = document.getElementById('admBody');
    if (body) body.innerHTML = sectionHTML();
    const dr = document.querySelector('.drawer');
    if (dr && S.drawer) {
      const tmp = document.createElement('div');
      tmp.innerHTML = drawerHTML();
      const next = tmp.firstElementChild;
      if (next) { dr.replaceWith(next); const nd = document.querySelector('.drawer'); if (nd) nd.scrollTop = dscroll; }
    }
    window.scrollTo(0, y);
  }

  /* pull the shared book every few seconds */
  let lastSync = 0;
  async function sync() {
    if (!serverMode() || !S.authed) return;
    if (Date.now() - lastSync < 3500) return;
    lastSync = Date.now();
    const st = await Api.stateOrNull();
    if (!st) return;
    Store.apply(st);
    softRefresh();
  }

  /* after a write, apply the returned book immediately */
  function applyResponse(r) {
    if (r && r.state) { Store.apply(r.state); }
  }

  /* ---------------- events ---------------- */
  root.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    switch (act) {
      case 'sec': S.sec = v; S.drawer = null; render(); break;
      case 'logout':
        S.authed = false;
        try { sessionStorage.removeItem(AKEY); } catch (err) {}
        if (serverMode()) Api.logout();
        Store.remote = false;
        render(); break;
      case 'new-account': S.modal = { kind: 'new' }; render(); break;
      case 'close-modal': case 'modal-bg':
        if (act === 'modal-bg' && e.target !== el) break;
        S.modal = null; render(); break;
      case 'open-acc': S.drawer = v; render(); break;
      case 'close-drawer': S.drawer = null; render(); break;
      case 'edit-acc': S.modal = { kind: 'edit', id: v }; render(); break;
      case 'add-capital': S.modal = { kind: 'capital', id: v }; render(); break;
      case 'create-acc': createAccount(); break;
      case 'save-edit': saveEdit(v); break;
      case 'apply-capital': applyCapital(v); break;
      case 'reset-pass': resetPass(v); break;
      case 'toggle-acc': toggleAcc(v); break;
      case 'del-acc': delAcc(v); break;
      case 'force-close': forceClose(v); break;
      case 'cancel-trade': cancelTrade(v); break;
      case 'save-instruments': saveInstruments(); break;
      case 'save-settings': saveSettings(); break;
      case 'new-notice': S.modal = { kind: 'notice' }; render(); break;
      case 'save-notice': saveNotice(); break;
      case 'del-notice':
        Store.db.settings.notices = Store.db.settings.notices.filter(function (n) { return n.id !== v; });
        if (serverMode() && Store.remote) Api.adminSettings({ notices: Store.db.settings.notices }).then(applyResponse).catch(function (err) { TFX.toast(err.message, 'err'); });
        else Store.save();
        render(); break;
      case 'save-admin-pass': saveAdminPass(); break;
      case 'export-json': exportJson(); break;
      case 'reset-demo': resetDemo(); break;
      case 'copy-creds': copyCreds(el); break;
    }
  });

  root.addEventListener('input', function (e) {
    if (e.target.id === 'accQ') {
      S.q = e.target.value;
      const body = document.getElementById('admBody');
      body.innerHTML = accountsHTML();
      const inp = document.getElementById('accQ');
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  /* ---------------- actions ---------------- */
  async function createAccount() {
    const name = document.getElementById('fName').value.trim();
    if (!name) return TFX.toast('Name is required', 'err');
    const payload = {
      name: name,
      email: document.getElementById('fEmail').value.trim(),
      phone: document.getElementById('fPhone').value.trim(),
      capital: Number(document.getElementById('fCap').value) || Store.db.settings.defaultCapital,
      password: document.getElementById('fPass').value.trim(),
      note: document.getElementById('fNote').value.trim()
    };
    if (serverMode()) {
      if (S.busy) return;
      S.busy = true; render();
      try {
        const r = await Api.adminCreate(payload);
        applyResponse(r);
        S.busy = false;
        S.modal = { kind: 'creds', id: r.id, pass: r.password };
        render();
      } catch (err) {
        S.busy = false;
        TFX.toast(err.message, 'err');
        render();
      }
      return;
    }

    let pass = payload.password;
    if (!pass) pass = U.uid('tf').toLowerCase();
    let n2 = 1;
    Store.db.accounts.forEach(function (a) { const mm = /^TD(\d+)$/.exec(a.id); if (mm) n2 = Math.max(n2, Number(mm[1]) + 1); });
    const id = 'TD' + String(n2).padStart(4, '0');
    Store.db.accounts.push({
      id: id, name: payload.name, email: payload.email, phone: payload.phone,
      capital: payload.capital, password: pass, status: 'active', createdAt: Date.now(), lastLogin: null,
      sections: ['MCX', 'NSE', 'OPTIONS'], note: payload.note,
      watch: ['GOLD', 'SILVER', 'CRUDEOIL', 'NIFTY', 'BANKNIFTY']
    });
    Store.save();
    S.modal = { kind: 'creds', id: id, pass: pass };
    render();
  }

  async function saveEdit(id) {
    const a = Engine.acc(id);
    const payload = {
      name: document.getElementById('fName').value.trim() || a.name,
      email: document.getElementById('fEmail').value.trim(),
      phone: document.getElementById('fPhone').value.trim(),
      capital: Number(document.getElementById('fCap').value) || a.capital,
      note: document.getElementById('fNote').value.trim()
    };
    const pw = document.getElementById('fPass').value.trim();
    if (pw) payload.password = pw;

    if (serverMode() && Store.remote) {
      try {
        const r = await Api.adminUpdate(id, payload);
        applyResponse(r);
        S.modal = null; render(); TFX.toast('Saved', 'ok');
      } catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Object.assign(a, payload);
    if (pw) a.password = pw;
    Store.save(); S.modal = null; render(); TFX.toast('Saved', 'ok');
  }

  async function applyCapital(id) {
    const amt = Number(document.getElementById('capAmt').value);
    if (!amt) return TFX.toast('Enter an amount', 'err');
    if (serverMode() && Store.remote) {
      try {
        const r = await Api.adminUpdate(id, { addCapital: amt });
        applyResponse(r);
        S.modal = null; render(); TFX.toast('Capital adjusted by ' + U.inr(amt, 0), 'ok');
      } catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Engine.acc(id).capital += amt;
    Store.save(); S.modal = null; render(); TFX.toast('Capital adjusted by ' + U.inr(amt, 0), 'ok');
  }

  async function resetPass(id) {
    const np = 'tf' + Math.random().toString(36).slice(2, 8);
    if (serverMode() && Store.remote) {
      try {
        const r = await Api.adminUpdate(id, { password: np });
        applyResponse(r);
        const a = Engine.acc(id);
        S.modal = { kind: 'creds', id: id, pass: np };
        render();
      } catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    const a = Engine.acc(id);
    a.password = np; Store.save();
    S.modal = { kind: 'creds', id: id, pass: np };
    render();
  }

  async function toggleAcc(id) {
    const a = Engine.acc(id);
    const next = a.status === 'active' ? 'suspended' : 'active';
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminUpdate(id, { status: next })); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    a.status = next; Store.save(); render();
  }

  async function delAcc(id) {
    const a = Engine.acc(id);
    if (!confirm('Delete ' + a.name + ' and all their trades?')) return;
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminDelete(id)); S.drawer = null; render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Store.db.accounts = Store.db.accounts.filter(function (x) { return x.id !== id; });
    Store.db.trades = Store.db.trades.filter(function (t) { return t.accountId !== id; });
    Store.save(); S.drawer = null; render();
  }

  async function forceClose(id) {
    const t = Engine.find(id);
    if (!t) return;
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminClose(id, Feed.price(t.symbol))); TFX.toast('Position closed', 'ok'); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    const r = Engine.close(t);
    TFX.toast(r.message, r.ok ? 'ok' : 'err');
    render();
  }

  async function cancelTrade(id) {
    const t = Engine.find(id);
    if (!t) return;
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.cancel(id)); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Engine.cancel(t); render();
  }

  async function saveInstruments() {
    const ov = {};
    document.querySelectorAll('[data-fee]').forEach(function (inp) {
      const sym = inp.getAttribute('data-fee');
      const capEl = document.querySelector('[data-cap="' + sym + '"]');
      ov[sym] = { fee: Number(inp.value), cap: Number(capEl.value) };
    });
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminSettings({ overrides: ov })); TFX.toast('Instrument settings saved', 'ok'); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Store.db.settings.overrides = ov; Store.save(); TFX.toast('Instrument settings saved', 'ok');
  }

  async function saveSettings() {
    const payload = {
      marginPct: Number(document.getElementById('stMargin').value) || 5,
      defaultCapital: Number(document.getElementById('stCap').value) || 500000,
      ticker: document.getElementById('stTicker').value
    };
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminSettings(payload)); TFX.toast('Settings saved', 'ok'); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    Object.assign(Store.db.settings, payload);
    Store.save(); TFX.toast('Settings saved', 'ok');
  }

  async function saveNotice() {
    const t = document.getElementById('nTitle').value.trim();
    const b = document.getElementById('nBody').value.trim();
    if (!t) return TFX.toast('Give the notice a title', 'err');
    Store.db.settings.notices.unshift({ id: U.uid('N'), at: Date.now(), title: t, body: b });
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminSettings({ notices: Store.db.settings.notices })); }
      catch (err) { TFX.toast(err.message, 'err'); }
    } else Store.save();
    S.modal = null; render();
  }

  async function saveAdminPass() {
    const p0 = document.getElementById('adP0').value, p1 = document.getElementById('adP1').value;
    if (p1.length < 6) return TFX.toast('Use at least 6 characters', 'err');
    if (serverMode() && Store.remote) {
      try { applyResponse(await Api.adminSettings({ currentPass: p0, adminPass: p1 })); TFX.toast('Console password updated', 'ok'); render(); }
      catch (err) { TFX.toast(err.message, 'err'); }
      return;
    }
    if (p0 !== Store.db.admin.pass) return TFX.toast('Current console password is wrong', 'err');
    Store.db.admin.pass = p1; Store.save(); TFX.toast('Console password updated', 'ok'); render();
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(Store.db, null, 2)], { type: 'application/json' });
    const a2 = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a2.href = url;
    a2.download = 'tradefy-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a2);
    a2.click();
    a2.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function resetDemo() {
    if (serverMode()) return TFX.toast('Reset only works in local mode. On a server, delete accounts individually.', 'err');
    if (!confirm('Wipe all accounts and trades and restore the demo book?')) return;
    Store.db = Store.seed(); Store.saveNow(); render(); TFX.toast('Demo book restored', 'ok');
  }

  function copyCreds(el) {
    const id = el.getAttribute('data-v');
    const pass = el.getAttribute('data-pass');
    const a = Engine.acc(id);
    const msg = 'Tradefy login\nClient ID: ' + id + '\nPassword: ' + pass + '\nApp: ' + (location.host || 'tradefy.app');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).then(function () { TFX.toast('Copied', 'ok'); })
        .catch(function () { TFX.toast(msg); });
    } else TFX.toast(msg);
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    await Store.load();
    try { S.authed = sessionStorage.getItem(AKEY) === '1'; } catch (e) {}
    render();
    setInterval(function () {
      if (!S.authed) return;
      if (S.sec === 'dash' || S.sec === 'trades' || S.sec === 'risk') softRefresh();
    }, 1500);
    setInterval(sync, 3500);
  }

  boot().catch(function (e) {
    const b = document.getElementById('boot');
    if (b) {
      b.className = 'err';
      const m = document.getElementById('bootMsg');
      if (m) m.textContent = 'Could not start: ' + (e && e.message ? e.message : 'unknown error');
    }
  });
})();
