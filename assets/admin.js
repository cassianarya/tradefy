/* ============================================================
   Tradefy Desk — admin console (developer only)
   ------------------------------------------------------------
   Two modes:
     shared — a server is configured; every client is visible
     local  — no server; reads this browser only
   ============================================================ */
(function () {
  'use strict';
  const TFX = window.TFX, U = TFX.U, Feed = TFX.Feed, Store = TFX.Store, Engine = TFX.Engine, Api = TFX.Api;
  const root = document.getElementById('root');
  const AKEY = 'tradefy.admin.v1';

  const S = {
    authed: false, sec: 'dash', q: '', drawer: null, modal: null, busy: false,
    scripts: { ex: 'ALL', side: 'ALL' },
    users: { show: 'ALL' },
    closed: { range: 'ALL', q: '' },
    log: { q: '' }
  };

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
      bell: '<path d="M18 9a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6"/><path d="M10.5 20a2 2 0 003 0"/>',
      coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M14.5 9.5h-4a1.8 1.8 0 000 3.6h3a1.8 1.8 0 010 3.6h-4"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/>',
      down: '<path d="M12 4v12"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>',
      alert: '<path d="M12 3l9 16H3z"/><path d="M12 9v5"/><path d="M12 17h.01"/>'
    }[n] || '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  }

  /* ---------------- derived numbers ---------------- */
  function accMetrics(a) {
    const st = Engine.stats(a.id);
    return { st: st, equity: st.ledger + st.unrealized, ret: a.capital ? (st.netRealized / a.capital) * 100 : 0 };
  }
  function bookTotals() {
    const t = {
      capital: 0, ledger: 0, unrealized: 0, realized: 0, brokerage: 0,
      open: 0, pending: 0, accounts: Store.db.accounts.length, active: 0, equity: 0
    };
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

  function byScript(status) {
    const map = {};
    Store.db.trades.forEach(function (t) {
      if (status && t.status !== status) return;
      if (!status && t.status === 'PENDING') return;
      const k = t.symbol;
      if (!map[k]) map[k] = { sym: k, ex: Feed.get(k).ex, lots: 0, buy: 0, sell: 0, gross: 0, brokerage: 0, closed: 0 };
      const m = map[k];
      m.lots += t.lots;
      if (t.side === 'BUY') m.buy += t.lots; else m.sell += t.lots;
      m.brokerage += (t.entryFee || 0) + (t.exitFee || 0);
      if (t.status === 'ACTIVE') m.gross += Engine.mtm(t);
      if (t.status === 'CLOSED') { m.gross += t.pnl || 0; m.closed++; }
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return (b.buy + b.sell) - (a.buy + a.sell); });
  }

  function pnlSince(ms) {
    let total = 0, fees = 0;
    Store.db.trades.forEach(function (t) {
      const at = t.closedAt || t.createdAt;
      if (at < ms) return;
      fees += (t.entryFee || 0) + (t.exitFee || 0);
      if (t.status === 'CLOSED') total += t.pnl || 0;
      if (t.status === 'ACTIVE') total += Engine.mtm(t);
    });
    return { net: total - fees, gross: total, fees: fees };
  }
  function weekStart() {
    const d = new Date();
    const day = (d.getDay() + 6) % 7;
    d.setHours(0, 0, 0, 0);
    return d.getTime() - day * 86400000;
  }
  function lastLogin() {
    let best = null, who = null;
    Store.db.accounts.forEach(function (a) {
      if (a.lastLogin && (!best || a.lastLogin > best)) { best = a.lastLogin; who = a; }
    });
    return { at: best, who: who };
  }
  function lowBalance() {
    return Store.db.accounts.map(function (a) {
      const st = Engine.stats(a.id);
      return { a: a, st: st, alert: st.ledger < 0 || (st.ledger > 0 && st.reqMargin > st.ledger * 0.9) };
    }).filter(function (r) { return r.alert; });
  }

  /* ---------------- login gate ---------------- */
  function loginHTML() {
    return `<div class="login"><div class="lg-card">
      <div class="lg-brand"><div class="logo" style="background:linear-gradient(145deg,#5b93ff,#2d5fe0);box-shadow:0 8px 22px -8px rgba(61,125,255,.8)">${ico('chart')}</div>
        <div><div class="lg-name">Tradefy Desk</div><div class="lg-sub">Developer control panel</div></div></div>
      <label class="fld"><span>User</span><input class="inp" id="adUser" value="admin" autocomplete="username" /></label>
      <label class="fld"><span>Password</span><input class="inp" id="adPass" type="password" placeholder="••••••••" /></label>
      <div class="lg-err" id="adErr"></div>
      <button class="btn primary block" id="adGo">Enter console</button>
    </div></div>`;
  }

  /* ---------------- shell ---------------- */
  const NAV = [
    ['group', 'Overview'],
    ['dash', 'Dashboard', 'dash'],
    ['live', 'Live M2M', 'live'],
    ['group', 'Trading'],
    ['scripts', 'Active Trade \u2014 Script Wise', 'chart'],
    ['users', 'Active Trade \u2014 User Wise', 'users'],
    ['closed-script', 'Closed \u2014 Script Wise', 'pie'],
    ['closed-user', 'Closed \u2014 User Wise', 'file'],
    ['pending', 'Pending Orders', 'clock'],
    ['report', 'Buy/Sell Report', 'down'],
    ['group', 'Money'],
    ['pl', 'Profit / Loss', 'coin'],
    ['brokerage', 'Brokerage', 'sliders'],
    ['alerts', 'Low Balance Alert', 'alert'],
    ['group', 'Clients'],
    ['accounts', 'User Management', 'users'],
    ['log', 'Activity Log', 'clock'],
    ['group', 'Setup'],
    ['instruments', 'Instruments', 'sliders'],
    ['backup', 'Download Backup', 'down'],
    ['settings', 'Desk Settings', 'bell']
  ];

  function connBadge() {
    if (!serverMode()) return '<span class="badge" title="No server — this browser only">This device</span>';
    if (Store.remote) return '<span class="badge on">Live</span>';
    return '<span class="badge off">Server offline</span>';
  }

  function shellHTML() {
    const b = bookTotals();
    const nav = NAV.map(function (n) {
      if (n[0] === 'group') return `<div class="nav-cap">${n[1]}</div>`;
      return `<button class="navlink ${S.sec === n[0] ? 'on' : ''}" data-act="sec" data-v="${n[0]}" title="${n[1]}">${ico(n[2])}<span class="nl">${n[1]}</span></button>`;
    }).join('');
    return `<div class="adm">
      <aside class="adm-side">
        <div class="brand"><div class="logo" style="background:linear-gradient(145deg,#5b93ff,#2d5fe0)">${ico('chart')}</div>
          <div><div class="bname">Tradefy</div><div class="btag">Desk</div></div></div>
        ${nav}
        <div class="side-foot">
          <div>${b.accounts} clients &middot; ${b.open} open</div>
          <button class="navlink" data-act="logout" style="margin-top:6px;padding-left:0">${ico('out')}<span class="nl">Lock console</span></button>
        </div>
      </aside>
      <main class="adm-main">
        <div class="adm-top">
          <h2>${(NAV.filter(function (n) { return n[0] === S.sec; })[0] || ['', 'Dashboard'])[1]}</h2>
          ${connBadge()}
          <div style="flex:1"></div>
          <div class="wallet">${ico('coin')}${U.fmt(b.equity, 2)}</div>
          <button class="btn sm primary" data-act="new-account">${ico('plus')} Client</button>
        </div>
        <div class="adm-body" id="admBody">${sectionHTML()}</div>
      </main>
    </div>
    ${S.drawer ? drawerHTML() : ''}
    ${S.modal ? modalHTML() : ''}`;
  }

  function sectionHTML() {
    switch (S.sec) {
      case 'dash': return dashHTML();
      case 'live': return liveHTML();
      case 'scripts': return scriptsHTML();
      case 'users': return usersHTML();
      case 'closed-script': return closedScriptHTML();
      case 'closed-user': return closedUserHTML();
      case 'pending': return pendingHTML();
      case 'report': return reportHTML();
      case 'pl': return plHTML();
      case 'brokerage': return brokerageHTML();
      case 'alerts': return alertsHTML();
      case 'accounts': return accountsHTML();
      case 'log': return logHTML();
      case 'instruments': return instrumentsHTML();
      case 'backup': return backupHTML();
      default: return settingsHTML();
    }
  }

  /* ---------------- dashboard ---------------- */
  function dashHTML() {
    const b = bookTotals();
    const wk = pnlSince(weekStart());
    const ll = lastLogin();
    const alerts = lowBalance();
    const perEx = {};
    byScript(null).forEach(function (r) {
      if (!perEx[r.ex]) perEx[r.ex] = { gross: 0, brokers: 0 };
      perEx[r.ex].gross += r.gross;
      perEx[r.ex].brokers += r.brokerage;
    });

    const rows = Store.db.accounts.map(function (a) {
      const st = Engine.stats(a.id);
      return { a: a, st: st };
    });

    const m2mRows = `
      <div class="tbl-wrap"><table class="tbl tight">
        <thead><tr><th>User ID</th><th>Active P&amp;L</th><th>Trades</th><th>Ledger</th><th>Equity</th></tr></thead>
        <tbody>
          <tr class="total"><td>Total</td><td class="${U.cls(b.unrealized)}">${U.signed(b.unrealized, 0)}</td><td>${b.open}</td><td>${U.fmt(b.ledger, 0)}</td><td>${U.fmt(b.equity, 0)}</td></tr>
          ${rows.map(function (r) {
            return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
              <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
              <td class="${U.cls(r.st.unrealized)}">${U.signed(r.st.unrealized, 0)}</td>
              <td>${r.st.openCount}</td>
              <td>${U.fmt(r.st.ledger, 0)}</td>
              <td>${U.fmt(r.st.ledger + r.st.unrealized, 0)}</td>
            </tr>`;
          }).join('')}
        </tbody></table></div>`;

    return `
    <div class="hero">
      <div class="grow">
        <h1 class="h1">Welcome to Tradefy</h1>
        <div class="h2">${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })} &middot; ${new Date().toLocaleTimeString('en-IN', { hour12: false })}</div>
      </div>
    </div>
    <div class="tickline"><div>${U.esc(Store.db.settings.ticker || 'Tradefy desk')}</div></div>
    <div class="meta-strip">
      <span>Last activity: <b>${ll.at ? U.time(ll.at) + ' \u2014 ' + U.esc(ll.who ? ll.who.name : '') : 'none yet'}</b></span>
      <span>Open positions: <b>${b.open}</b></span>
      <span>Pending: <b>${b.pending}</b></span>
    </div>

    ${alerts.length ? `<div class="tickline" style="background:rgba(240,185,11,.08);border-color:rgba(240,185,11,.25)"><div style="color:#f5d072">Low balance alert: ${alerts.map(function (r) { return U.esc(r.a.name) + ' (' + U.fmt(r.st.ledger, 0) + ')'; }).join(' \u00b7 ')}</div></div>` : ''}

    <div class="mcard">
      <h4>LIVE M2M</h4>
      <div class="mb" style="padding:0">${m2mRows}</div>
    </div>

    <div class="mgrid">
      <div class="mcard">
        <h4>Weekly Profit / Loss</h4>
        <div class="mb">
          <div class="mini-k">Net Profit / Loss</div>
          <div class="bigmoney ${U.cls(wk.net)}">${U.signed(wk.net, 2)}</div>
          <div class="srow" style="padding:6px 0"><span class="k">Gross</span><span class="v ${U.cls(wk.gross)}">${U.signed(wk.gross, 2)}</span></div>
          <div class="srow" style="padding:6px 0"><span class="k">Brokerage</span><span class="v">${U.fmt(wk.fees, 2)}</span></div>
        </div>
      </div>

      <div class="mcard">
        <h4>Profit / Loss</h4>
        <div class="mb">
          ${Object.keys(perEx).length ? Object.keys(perEx).map(function (ex) {
            return `<div class="srow" style="padding:6px 0"><span class="k">${ex}</span><span class="v ${U.cls(perEx[ex].gross)}">${U.signed(perEx[ex].gross, 2)}</span></div>`;
          }).join('') : '<div class="hint">No trades yet.</div>'}
          <div class="mini-k" style="margin-top:10px">Equity</div>
          <div class="mini-v">${U.fmt(b.equity, 2)}</div>
        </div>
      </div>

      <div class="mcard">
        <h4>Brokerage</h4>
        <div class="mb">
          ${Object.keys(perEx).length ? Object.keys(perEx).map(function (ex) {
            return `<div class="srow" style="padding:6px 0"><span class="k">${ex}</span><span class="v">${U.fmt(perEx[ex].brokers, 2)}</span></div>`;
          }).join('') : '<div class="hint">None yet.</div>'}
          <div class="mini-k" style="margin-top:10px">Total collected</div>
          <div class="mini-v">${U.fmt(b.brokerage, 2)}</div>
        </div>
      </div>
    </div>`;
  }

  /* ---------------- live M2M ---------------- */
  function liveHTML() {
    const rows = Store.db.accounts.map(function (a) {
      const st = Engine.stats(a.id);
      return { a: a, st: st };
    }).sort(function (x, y) { return y.st.unrealized - x.st.unrealized; });
    const totU = rows.reduce(function (s, r) { return s + r.st.unrealized; }, 0);
    return `
    <div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>User ID</th><th>Open</th><th>Active P&amp;L</th><th>Ledger</th><th>Blocked margin</th><th>Equity (M2M)</th></tr></thead>
      <tbody>
        <tr class="total"><td>Total</td><td>${rows.reduce(function (s, r) { return s + r.st.openCount; }, 0)}</td>
          <td class="${U.cls(totU)}">${U.signed(totU, 0)}</td>
          <td>${U.fmt(rows.reduce(function (s, r) { return s + r.st.ledger; }, 0), 0)}</td>
          <td>${U.fmt(rows.reduce(function (s, r) { return s + r.st.reqMargin; }, 0), 0)}</td>
          <td>${U.fmt(rows.reduce(function (s, r) { return s + r.st.ledger + r.st.unrealized; }, 0), 0)}</td></tr>
        ${rows.map(function (r) {
          return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
            <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
            <td>${r.st.openCount}</td>
            <td class="${U.cls(r.st.unrealized)}">${U.signed(r.st.unrealized, 2)}</td>
            <td class="${r.st.ledger < 0 ? 'down' : ''}">${U.fmt(r.st.ledger, 2)}</td>
            <td>${U.fmt(r.st.reqMargin, 0)}</td>
            <td>${U.fmt(r.st.ledger + r.st.unrealized, 2)}</td>
          </tr>`;
        }).join('')}
      </tbody></table></div>`;
  }

  /* ---------------- script wise ---------------- */
  function scriptsHTML() {
    const f = S.scripts;
    let rows = byScript('ACTIVE');
    if (f.ex !== 'ALL') rows = rows.filter(function (r) { return r.ex === f.ex; });
    if (f.side === 'BUY') rows = rows.filter(function (r) { return r.buy > 0; });
    if (f.side === 'SELL') rows = rows.filter(function (r) { return r.sell > 0; });

    const body = rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Exchange</th><th>Script</th><th>Net Buy/Sell</th><th>Active Buy</th><th>Active Sell</th><th>Open P&amp;L</th></tr></thead>
      <tbody>${rows.map(function (r) {
        const net = r.buy - r.sell;
        return `<tr>
          <td class="hint">${r.ex}</td>
          <td class="script"><b>${U.esc(r.sym)}</b><span>${U.esc(Feed.expiry(r.sym))}</span></td>
          <td class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net > 0 ? '+' : ''}${net}</td>
          <td class="pos">${r.buy}</td>
          <td class="neg">${r.sell}</td>
          <td class="${U.cls(r.gross)}">${U.signedInr(r.gross)}</td>
        </tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty-mini">No active positions.</div>';

    return `
    <div class="filters">
      <div class="fseg">${['ALL', 'MCX', 'NSE'].map(function (x) {
        return `<button class="${f.ex === x ? 'on' : ''}" data-act="fex" data-v="${x}">${x === 'ALL' ? 'All' : x}</button>`;
      }).join('')}</div>
      <div class="fseg">${[['ALL', 'All'], ['BUY', 'Buy only'], ['SELL', 'Sell only']].map(function (x) {
        return `<button class="${f.side === x[0] ? 'on' : ''}" data-act="fside" data-v="${x[0]}">${x[1]}</button>`;
      }).join('')}</div>
    </div>
    ${body}`;
  }

  /* ---------------- user wise ---------------- */
  function usersHTML() {
    const show = S.users.show;
    const rows = [];
    Store.db.accounts.forEach(function (a) {
      const list = Engine.trades(a.id).filter(function (t) { return t.status === 'ACTIVE'; });
      if (!list.length && show === 'ALL') return;
      let gross = 0, brokers = 0, lots = 0;
      list.forEach(function (t) { gross += Engine.mtm(t); brokers += t.entryFee || 0; lots += t.lots; });
      rows.push({ a: a, trades: list.length, lots: lots, gross: gross, brokers: brokers });
    });
    rows.sort(function (x, y) { return y.gross - x.gross; });
    const tg = rows.reduce(function (s, r) { return s + r.gross; }, 0);
    const tb = rows.reduce(function (s, r) { return s + r.brokers; }, 0);

    const body = rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>User</th><th>Active Trades</th><th>Lots</th><th>Gross P&amp;L</th><th>Brokerage</th><th>Net</th></tr></thead>
      <tbody>
        ${rows.map(function (r) {
          return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
            <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
            <td>${r.trades}</td><td>${r.lots}</td>
            <td class="${U.cls(r.gross)}">${U.signed(r.gross, 0)}</td>
            <td>${U.fmt(r.brokers, 0)}</td>
            <td class="${U.cls(r.gross - r.brokers)}">${U.signed(r.gross - r.brokers, 0)}</td>
          </tr>`;
        }).join('')}
        <tr class="total"><td>Total</td><td>${rows.reduce(function (s, r) { return s + r.trades; }, 0)}</td><td>${rows.reduce(function (s, r) { return s + r.lots; }, 0)}</td>
          <td class="${U.cls(tg)}">${U.signed(tg, 0)}</td><td>${U.fmt(tb, 0)}</td><td class="${U.cls(tg - tb)}">${U.signed(tg - tb, 0)}</td></tr>
      </tbody></table></div>` : '<div class="empty-mini">Nobody is holding a position right now.</div>';

    return `
    <div class="filters"><div class="fseg">${[['ALL', 'All users'], ['OPEN', 'Only with positions']].map(function (x) {
      return `<button class="${show === x[0] ? 'on' : ''}" data-act="fshow" data-v="${x[0]}">${x[1]}</button>`;
    }).join('')}</div></div>
    ${body}`;
  }

  /* ---------------- closed trades ---------------- */
  function closedRows(filterUser) {
    let list = Store.db.trades.filter(function (t) { return t.status === 'CLOSED'; });
    if (filterUser) list = list.filter(function (t) { return t.accountId === filterUser; });
    return list.sort(function (a, b) { return (b.closedAt || 0) - (a.closedAt || 0); });
  }

  function closedScriptHTML() {
    const rows = byScript('CLOSED').filter(function (r) { return r.closed > 0; });
    return rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Exchange</th><th>Script</th><th>Closed trades</th><th>Gross P&amp;L</th><th>Brokerage</th><th>Net</th></tr></thead>
      <tbody>${rows.map(function (r) {
        return `<tr><td class="hint">${r.ex}</td>
          <td class="script"><b>${U.esc(r.sym)}</b><span>${U.esc(Feed.expiry(r.sym))}</span></td>
          <td>${r.closed}</td>
          <td class="${U.cls(r.gross)}">${U.signed(r.gross, 2)}</td>
          <td>${U.fmt(r.brokerage, 2)}</td>
          <td class="${U.cls(r.gross - r.brokerage)}">${U.signed(r.gross - r.brokerage, 2)}</td></tr>`;
      }).join('')}
      <tr class="total"><td colspan="3">Total</td>
        <td class="${U.cls(rows.reduce(function (s, r) { return s + r.gross; }, 0))}">${U.signed(rows.reduce(function (s, r) { return s + r.gross; }, 0), 2)}</td>
        <td>${U.fmt(rows.reduce(function (s, r) { return s + r.brokerage; }, 0), 2)}</td>
        <td class="${U.cls(rows.reduce(function (s, r) { return s + r.gross - r.brokerage; }, 0))}">${U.signed(rows.reduce(function (s, r) { return s + r.gross - r.brokerage; }, 0), 2)}</td></tr>
      </tbody></table></div>` : '<div class="empty-mini">No closed trades yet.</div>';
  }

  function closedUserHTML() {
    const rows = Store.db.accounts.map(function (a) {
      const list = closedRows(a.id);
      let gross = 0, brokers = 0;
      list.forEach(function (t) { gross += t.pnl || 0; brokers += (t.entryFee || 0) + (t.exitFee || 0); });
      return { a: a, n: list.length, gross: gross, brokers: brokers, net: gross - brokers };
    }).sort(function (x, y) { return y.net - x.net; });
    return rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>User</th><th>Closed trades</th><th>Gross P&amp;L</th><th>Brokerage</th><th>Net</th></tr></thead>
      <tbody>${rows.map(function (r) {
        return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
          <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
          <td>${r.n}</td>
          <td class="${U.cls(r.gross)}">${U.signed(r.gross, 2)}</td>
          <td>${U.fmt(r.brokers, 2)}</td>
          <td class="${U.cls(r.net)}">${U.signed(r.net, 2)}</td></tr>`;
      }).join('')}
      <tr class="total"><td colspan="2">Total</td>
        <td class="${U.cls(rows.reduce(function (s, r) { return s + r.gross; }, 0))}">${U.signed(rows.reduce(function (s, r) { return s + r.gross; }, 0), 2)}</td>
        <td>${U.fmt(rows.reduce(function (s, r) { return s + r.brokers; }, 0), 2)}</td>
        <td class="${U.cls(rows.reduce(function (s, r) { return s + r.net; }, 0))}">${U.signed(rows.reduce(function (s, r) { return s + r.net; }, 0), 2)}</td></tr>
      </tbody></table></div>` : '<div class="empty-mini">No closed trades yet.</div>';
  }

  /* ---------------- pending ---------------- */
  function pendingHTML() {
    const list = Store.db.trades.filter(function (t) { return t.status === 'PENDING'; })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
    if (!list.length) return '<div class="empty-mini">No pending orders.</div>';
    return `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Placed</th><th>User</th><th>Script</th><th>Side</th><th>Lots</th><th>Limit</th><th>LTP</th><th></th></tr></thead>
      <tbody>${list.map(function (t) {
        const acc = Engine.acc(t.accountId);
        return `<tr>
          <td class="hint">${U.time(t.createdAt)}</td>
          <td>${U.esc(acc ? acc.name : t.accountId)}<div class="hint">${t.accountId}</div></td>
          <td>${U.esc(t.symbol)}</td>
          <td class="${t.side === 'BUY' ? 'pos' : 'neg'}">${t.side}</td>
          <td>${t.lots}</td>
          <td>${U.fmt(t.limit, t.dec)}</td>
          <td>${U.fmt(Feed.price(t.symbol), t.dec)}</td>
          <td><button class="btn sm" data-act="cancel-trade" data-v="${t.id}">Cancel</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
  }

  /* ---------------- buy/sell report ---------------- */
  function reportHTML() {
    const q = (S.q || '').toUpperCase();
    const map = {};
    Store.db.trades.forEach(function (t) {
      if (q && t.symbol.toUpperCase().indexOf(q) < 0) return;
      if (!map[t.symbol]) map[t.symbol] = { sym: t.symbol, ex: Feed.get(t.symbol).ex, buy: 0, sell: 0, open: 0, closed: 0 };
      const m = map[t.symbol];
      if (t.side === 'BUY') m.buy += t.lots; else m.sell += t.lots;
      if (t.status === 'ACTIVE') m.open += t.lots;
      if (t.status === 'CLOSED') m.closed += t.lots;
    });
    const rows = Object.keys(map).map(function (k) { return map[k]; });
    rows.sort(function (a, b) { return (b.buy + b.sell) - (a.buy + a.sell); });
    return `
    <div class="filters"><input class="inp" id="repQ" placeholder="Keyword (e.g. GOLD)" value="${U.esc(S.q)}" /></div>
    ${rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Exchange</th><th>Script</th><th>Total Buy</th><th>Total Sell</th><th>Net</th><th>Open lots</th><th>Closed lots</th></tr></thead>
      <tbody>${rows.map(function (r) {
        const net = r.buy - r.sell;
        return `<tr><td class="hint">${r.ex}</td>
          <td class="script"><b>${U.esc(r.sym)}</b><span>${U.esc(Feed.expiry(r.sym))}</span></td>
          <td class="pos">${r.buy}</td><td class="neg">${r.sell}</td>
          <td class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net > 0 ? '+' : ''}${net}</td>
          <td>${r.open}</td><td>${r.closed}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty-mini">No trades match.</div>'}`;
  }

  /* ---------------- profit / loss ---------------- */
  function plHTML() {
    const wk = pnlSince(weekStart());
    const b = bookTotals();
    const rows = Store.db.accounts.map(function (a) {
      const st = Engine.stats(a.id);
      return { a: a, st: st };
    }).sort(function (x, y) { return (y.st.netRealized + y.st.unrealized) - (x.st.netRealized + x.st.unrealized); });
    return `
    <div class="mgrid" style="margin-bottom:14px">
      <div class="mcard"><h4>This week</h4><div class="mb">
        <div class="mini-k">Net profit / loss</div>
        <div class="bigmoney ${U.cls(wk.net)}">${U.signed(wk.net, 2)}</div>
        <div class="hint">Gross ${U.signed(wk.gross, 2)} &middot; brokerage ${U.fmt(wk.fees, 2)}</div>
      </div></div>
      <div class="mcard"><h4>Desk total</h4><div class="mb">
        <div class="mini-k">Realised (after brokerage)</div>
        <div class="bigmoney ${U.cls(b.realized - b.brokerage)}">${U.signed(b.realized - b.brokerage, 2)}</div>
        <div class="hint">Open P&amp;L ${U.signed(b.unrealized, 2)}</div>
      </div></div>
    </div>
    <div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>User</th><th>Realised</th><th>Open</th><th>Brokerage</th><th>Net</th></tr></thead>
      <tbody>${rows.map(function (r) {
        const net = r.st.netRealized + r.st.unrealized;
        return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
          <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
          <td class="${U.cls(r.st.grossRealized)}">${U.signed(r.st.grossRealized, 2)}</td>
          <td class="${U.cls(r.st.unrealized)}">${U.signed(r.st.unrealized, 2)}</td>
          <td>${U.fmt(r.st.brokerage, 2)}</td>
          <td class="${U.cls(net)}">${U.signed(net, 2)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  /* ---------------- brokerage ---------------- */
  function brokerageHTML() {
    const per = {};
    Store.db.trades.forEach(function (t) {
      const k = t.symbol;
      if (!per[k]) per[k] = { sym: k, ex: Feed.get(k).ex, fee: 0, n: 0 };
      per[k].fee += (t.entryFee || 0) + (t.exitFee || 0);
      per[k].n++;
    });
    const rows = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return b.fee - a.fee; });
    const total = rows.reduce(function (s, r) { return s + r.fee; }, 0);
    return rows.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Exchange</th><th>Script</th><th>Trades</th><th>Brokerage</th></tr></thead>
      <tbody>${rows.map(function (r) {
        return `<tr><td class="hint">${r.ex}</td><td class="script"><b>${U.esc(r.sym)}</b></td><td>${r.n}</td><td>${U.fmt(r.fee, 2)}</td></tr>`;
      }).join('')}
      <tr class="total"><td colspan="3">Total</td><td>${U.fmt(total, 2)}</td></tr>
      </tbody></table></div>` : '<div class="empty-mini">No brokerage collected yet.</div>';
  }

  /* ---------------- low balance ---------------- */
  function alertsHTML() {
    const rows = lowBalance();
    if (!rows.length) return '<div class="empty-mini">Every client is comfortably funded.</div>';
    return `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>User</th><th>Ledger</th><th>Blocked</th><th>Free</th><th>Why</th></tr></thead>
      <tbody>${rows.map(function (r) {
        return `<tr class="rowclick" data-act="open-acc" data-v="${r.a.id}" style="cursor:pointer">
          <td><b style="font-weight:400;text-decoration:underline">${U.esc(r.a.name)}</b><div class="hint">${r.a.id}</div></td>
          <td class="${r.st.ledger < 0 ? 'neg' : ''}">${U.fmt(r.st.ledger, 2)}</td>
          <td>${U.fmt(r.st.reqMargin, 0)}</td>
          <td class="${U.cls(r.st.marginAvail)}">${U.fmt(r.st.marginAvail, 0)}</td>
          <td class="hint">${r.st.ledger < 0 ? 'Ledger is negative' : 'Over 90% margin used'}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  }

  /* ---------------- accounts ---------------- */
  function accountsHTML() {
    const q = S.q.trim().toUpperCase();
    const list = Store.db.accounts.filter(function (a) {
      if (!q) return true;
      return (a.name + ' ' + a.id + ' ' + (a.email || '') + ' ' + (a.phone || '')).toUpperCase().indexOf(q) > -1;
    });
    return `
    <div class="filters">
      <input class="inp" id="accQ" placeholder="Search name, client ID, email or phone" value="${U.esc(S.q)}" />
      <button class="btn primary" data-act="new-account">${ico('plus')} Create client</button>
    </div>
    <div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Holder</th><th>Client ID</th><th>Phone</th><th>Capital</th><th>Ledger</th><th>Open P&amp;L</th><th>Open</th><th>Status</th><th></th></tr></thead>
      <tbody>${list.map(function (a) {
        const m = accMetrics(a);
        return `<tr class="rowclick" data-act="open-acc" data-v="${a.id}" style="cursor:pointer">
          <td><b style="font-weight:400">${U.esc(a.name)}</b><div class="hint">${U.esc(a.email || '')}</div></td>
          <td class="hint" style="color:#b9d1ff">${a.id}</td>
          <td class="hint">${U.esc(a.phone || '--')}</td>
          <td>${U.fmt(a.capital, 0)}</td>
          <td class="${m.st.ledger < 0 ? 'neg' : ''}">${U.fmt(m.st.ledger, 0)}</td>
          <td class="${U.cls(m.st.unrealized)}">${U.signed(m.st.unrealized, 0)}</td>
          <td>${m.st.openCount}</td>
          <td><span class="badge ${a.status === 'active' ? 'on' : 'off'}">${a.status}</span></td>
          <td class="wrap2" style="vertical-align:middle"><div style="display:flex;gap:5px;justify-content:flex-end">
            <button class="btn sm" data-act="open-acc" data-v="${a.id}" title="Open">${ico('eye')}</button>
            <button class="btn sm" data-act="reset-pass" data-v="${a.id}" title="Reset password">${ico('key')}</button>
            <button class="btn sm" data-act="toggle-acc" data-v="${a.id}" title="Suspend">${ico(a.status === 'active' ? 'pause' : 'play')}</button>
          </div></td></tr>`;
      }).join('')}</tbody></table></div>
    <div class="hint" style="margin-top:10px">Tap a row to open the client. A new password is shown once on creation or reset — copy it then.</div>`;
  }

  /* ---------------- activity log ---------------- */
  function logHTML() {
    const events = [];
    Store.db.accounts.forEach(function (a) {
      if (a.lastLogin) events.push({ at: a.lastLogin, who: a.name, id: a.id, what: 'Login' });
      events.push({ at: a.createdAt, who: a.name, id: a.id, what: 'Account created' });
    });
    Store.db.trades.forEach(function (t) {
      const acc = Engine.acc(t.accountId);
      events.push({ at: t.createdAt, who: acc ? acc.name : t.accountId, id: t.accountId, what: 'Order ' + t.side + ' ' + t.lots + ' ' + t.symbol });
      if (t.closedAt) events.push({ at: t.closedAt, who: acc ? acc.name : t.accountId, id: t.accountId, what: 'Closed ' + t.symbol + ' \u00b7 ' + U.signedInr(t.pnl || 0) });
    });
    events.sort(function (a, b) { return b.at - a.at; });
    const q = (S.log.q || '').toLowerCase();
    const list = q ? events.filter(function (e) { return (e.who + ' ' + e.what + ' ' + e.id).toLowerCase().indexOf(q) > -1; }) : events;
    return `
    <div class="filters"><input class="inp" id="logQ" placeholder="Search activity" value="${U.esc(S.log.q)}" /></div>
    ${list.length ? `<div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>When</th><th>User</th><th>Activity</th></tr></thead>
      <tbody>${list.slice(0, 300).map(function (e) {
        return `<tr><td class="hint">${U.time(e.at)}</td>
          <td>${U.esc(e.who)}<div class="hint">${e.id}</div></td>
          <td>${U.esc(e.what)}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty-mini">Nothing logged yet.</div>'}`;
  }

  /* ---------------- backup ---------------- */
  function backupHTML() {
    const rows = [];
    for (let i = 0; i < 8; i++) {
      rows.push(new Date(Date.now() - i * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));
    }
    return `
    <div class="mcard">
      <h4>Download Backup</h4>
      <div class="mb">
        <div class="hint" style="margin-bottom:10px">A JSON file of every account, trade and setting. Keep one somewhere safe each week.</div>
        <button class="btn primary" data-act="export-json">${ico('down')} Download today's backup</button>
      </div>
    </div>
    <div class="sect-label">Snapshots</div>
    <div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Date</th><th>Action</th></tr></thead>
      <tbody>${rows.map(function (d) {
        return `<tr><td>${d}</td><td><button class="btn sm" data-act="export-json">Download</button></td></tr>`;
      }).join('')}</tbody></table></div>
    <div class="hint" style="margin-top:8px">Every row downloads the current book — the date is just a label.</div>`;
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
      </tr>`;
    }).join('');
    return `
    <div class="hint" style="margin-bottom:12px">Virtual brokerage charged per lot. Balance no longer limits order size, so this is the only cost a client pays.</div>
    <div class="tbl-wrap"><table class="tbl tight">
      <thead><tr><th>Instrument</th><th>Lot</th><th>LTP</th><th>Fee / lot</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    <button class="btn primary" style="margin-top:14px" data-act="save-instruments">Save instrument settings</button>`;
  }

  /* ---------------- settings ---------------- */
  function settingsHTML() {
    const s = Store.db.settings;
    return `
    <div class="card pad" style="max-width:620px">
      <label class="fld"><span>Margin block on notional (%) \u2014 display only, no longer blocks orders</span><input class="inp" id="stMargin" type="number" step="0.5" value="${s.marginPct}" /></label>
      <label class="fld"><span>Default opening capital for new clients (&#8377;)</span><input class="inp" id="stCap" type="number" value="${s.defaultCapital}" /></label>
      <label class="fld"><span>Ticker text (shows in the client app and on the dashboard)</span><textarea class="inp" id="stTicker" rows="2">${U.esc(s.ticker)}</textarea></label>
      <button class="btn primary" data-act="save-settings">Save settings</button>
    </div>
    <div class="card"><div class="card-h"><h3>Desk notices</h3><button class="btn sm" data-act="new-notice">${ico('plus')} Add</button></div>
      ${s.notices.length ? s.notices.map(function (n) {
        return `<div class="srow" style="align-items:flex-start"><span class="k" style="max-width:70%"><b style="font-weight:400;color:var(--text)">${U.esc(n.title)}</b><br><span class="dim" style="font-size:11.5px">${U.esc(n.body)}</span><br><span class="hint" style="font-size:11px">${U.time(n.at)}</span></span><button class="btn sm" data-act="del-notice" data-v="${n.id}">${ico('trash')}</button></div>`;
      }).join('') : '<div class="empty">No notices.</div>'}
    </div>
    <div class="card"><div class="card-h"><h3>Console password</h3></div>
      <div class="pad"><div class="formrow"><label class="fld"><span>Current</span><input class="inp" id="adP0" type="password" /></label><label class="fld"><span>New</span><input class="inp" id="adP1" type="password" /></label></div>
      <button class="btn" data-act="save-admin-pass">Update console password</button>
      <div class="hint" style="margin-top:8px">On the server this is overwritten by <b>ADMIN_PASS</b> at every restart.</div></div>
    </div>`;
  }

  /* ---------------- client drawer ---------------- */
  function drawerHTML() {
    const a = Engine.acc(S.drawer);
    if (!a) return '';
    const m = accMetrics(a);
    const trades = Engine.trades(a.id).slice().sort(function (x, y) { return y.createdAt - x.createdAt; });
    const hs = Engine.holdings(a.id);
    const pw = serverMode() ? '<span class="hint">hidden &middot; reset to reveal</span>' : U.esc(a.password);
    return `<div class="drawer">
      <div class="modal-h"><h3 style="margin:0;font-size:15px">${U.esc(a.name)}</h3><button class="iconbtn" data-act="close-drawer">${ico('close')}</button></div>
      <div style="padding:16px 18px">
        <div class="kpis" style="grid-template-columns:1fr 1fr">
          <div class="kpi"><div class="kl">Ledger</div><div class="kv">${U.fmt(m.st.ledger, 0)}</div></div>
          <div class="kpi"><div class="kl">Equity (M2M)</div><div class="kv">${U.fmt(m.st.ledger + m.st.unrealized, 0)}</div></div>
          <div class="kpi"><div class="kl">Open P&amp;L</div><div class="kv ${U.cls(m.st.unrealized)}">${U.signed(m.st.unrealized, 0)}</div></div>
          <div class="kpi"><div class="kl">Realised (net)</div><div class="kv ${U.cls(m.st.netRealized)}">${U.signed(m.st.netRealized, 0)}</div></div>
        </div>
        <div class="card" style="margin-top:12px">
          <div class="srow"><span class="k">Client ID</span><span class="v">${a.id}</span></div>
          <div class="srow"><span class="k">Password</span><span class="v" style="display:flex;gap:8px;align-items:center">${pw}<button class="btn sm" data-act="reset-pass" data-v="${a.id}">Reset</button></span></div>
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
        <div class="sect-label">Holdings</div>
        ${hs.length ? `<div class="tbl-wrap"><table class="tbl tight"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Avg</th><th>P&amp;L</th></tr></thead><tbody>
          ${hs.map(function (h) { return `<tr><td>${U.esc(h.symbol)}</td><td class="${h.side === 'BUY' ? 'pos' : 'neg'}">${h.side}</td><td>${h.lots}</td><td>${U.fmt(h.avg, h.dec)}</td><td class="${U.cls(h.pnl)}">${U.signedInr(h.pnl)}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<div class="hint" style="padding:8px 0">No open positions.</div>'}
        <div class="sect-label">Order history (${trades.length})</div>
        <div class="tbl-wrap"><table class="tbl tight"><thead><tr><th>Instrument</th><th>Side</th><th>Lots</th><th>Entry</th><th>Status</th><th>P&amp;L</th></tr></thead><tbody>
          ${trades.map(function (t) {
            const pnl = t.status === 'ACTIVE' ? Engine.mtm(t) : t.status === 'PENDING' ? 0 : t.pnl;
            return `<tr><td>${U.esc(t.symbol)}<div class="hint">${U.time(t.createdAt)}</div></td><td class="${t.side === 'BUY' ? 'pos' : 'neg'}">${t.side}</td><td>${t.lots}</td><td>${t.entry ? U.fmt(t.entry, t.dec) : U.fmt(t.limit, t.dec)}</td><td class="hint">${t.status}</td><td class="${U.cls(pnl)}">${U.signedInr(pnl)}</td></tr>`;
          }).join('')}
        </tbody></table></div>
      </div>
    </div>`;
  }

  /* ---------------- modals ---------------- */
  function modalHTML() {
    const k = S.modal.kind;
    let inner = '';
    if (k === 'new' || k === 'edit') {
      const a = k === 'edit' ? Engine.acc(S.modal.id) : null;
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">${k === 'edit' ? 'Edit client' : 'Create client'}</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b">
        <label class="fld"><span>Full name</span><input class="inp" id="fName" value="${a ? U.esc(a.name) : ''}" placeholder="As it should appear in the app" /></label>
        <div class="formrow">
          <label class="fld"><span>Email</span><input class="inp" id="fEmail" value="${a ? U.esc(a.email || '') : ''}" placeholder="name@email.com" /></label>
          <label class="fld"><span>Phone</span><input class="inp" id="fPhone" value="${a ? U.esc(a.phone || '') : ''}" placeholder="+91 ..." /></label>
        </div>
        <div class="formrow">
          <label class="fld"><span>Opening capital (&#8377;)</span><input class="inp" id="fCap" type="number" value="${a ? a.capital : Store.db.settings.defaultCapital}" /></label>
          <label class="fld"><span>${k === 'edit' ? 'New password (optional)' : 'Password (blank = auto)'}</span><input class="inp" id="fPass" value="${a && !serverMode() ? U.esc(a.password) : ''}" placeholder="leave blank to generate" /></label>
        </div>
        <label class="fld"><span>Note</span><input class="inp" id="fNote" value="${a ? U.esc(a.note || '') : ''}" placeholder="e.g. referred by..." /></label>
      </div>
      <div class="modal-f"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="${k === 'edit' ? 'save-edit' : 'create-acc'}" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Saving…' : (k === 'edit' ? 'Save changes' : 'Create &amp; show credentials')}</button></div>`;
    } else if (k === 'creds') {
      const a = Engine.acc(S.modal.id);
      const pass = S.modal.pass || (a && a.password) || '';
      inner = `<div class="modal-h"><h3 style="margin:0;font-size:15px">Credentials ready</h3><button class="iconbtn" data-act="close-modal">${ico('close')}</button></div>
      <div class="modal-b">
        <div class="hint" style="margin-bottom:12px">Send exactly this to ${U.esc(a ? a.name : '')}. They log in with the Client ID and password.</div>
        <div class="card pad" style="font-size:15px;line-height:2">
          <div>App: <b>${location.host || 'tradefy.app'}</b></div>
          <div>Client ID: <b style="color:#b9d1ff;letter-spacing:.06em">${S.modal.id}</b></div>
          <div>Password: <b>${U.esc(pass)}</b></div>
          <div>Opening capital: <b>${U.inr(a ? a.capital : 0, 2)}</b></div>
        </div>
        <div class="hint" style="margin-top:10px">Shown once. Copy it now — if lost, use Reset to make a new one.</div>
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

  function applyResponse(r) { if (r && r.state) Store.apply(r.state); }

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
      case 'copy-creds': copyCreds(el); break;
      case 'fex': S.scripts.ex = v; softRefresh(); break;
      case 'fside': S.scripts.side = v; softRefresh(); break;
      case 'fshow': S.users.show = v; softRefresh(); break;
    }
  });

  root.addEventListener('input', function (e) {
    if (e.target.id === 'accQ') {
      S.q = e.target.value;
      const body = document.getElementById('admBody');
      body.innerHTML = accountsHTML();
      const inp = document.getElementById('accQ');
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    } else if (e.target.id === 'repQ') {
      S.q = e.target.value;
      const body = document.getElementById('admBody');
      body.innerHTML = reportHTML();
      const inp = document.getElementById('repQ');
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    } else if (e.target.id === 'logQ') {
      S.log.q = e.target.value;
      const body = document.getElementById('admBody');
      body.innerHTML = logHTML();
      const inp = document.getElementById('logQ');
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
        S.busy = false; TFX.toast(err.message, 'err'); render();
      }
      return;
    }
    let pass = payload.password;
    if (!pass) pass = 'tf' + Math.random().toString(36).slice(2, 8);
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
        applyResponse(r); S.modal = null; render(); TFX.toast('Saved', 'ok');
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
        applyResponse(r); S.modal = null; render(); TFX.toast('Capital adjusted by ' + U.inr(amt, 0), 'ok');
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
      const prev = (Store.db.settings.overrides || {})[sym] || {};
      ov[sym] = { fee: Number(inp.value), cap: prev.cap };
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
    document.body.appendChild(a2); a2.click(); a2.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function copyCreds(el) {
    const id = el.getAttribute('data-v');
    const pass = el.getAttribute('data-pass');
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
      if (S.sec === 'dash' || S.sec === 'live' || S.sec === 'scripts' || S.sec === 'users' || S.sec === 'pl') softRefresh();
    }, 1800);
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
