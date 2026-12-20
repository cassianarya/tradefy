/* ============================================================
   Tradefy — market data layer
   ------------------------------------------------------------
   A deterministic, provider-agnostic price engine.

   Every price is a pure function of (symbol, timestamp), so two
   devices looking at the same instant see the SAME quote, and
   candle history is stable across reloads. No server needed.

   To go live later, replace ONLY `price()`, `candles()` and
   `chain()` with calls to your broker/vendor REST or WebSocket
   (see core.js -> Feed.useProvider). Everything else in the app
   is written against this interface.
   ============================================================ */
(function () {
  'use strict';
  const TFX = (window.TFX = window.TFX || {});
  const DAY = 86400, IST = 19800000;

  /* ---------------- instrument master ---------------- */
  const INSTRUMENTS = [
    { sym: 'GOLD',        name: 'Gold',            ex: 'MCX', lot: 10,   base: 125721, dec: 0, vol: 0.85, fee: 400, cap: 10 },
    { sym: 'GOLDMINI',    name: 'Gold Mini',       ex: 'MCX', lot: 1,    base: 124876, dec: 0, vol: 0.85, fee: 150, cap: 200 },
    { sym: 'SILVER',      name: 'Silver',          ex: 'MCX', lot: 5,    base: 151417, dec: 0, vol: 1.05, fee: 400, cap: 8 },
    { sym: 'SILVERMIC',   name: 'Silver Micro',    ex: 'MCX', lot: 1,    base: 152824, dec: 0, vol: 1.05, fee: 100, cap: 200 },
    { sym: 'SILVERMINI',  name: 'Silver Mini',     ex: 'MCX', lot: 2,    base: 152824, dec: 0, vol: 1.05, fee: 150, cap: 100 },
    { sym: 'CRUDEOIL',    name: 'Crude Oil',       ex: 'MCX', lot: 100,  base: 5892,   dec: 2, vol: 1.25, fee: 400, cap: 20 },
    { sym: 'CRUDEOILM',   name: 'Crude Oil Mini',  ex: 'MCX', lot: 10,   base: 5874,   dec: 2, vol: 1.25, fee: 150, cap: 100 },
    { sym: 'NATURALGAS',  name: 'Natural Gas',     ex: 'MCX', lot: 1250, base: 268.4,  dec: 2, vol: 1.7,  fee: 400, cap: 10 },
    { sym: 'NATURALGASM', name: 'Natural Gas Mini',ex: 'MCX', lot: 250,  base: 267.9,  dec: 2, vol: 1.7,  fee: 150, cap: 60 },
    { sym: 'COPPER',      name: 'Copper',          ex: 'MCX', lot: 2500, base: 878.6,  dec: 2, vol: 1.1,  fee: 400, cap: 10 },
    { sym: 'ZINC',        name: 'Zinc',            ex: 'MCX', lot: 5000, base: 265.4,  dec: 2, vol: 1.0,  fee: 400, cap: 10 },
    { sym: 'ZINCMINI',    name: 'Zinc Mini',       ex: 'MCX', lot: 1000, base: 265.1,  dec: 2, vol: 1.0,  fee: 150, cap: 100 },
    { sym: 'LEAD',        name: 'Lead',            ex: 'MCX', lot: 5000, base: 184.6,  dec: 2, vol: 0.95, fee: 400, cap: 10 },
    { sym: 'LEADMINI',    name: 'Lead Mini',       ex: 'MCX', lot: 1000, base: 184.4,  dec: 2, vol: 0.95, fee: 150, cap: 100 },
    { sym: 'ALUMINIUM',   name: 'Aluminium',       ex: 'MCX', lot: 5000, base: 245.8,  dec: 2, vol: 0.95, fee: 400, cap: 10 },
    { sym: 'ALUMINI',     name: 'Aluminium Mini',  ex: 'MCX', lot: 1000, base: 245.5,  dec: 2, vol: 0.95, fee: 150, cap: 100 },

    { sym: 'NIFTY',       name: 'Nifty 50',        ex: 'NSE', lot: 75,   base: 24852,  dec: 2, vol: 0.7,  fee: 50,  cap: 60 },
    { sym: 'BANKNIFTY',   name: 'Bank Nifty',      ex: 'NSE', lot: 35,   base: 55412,  dec: 2, vol: 0.85, fee: 50,  cap: 40 },
    { sym: 'FINNIFTY',    name: 'Fin Nifty',       ex: 'NSE', lot: 65,   base: 26310,  dec: 2, vol: 0.8,  fee: 50,  cap: 40 },
    { sym: 'RELIANCE',    name: 'Reliance',        ex: 'NSE', lot: 250,  base: 2984.5, dec: 2, vol: 1.15, fee: 50,  cap: 20 },
    { sym: 'HDFCBANK',    name: 'HDFC Bank',       ex: 'NSE', lot: 550,  base: 1718.2, dec: 2, vol: 1.05, fee: 50,  cap: 20 },
    { sym: 'TCS',         name: 'TCS',             ex: 'NSE', lot: 175,  base: 4052.0, dec: 2, vol: 1.1,  fee: 50,  cap: 20 },
    { sym: 'INFY',        name: 'Infosys',         ex: 'NSE', lot: 400,  base: 1876.4, dec: 2, vol: 1.1,  fee: 50,  cap: 20 },
    { sym: 'SBIN',        name: 'State Bank',      ex: 'NSE', lot: 750,  base: 861.3,  dec: 2, vol: 1.2,  fee: 50,  cap: 20 },
    { sym: 'TATAMOTORS',  name: 'Tata Motors',     ex: 'NSE', lot: 550,  base: 782.5,  dec: 2, vol: 1.35, fee: 50,  cap: 20 },
    { sym: 'ICICIBANK',   name: 'ICICI Bank',      ex: 'NSE', lot: 700,  base: 1294.8, dec: 2, vol: 1.1,  fee: 50,  cap: 20 },
    { sym: 'ITC',         name: 'ITC',             ex: 'NSE', lot: 1600, base: 468.9,  dec: 2, vol: 0.95, fee: 50,  cap: 20 },
    { sym: 'LT',          name: 'Larsen & Toubro', ex: 'NSE', lot: 300,  base: 3652.1, dec: 2, vol: 1.05, fee: 50,  cap: 20 }
  ];
  const bySym = {};
  INSTRUMENTS.forEach(function (i) { bySym[i.sym] = i; });

  const INDEX_LOT = { NIFTY: 75, BANKNIFTY: 35 };

  /* ---------------- deterministic noise ---------------- */
  function ihash(i, s) {
    let x = (i | 0) ^ Math.imul(s | 0, 374761393);
    x = Math.imul(x ^ (x >>> 15), 2246822519);
    x = Math.imul(x ^ (x >>> 13), 3266489917);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  function vnoise(x, s) {
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    const a = ihash(i, s), b = ihash(i + 1, s);
    return a + (b - a) * u;
  }
  function seedOf(sym) {
    let h = 7;
    for (let i = 0; i < sym.length; i++) h = (h * 31 + sym.charCodeAt(i)) % 100003;
    return h;
  }

  /* multi-scale log-price walk: trend -> swing -> intraday -> tick */
  function logMove(sym, tSec) {
    const s = seedOf(sym);
    let v = 0;
    v += 0.0200 * (vnoise(tSec / (DAY * 3), s + 1) - 0.5) * 2;
    v += 0.0075 * (vnoise(tSec / (DAY / 2), s + 2) - 0.5) * 2;
    v += 0.0032 * (vnoise(tSec / 1800, s + 3) - 0.5) * 2;
    v += 0.0011 * (vnoise(tSec / 210, s + 4) - 0.5) * 2;
    v += 0.00035 * (vnoise(tSec / 40, s + 5) - 0.5) * 2;
    return v;
  }

  function roundTo(v, d) {
    const m = Math.pow(10, d || 0);
    return Math.round(v * m) / m;
  }

  /* ---------------- expiry ---------------- */
  function weeklyExpiry(ms) {
    const ist = new Date(ms + IST);
    const dow = ist.getUTCDay();
    let add = (4 - dow + 7) % 7;
    if (add === 0 && (ist.getUTCHours() > 15 || (ist.getUTCHours() === 15 && ist.getUTCMinutes() > 30))) add = 7;
    const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add, 15, 30, 0));
    return d.getTime() - IST;
  }
  function daysToExpiry(ms) {
    return Math.max(0.05, (weeklyExpiry(ms) - ms) / 86400000);
  }
  /* monthly-ish expiry for commodity futures (display only) */
  function futuresExpiry(sym) {
    const h = ihash(seedOf(sym), 11);
    const d = new Date(Date.now() + (12 + Math.floor(h * 78)) * 86400000);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, ' ');
  }

  /* ---------------- option pricing ---------------- */
  function parseOption(sym) {
    const m = /^([A-Z0-9]+)\s+(\d+(?:\.\d+)?)\s+(CE|PE)$/.exec(sym);
    if (!m) return null;
    if (!bySym[m[1]]) return null;
    return { under: m[1], strike: parseFloat(m[2]), type: m[3] };
  }
  function optionValue(opt, ms) {
    const spot = futPrice(opt.under, ms);
    const dte = daysToExpiry(ms);
    const T = Math.max(dte, 0.08);
    const atmTV = spot * 0.0046 * Math.sqrt(T / 7);
    const scale = spot * 0.0055 * Math.sqrt(T / 7);
    const dist = Math.abs(opt.strike - spot);
    const tv = atmTV * Math.exp(-dist / Math.max(scale, 1));
    const intrinsic = opt.type === 'CE' ? Math.max(spot - opt.strike, 0) : Math.max(opt.strike - spot, 0);
    const jit = 1 + 0.05 * (ihash(opt.strike | 0, seedOf(opt.under) + 7) - 0.5);
    return Math.max(0.05, (intrinsic + tv) * jit);
  }

  function futPrice(sym, ms) {
    const inst = bySym[sym];
    if (!inst) return 0;
    return inst.base * Math.exp(logMove(sym, ms / 1000) * inst.vol);
  }

  /* ---------------- public API ---------------- */
  const Feed = {
    DAY: DAY,
    instruments: INSTRUMENTS,

    list: function (ex) {
      if (!ex || ex === 'ALL' || ex === 'OPTIONS') return INSTRUMENTS.slice();
      return INSTRUMENTS.filter(function (i) { return i.ex === ex; });
    },

    get: function (sym) {
      if (bySym[sym]) return bySym[sym];
      const opt = parseOption(sym);
      if (opt) {
        const lot = INDEX_LOT[opt.under] || 50;
        return { sym: sym, name: opt.under + ' ' + opt.strike + ' ' + opt.type, ex: 'OPTIONS', lot: lot, dec: 2, fee: 50, cap: 200, under: opt.under };
      }
      return { sym: sym, name: sym, ex: 'NSE', lot: 1, dec: 2, fee: 50, cap: 20 };
    },

    isOption: function (sym) { return !!parseOption(sym); },
    parseOption: parseOption,

    price: function (sym, ms) {
      ms = ms || Date.now();
      const opt = parseOption(sym);
      if (opt) return roundTo(optionValue(opt, ms), 2);
      if (!bySym[sym]) return 0;
      return roundTo(futPrice(sym, ms), bySym[sym].dec);
    },

    prevClose: function (sym) {
      const dayStart = Math.floor((Date.now() + IST) / 86400000) * 86400000 - IST;
      return this.price(sym, dayStart);
    },

    change: function (sym) {
      const ltp = this.price(sym);
      const pc = this.prevClose(sym);
      const chg = ltp - pc;
      return { ltp: ltp, prevClose: pc, chg: chg, pct: pc ? (chg / pc) * 100 : 0 };
    },

    dayRange: function (sym) {
      const dayStart = Math.floor((Date.now() + IST) / 86400000) * 86400000 - IST;
      const span = Math.max(Date.now() - dayStart, 60000);
      let hi = -Infinity, lo = Infinity;
      for (let i = 0; i <= 48; i++) {
        const p = this.price(sym, dayStart + (span * i) / 48);
        if (p > hi) hi = p;
        if (p < lo) lo = p;
      }
      return { high: hi, low: lo };
    },

    expiry: function (sym) {
      const opt = parseOption(sym);
      const u = opt ? opt.under : sym;
      const inst = bySym[u];
      if (opt) return new Date(weeklyExpiry(Date.now())).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      if (inst && inst.ex === 'NSE') return new Date(weeklyExpiry(Date.now() + 7 * 86400000)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      return futuresExpiry(sym);
    },

    /* OHLCV series, oldest first. Fully derived from price(). */
    candles: function (sym, tfSec, count) {
      count = count || 140;
      const now = Date.now();
      const lastIdx = Math.floor(now / 1000 / tfSec);
      const out = [];
      const seed = seedOf(sym);
      for (let k = count - 1; k >= 0; k--) {
        const i = lastIdx - k;
        const t0 = i * tfSec * 1000;
        const t1 = Math.min((i + 1) * tfSec * 1000, now);
        const o = this.price(sym, t0);
        const c = this.price(sym, t1);
        let h = Math.max(o, c), l = Math.min(o, c);
        for (let j = 1; j < 5; j++) {
          const p = this.price(sym, t0 + ((t1 - t0) * j) / 5);
          if (p > h) h = p;
          if (p < l) l = p;
        }
        const rng = Math.abs(h - l);
        const vol = (0.35 + ihash(i, seed + 9)) * (1 + (rng / (c || 1)) * 900);
        out.push({ t: t0, o: o, h: h, l: l, c: c, v: vol });
      }
      return out;
    },

    chain: function (under) {
      const step = under === 'BANKNIFTY' ? 100 : 50;
      const spot = this.price(under);
      const atm = Math.round(spot / step) * step;
      const rows = [];
      const prevMs = Date.now() - 3600000;
      for (let k = -8; k <= 8; k++) {
        const strike = atm + k * step;
        const ce = under + ' ' + strike + ' CE';
        const pe = under + ' ' + strike + ' PE';
        const ceNow = this.price(ce), cePrev = this.price(ce, prevMs);
        const peNow = this.price(pe), pePrev = this.price(pe, prevMs);
        rows.push({
          strike: strike, atm: strike === atm, ce: ceNow, pe: peNow,
          ceChg: ceNow - cePrev, peChg: peNow - pePrev,
          ceSym: ce, peSym: pe
        });
      }
      return { spot: spot, step: step, expiry: this.expiry(under + ' 0 CE'), rows: rows };
    },

    search: function (q) {
      q = (q || '').trim().toUpperCase();
      if (!q) return INSTRUMENTS.slice();
      return INSTRUMENTS.filter(function (i) {
        return i.sym.indexOf(q) === 0 || i.name.toUpperCase().indexOf(q) >= 0;
      });
    }
  };

  TFX.Feed = Feed;
})();
