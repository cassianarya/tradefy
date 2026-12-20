/* ============================================================
   Tradefy — data store + trading engine
   ============================================================ */
(function () {
  'use strict';
  const TFX = window.TFX;
  const Feed = TFX.Feed;
  const Api = TFX.Api;
  const KEY = 'tradefy.db.v1';
  const SKEY = 'tradefy.session.v1';
  const IST = 19800000;

  /* ---------------- utils ---------------- */
  const U = {};
  U.fmt = function (n, d) {
    if (n === null || n === undefined || isNaN(n)) return '--';
    d = d === undefined ? 2 : d;
    return Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  U.inr = function (n, d) { return (n < 0 ? '-\u20b9' : '\u20b9') + U.fmt(Math.abs(n), d === undefined ? 2 : d); };
  U.signed = function (n, d) { return (n > 0 ? '+' : '') + U.fmt(n, d === undefined ? 2 : d); };
  U.signedInr = function (n, d) { return (n > 0 ? '+' : n < 0 ? '-' : '') + '\u20b9' + U.fmt(Math.abs(n), d === undefined ? 2 : d); };
  U.esc = function (s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  U.cls = function (n) { return n > 0 ? 'up' : n < 0 ? 'down' : 'flat'; };
  U.uid = function (p) { return p + Math.random().toString(36).slice(2, 7).toUpperCase(); };
  U.time = function (ms) {
    const d = new Date(ms);
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
  };
  U.day = function (ms) { return new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  U.initials = function (name) {
    return (name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
  };
  U.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* shared toast — used by both the user app and the desk console */
  U.toast = function (msg, kind) {
    let box = document.querySelector('.toastbox');
    if (!box) { box = document.createElement('div'); box.className = 'toastbox'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { t.remove(); }, 2800);
  };
  TFX.U = U;
  TFX.toast = U.toast;

  /* ---------------- store ---------------- */
  const bridge = window.openwebui || null;

  /* a storage read must never freeze the app: race it against a timer */
  function withTimeout(promise, ms, fallback) {
    return Promise.race([
      Promise.resolve(promise).catch(function () { return fallback; }),
      new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })
    ]);
  }
  TFX.withTimeout = withTimeout;

  const Store = {
    db: null,
    remote: false,
    _t: 0,

    /* load the book: from the shared server when one is configured,
       otherwise from this browser's own storage */
    async load() {
      if (Api && Api.enabled && Api.token) {
        const remote = await withTimeout(Api.stateOrNull(), 2500, null);
        if (remote && remote.accounts) {
          this.db = remote;
          this.remote = true;
          return this.db;
        }
      }

      let raw = null;
      if (bridge && bridge.get) raw = await withTimeout(bridge.get(KEY), 900, null);
      if (!raw) {
        try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
      }

      if (raw && raw.accounts && raw.accounts.length) {
        this.db = raw;
      } else {
        this.db = this.seed();
        try { this.saveNow(); } catch (e) {}
      }
      return this.db;
    },

    /* used after a server response that already contains the new book */
    apply(state) {
      if (state && state.accounts) {
        this.db = state;
        this.remote = true;
      }
    },

    async saveNow() {
      if (this.remote) return; /* the server is the source of truth */
      const snap = JSON.parse(JSON.stringify(this.db));
      try { if (bridge && bridge.set) Promise.resolve(bridge.set(KEY, snap)).catch(function () {}); } catch (e) {}
      try { localStorage.setItem(KEY, JSON.stringify(snap)); } catch (e) {}
    },

    save() {
      if (this.remote) return;
      const self = this;
      clearTimeout(this._t);
      this._t = setTimeout(function () { self.saveNow(); }, 220);
    },

    watch(cb) {
      if (bridge && bridge.watch) {
        try { bridge.watch(KEY, function (v) { if (v && v.accounts) { Store.db = v; cb(v); } }); } catch (e) {}
      }
    },

    async session() {
      let raw = null;
      if (bridge && bridge.get) raw = await withTimeout(bridge.get(SKEY), 700, null);
      if (!raw) { try { raw = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { raw = null; } }
      return raw;
    },
    async setSession(v) {
      try { if (bridge && bridge.set) Promise.resolve(bridge.set(SKEY, v)).catch(function () {}); } catch (e) {}
      try { localStorage.setItem(SKEY, JSON.stringify(v)); } catch (e) {}
    },

    /* ---------------- seed (local mode only) ---------------- */
    seed() {
      const now = Date.now();
      const db = {
        version: 1,
        createdAt: now,
        admin: { user: 'admin', pass: 'tradefy@2026', name: 'Desk' },
        settings: {
          marginPct: 5,
          defaultCapital: 500000,
          ticker: 'Tradefy desk \u2022 Virtual trading only \u2022 No real money involved \u2022 Accounts are issued by the desk \u2022 MCX & NSE futures and options \u2022 Live candles on every instrument',
          notices: [
            { id: 'N1', at: now - 3600e3, title: 'Gold & Silver new contract open', body: 'Old contract expires this Friday. Roll over your positions.' },
            { id: 'N2', at: now - 86400e3, title: 'Welcome to Tradefy', body: 'This is a paper-trading terminal. Prices are simulated or delayed and carry no trading value.' }
          ],
          overrides: {}
        },
        accounts: [],
        trades: []
      };

      function mkAccount(id, name, email, phone, capital, pass, days) {
        return {
          id: id, name: name, email: email, phone: phone, capital: capital, password: pass,
          status: 'active', createdAt: now - days * 86400000, lastLogin: null,
          sections: ['MCX', 'NSE', 'OPTIONS'], note: '',
          watch: ['GOLD', 'SILVER', 'CRUDEOIL', 'NIFTY', 'BANKNIFTY']
        };
      }
      db.accounts.push(mkAccount('TD1001', 'Pranav Kumar', 'pranav@example.com', '+91 98765 43210', 327580, 'trade123', 64));
      db.accounts.push(mkAccount('TD1002', 'Meera Shah', 'meera@example.com', '+91 90123 45678', 500000, 'trade123', 38));
      db.accounts.push(mkAccount('TD1003', 'Arjun Nair', 'arjun@example.com', '+91 99887 76655', 250000, 'trade123', 12));

      function mk(accId, sym, side, lots, entryMul, status, ageH, exitMul) {
        const inst = Feed.get(sym);
        const live = Feed.price(sym);
        const entry = inst.dec ? Math.round(live * entryMul * 100) / 100 : Math.round(live * entryMul);
        const fee = (db.settings.overrides[sym] && db.settings.overrides[sym].fee) || inst.fee;
        const notional = entry * inst.lot * lots;
        const margin = Feed.isOption(sym) ? notional : notional * (db.settings.marginPct / 100);
        const t = {
          id: U.uid('T'), accountId: accId, symbol: sym, name: inst.name, side: side, lots: lots,
          mult: inst.lot, dec: inst.dec, entry: entry, limit: null, type: 'MARKET', status: status,
          createdAt: now - ageH * 3600e3, filledAt: status === 'PENDING' ? null : now - ageH * 3600e3,
          closedAt: status === 'CLOSED' ? now - (ageH - 1) * 3600e3 : null,
          exit: null, pnl: 0, entryFee: fee * lots, exitFee: 0, margin: Math.round(margin)
        };
        if (status === 'CLOSED') {
          const ex = inst.dec ? Math.round(live * exitMul * 100) / 100 : Math.round(live * exitMul);
          t.exit = ex;
          t.pnl = (ex - entry) * (side === 'BUY' ? 1 : -1) * inst.lot * lots;
          t.exitFee = fee * lots;
        }
        return t;
      }

      db.trades.push(mk('TD1001', 'GOLD', 'BUY', 1, 0.994, 'ACTIVE', 3));
      db.trades.push(mk('TD1001', 'BANKNIFTY', 'SELL', 1, 1.004, 'ACTIVE', 1.2));
      db.trades.push(mk('TD1001', 'CRUDEOIL', 'BUY', 2, 0.986, 'CLOSED', 26, 1.012));
      db.trades.push(mk('TD1001', 'SILVERMIC', 'BUY', 5, 0.998, 'PENDING', 0.4));
      db.trades[3].limit = Math.round(Feed.price('SILVERMIC') * 0.996);
      db.trades.push(mk('TD1002', 'NIFTY', 'BUY', 1, 0.997, 'ACTIVE', 2.2));
      db.trades.push(mk('TD1002', 'SILVER', 'BUY', 1, 1.002, 'CLOSED', 30, 1.011));
      db.trades.push(mk('TD1003', 'TCS', 'SELL', 1, 1.001, 'ACTIVE', 0.7));
      return db;
    }
  };
  TFX.Store = Store;

  /* ---------------- engine ---------------- */
  const Engine = {
    db: function () { return Store.db; },
    acc: function (id) {
      return Store.db.accounts.filter(function (a) { return a.id === id; })[0] || null;
    },
    trades: function (accId) {
      return Store.db.trades.filter(function (t) { return !accId || t.accountId === accId; });
    },
    find: function (id) {
      return Store.db.trades.filter(function (t) { return t.id === id; })[0] || null;
    },
    feeFor: function (sym) {
      const o = Store.db.settings.overrides && Store.db.settings.overrides[sym];
      if (o && o.fee !== undefined && o.fee !== null) return o.fee;
      return Feed.get(sym).fee;
    },
    capFor: function (sym) {
      const o = Store.db.settings.overrides && Store.db.settings.overrides[sym];
      if (o && o.cap !== undefined && o.cap !== null) return o.cap;
      return Feed.get(sym).cap;
    },
    mtm: function (t) {
      if (!t) return 0;
      const ltp = Feed.price(t.symbol);
      const dir = t.side === 'BUY' ? 1 : -1;
      return (ltp - t.entry) * dir * t.mult * t.lots;
    },
    mtmPct: function (t) {
      if (!t.margin) return 0;
      return (this.mtm(t) / t.margin) * 100;
    },

    stats: function (accId) {
      const acc = this.acc(accId);
      const list = this.trades(accId);
      let grossRealized = 0, brokerage = 0, unrealized = 0, reqMargin = 0, turnover = 0, openLots = 0;
      let closedCount = 0, openCount = 0, pendingCount = 0;
      list.forEach(function (t) {
        brokerage += (t.entryFee || 0) + (t.exitFee || 0);
        if (t.status === 'CLOSED') { grossRealized += t.pnl || 0; closedCount++; }
        if (t.status === 'ACTIVE') {
          const ltp = Feed.price(t.symbol);
          const dir = t.side === 'BUY' ? 1 : -1;
          unrealized += (ltp - t.entry) * dir * t.mult * t.lots;
          reqMargin += t.margin || 0;
          turnover += t.entry * t.mult * t.lots;
          openLots += t.lots;
          openCount++;
        }
        if (t.status === 'PENDING') { pendingCount++; reqMargin += t.margin || 0; }
      });
      const ledger = (acc ? acc.capital : 0) + grossRealized - brokerage;
      return {
        trades: list, closedCount: closedCount, openCount: openCount, pendingCount: pendingCount,
        grossRealized: grossRealized, brokerage: brokerage, netRealized: grossRealized - brokerage,
        ledger: ledger, unrealized: unrealized, reqMargin: reqMargin,
        marginAvail: ledger - reqMargin, m2m: ledger + unrealized, turnover: turnover, openLots: openLots
      };
    },
    ledgerOf: function (acc) { return this.stats(acc.id).ledger; },

    openLots: function (accId, sym) {
      return this.trades(accId).filter(function (t) {
        return t.symbol === sym && (t.status === 'ACTIVE' || t.status === 'PENDING');
      }).reduce(function (s, t) { return s + t.lots; }, 0);
    },

    validate: function (acc, sym, side, lots, type, limit) {
      lots = Number(lots);
      if (!lots || lots <= 0 || lots % 1 !== 0) return 'Enter a whole number of lots.';
      const inst = Feed.get(sym);
      if (!inst) return 'Unknown instrument.';
      const st = this.stats(acc.id);
      const px = type === 'LIMIT' ? Number(limit) : Feed.price(sym);
      if (!px || px <= 0 || isNaN(px)) return 'Enter a valid price.';
      const notional = px * inst.lot * lots;
      const margin = Feed.isOption(sym) ? notional : notional * (Store.db.settings.marginPct / 100);
      if (margin > st.marginAvail + 1) return 'Insufficient margin. Need ' + U.inr(margin) + ', available ' + U.inr(st.marginAvail) + '.';
      const cap = this.capFor(sym);
      if (this.openLots(acc.id, sym) + lots > cap) return 'Practice limit: max ' + cap + ' lots in ' + sym + ' (session capacity).';
      return null;
    },

    /* local order placement (offline mode) */
    place: function (acc, o) {
      const err = this.validate(acc, o.sym, o.side, o.lots, o.type, o.limit);
      if (err) return { ok: false, message: err };
      const inst = Feed.get(o.sym);
      const lots = Number(o.lots);
      const ltp = Feed.price(o.sym);
      const isLimit = o.type === 'LIMIT';
      const px = isLimit ? Number(o.limit) : ltp;
      const notional = px * inst.lot * lots;
      const margin = Math.round(Feed.isOption(o.sym) ? notional : notional * (Store.db.settings.marginPct / 100));
      const t = {
        id: U.uid('T'), accountId: acc.id, symbol: o.sym, name: inst.name, side: o.side, lots: lots,
        mult: inst.lot, dec: inst.dec, entry: isLimit ? null : ltp, limit: isLimit ? px : null,
        type: o.type, status: isLimit ? 'PENDING' : 'ACTIVE', createdAt: Date.now(),
        filledAt: isLimit ? null : Date.now(), closedAt: null, exit: null, pnl: 0,
        entryFee: this.feeFor(o.sym) * lots, exitFee: 0, margin: margin
      };
      Store.db.trades.unshift(t);
      Store.save();
      return {
        ok: true, trade: t,
        message: isLimit
          ? 'Limit ' + o.side.toLowerCase() + ' placed: ' + lots + ' lot' + (lots > 1 ? 's' : '') + ' ' + o.sym + ' @ ' + U.fmt(px, inst.dec)
          : o.side + ' ' + lots + ' lot' + (lots > 1 ? 's' : '') + ' ' + o.sym + ' filled @ ' + U.fmt(ltp, inst.dec)
      };
    },

    fill: function (t) {
      t.status = 'ACTIVE';
      t.entry = t.limit;
      t.filledAt = Date.now();
      t.limit = null;
      const inst = Feed.get(t.symbol);
      const notional = t.entry * inst.lot * t.lots;
      t.margin = Math.round(Feed.isOption(t.symbol) ? notional : notional * (Store.db.settings.marginPct / 100));
    },

    processPending: function () {
      const filled = [];
      const self = this;
      this.trades(null).forEach(function (t) {
        if (t.status !== 'PENDING') return;
        const ltp = Feed.price(t.symbol);
        if ((t.side === 'BUY' && ltp <= t.limit) || (t.side === 'SELL' && ltp >= t.limit)) {
          self.fill(t);
          filled.push(t);
        }
      });
      if (filled.length && !Store.remote) Store.save();
      return filled;
    },

    close: function (t) {
      if (!t || t.status !== 'ACTIVE') return { ok: false, message: 'Not an open position.' };
      const ltp = Feed.price(t.symbol);
      const dir = t.side === 'BUY' ? 1 : -1;
      t.exit = ltp;
      t.pnl = (ltp - t.entry) * dir * t.mult * t.lots;
      t.exitFee = this.feeFor(t.symbol) * t.lots;
      t.status = 'CLOSED';
      t.closedAt = Date.now();
      Store.save();
      return { ok: true, message: 'Closed ' + t.symbol + ' at ' + U.fmt(ltp, t.dec) + ' \u2022 ' + U.signedInr(t.pnl) };
    },

    cancel: function (t) {
      if (!t || t.status !== 'PENDING') return { ok: false, message: 'Not a pending order.' };
      const i = Store.db.trades.indexOf(t);
      if (i > -1) Store.db.trades.splice(i, 1);
      Store.save();
      return { ok: true, message: 'Pending order cancelled.' };
    },

    holdings: function (accId) {
      const map = {};
      const self = this;
      this.trades(accId).filter(function (t) { return t.status === 'ACTIVE'; }).forEach(function (t) {
        const k = t.symbol + '|' + t.side;
        if (!map[k]) map[k] = { key: k, symbol: t.symbol, name: t.name, side: t.side, lots: 0, mult: t.mult, dec: t.dec, cost: 0, ids: [] };
        map[k].lots += t.lots;
        map[k].cost += t.entry * t.mult * t.lots;
        map[k].ids.push(t.id);
      });
      return Object.keys(map).map(function (k) {
        const h = map[k];
        h.avg = h.cost / (h.mult * h.lots);
        h.pnl = h.ids.reduce(function (s, id) { return s + (self.mtm(self.find(id)) || 0); }, 0);
        h.margin = h.ids.reduce(function (s, id) { return s + (self.find(id).margin || 0); }, 0);
        return h;
      });
    },

    wallet: function (accId) {
      const acc = this.acc(accId);
      const out = [{ at: acc.createdAt, label: 'Opening balance', amount: acc.capital, kind: 'credit' }];
      this.trades(accId).forEach(function (t) {
        if (t.status === 'CLOSED') {
          out.push({ at: t.closedAt, label: 'P&L ' + t.side + ' ' + t.symbol, amount: t.pnl, kind: 'pnl' });
          out.push({ at: t.closedAt, label: 'Brokerage ' + t.symbol, amount: -(t.entryFee + t.exitFee), kind: 'fee' });
        } else {
          out.push({ at: t.createdAt, label: 'Brokerage ' + t.symbol, amount: -(t.entryFee || 0), kind: 'fee' });
        }
      });
      return out.sort(function (a, b) { return b.at - a.at; });
    },

    /* local login (offline mode) */
    login: function (id, pass) {
      id = String(id || '').trim().toUpperCase();
      const acc = Store.db.accounts.filter(function (a) {
        return a.id.toUpperCase() === id || (a.email || '').toLowerCase() === String(id).toLowerCase();
      })[0];
      if (!acc) return { ok: false, message: 'No account found for that Client ID.' };
      if (acc.password !== pass) return { ok: false, message: 'Incorrect password.' };
      if (acc.status !== 'active') return { ok: false, message: 'This account is suspended. Contact the desk.' };
      acc.lastLogin = Date.now();
      Store.save();
      return { ok: true, account: acc };
    }
  };
  TFX.Engine = Engine;
})();
