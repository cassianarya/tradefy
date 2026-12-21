"use strict";
/* ============================================================
   Tradefy server
   ------------------------------------------------------------
   One Node process that does two jobs:
     1. serves the web app (index.html, admin.html, assets/)
     2. stores one shared book in Postgres, so every phone and
        your console see the same accounts and trades
   ============================================================ */

require("dotenv").config();

const path = require("path");
const fs = require("fs");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
const ROOT = path.join(__dirname, "..");

if (!process.env.DATABASE_URL) {
  console.error("\n  DATABASE_URL is missing. Copy .env.example to .env and fill it in.\n");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
    ssl: /sslmode=disable|railway\.internal/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false }
});

const app = express();
app.use(express.json({ limit: "1mb" }));

/* ------------------------------------------------------------
   money helpers
   ------------------------------------------------------------ */
const n = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
const num = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const r2 = (v) => Math.round(v * 100) / 100;

/* ------------------------------------------------------------
   schema + first-run setup
   ------------------------------------------------------------ */
async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  await pool.query(sql);

  const existing = await pool.query("SELECT id FROM settings WHERE id = 1");
  if (existing.rowCount === 0) {
    const adminUser = process.env.ADMIN_USER || "admin";
    const adminPass = process.env.ADMIN_PASS || "tradefy@2026";
    const hash = await bcrypt.hash(adminPass, 10);
    await pool.query(
      `INSERT INTO settings (id, admin_user, admin_hash, ticker)
       VALUES (1, $1, $2, $3)`,
      [adminUser, hash, "Tradefy desk · Virtual trading only · No real money involved"]
    );
    console.log("  Desk console created for user: " + adminUser);
  }

  if (process.env.ADMIN_PASS) {
    const wantUser = process.env.ADMIN_USER || "admin";
    const cur = await pool.query("SELECT admin_user, admin_hash FROM settings WHERE id = 1");
    let okPass = false;
    if (cur.rowCount) {
      try { okPass = await bcrypt.compare(process.env.ADMIN_PASS, cur.rows[0].admin_hash); } catch (e) { okPass = false; }
    }
    if (!okPass || !cur.rowCount || cur.rows[0].admin_user !== wantUser) {
      await pool.query(
        "UPDATE settings SET admin_hash = $1, admin_user = $2 WHERE id = 1",
        [await bcrypt.hash(process.env.ADMIN_PASS, 10), wantUser]
      );
      console.log("  Console password synced from ADMIN_PASS");
    }
  }

  if (String(process.env.SEED_DEMO).toLowerCase() === "true") {
    const count = await pool.query("SELECT count(*)::int AS c FROM accounts");
    if (count.rows[0].c === 0) await seedDemo();
  }
}

async function seedDemo() {
  const pass = await bcrypt.hash("trade123", 10);
  const demo = [
    ["TD1001", "Pranav Kumar", "pranav@example.com", "+91 98765 43210", 327580],
    ["TD1002", "Meera Shah", "meera@example.com", "+91 90123 45678", 500000],
    ["TD1003", "Arjun Nair", "arjun@example.com", "+91 99887 76655", 250000]
  ];
  for (const [id, name, email, phone, capital] of demo) {
    await pool.query(
      `INSERT INTO accounts (id, name, email, phone, capital, password_hash, watch)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [id, name, email, phone, capital, pass, JSON.stringify(["GOLD", "SILVER", "CRUDEOIL", "NIFTY", "BANKNIFTY"])]
    );
  }
  console.log("  Demo accounts seeded (TD1001/1002/1003 · password trade123)");
}

/* ------------------------------------------------------------
   mapping between rows and the app's shapes
   ------------------------------------------------------------ */
function accountOut(a) {
  return {
    id: a.id,
    name: a.name,
    email: a.email || "",
    phone: a.phone || "",
    capital: num(a.capital),
    status: a.status,
    sections: a.sections || [],
    watch: a.watch || [],
    note: a.note || "",
    createdAt: new Date(a.created_at).getTime(),
    lastLogin: a.last_login ? new Date(a.last_login).getTime() : null
  };
}

function tradeOut(t) {
  return {
    id: t.id,
    accountId: t.account_id,
    symbol: t.symbol,
    name: t.name || "",
    side: t.side,
    lots: t.lots,
    mult: t.mult,
    dec: t.dec,
    entry: t.entry === null ? null : num(t.entry),
    limit: t.limit_price === null ? null : num(t.limit_price),
    type: t.type,
    status: t.status,
    exit: t.exit_price === null ? null : num(t.exit_price),
    pnl: num(t.pnl),
    entryFee: num(t.entry_fee),
    exitFee: num(t.exit_fee),
    margin: num(t.margin),
    createdAt: new Date(t.created_at).getTime(),
    filledAt: t.filled_at ? new Date(t.filled_at).getTime() : null,
    closedAt: t.closed_at ? new Date(t.closed_at).getTime() : null
  };
}

async function settingsOut() {
  const { rows } = await pool.query("SELECT * FROM settings WHERE id = 1");
  const s = rows[0];
  return {
    marginPct: num(s.margin_pct),
    defaultCapital: num(s.default_capital),
    ticker: s.ticker || "",
    notices: s.notices || [],
    overrides: s.overrides || {}
  };
}

/* the full book body — accounts + trades + settings */
async function stateOut(onlyAccount) {
  const settings = await settingsOut();
  const accSql = onlyAccount
    ? "SELECT * FROM accounts WHERE id = $1"
    : "SELECT * FROM accounts ORDER BY created_at ASC";
  const trSql = onlyAccount
    ? "SELECT * FROM trades WHERE account_id = $1 ORDER BY created_at DESC"
    : "SELECT * FROM trades ORDER BY created_at DESC";
  const accs = await pool.query(accSql, onlyAccount ? [onlyAccount] : []);
  const trades = await pool.query(trSql, onlyAccount ? [onlyAccount] : []);
  return {
    version: 1,
    settings: settings,
    accounts: accs.rows.map(accountOut),
    trades: trades.rows.map(tradeOut)
  };
}

/* ------------------------------------------------------------
   auth
   ------------------------------------------------------------ */
function sign(payload, hours) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: hours + "h" });
}

function verify(token) {
  try { return jwt.verify(token, JWT_SECRET); } catch (e) { return null; }
}

function user(req) {
  const h = req.headers.authorization || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!tok) return null;
  const p = verify(tok);
  return p && p.kind === "client" ? p : null;
}

function desk(req) {
  const h = req.headers.authorization || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!tok) return null;
  const p = verify(tok);
  return p && p.kind === "desk" ? p : null;
}

/* accept either a client token or a desk token, but only let clients
   read their own book */
function anyAuth(req) {
  const h = req.headers.authorization || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!tok) return null;
  return verify(tok);
}

/* ------------------------------------------------------------
   routes: client app
   ------------------------------------------------------------ */
app.post("/api/login", async (req, res) => {
  try {
    const id = String(req.body.clientId || "").trim();
    const pass = String(req.body.password || "");
    if (!id || !pass) return res.status(400).json({ error: "Client ID and password are required." });

    const { rows } = await pool.query(
      "SELECT * FROM accounts WHERE upper(id) = upper($1) OR lower(email) = lower($1)",
      [id]
    );
    if (rows.length === 0) return res.status(401).json({ error: "No account found for that Client ID." });
    const acc = rows[0];
    if (!(await bcrypt.compare(pass, acc.password_hash))) {
      return res.status(401).json({ error: "Incorrect password." });
    }
    if (acc.status !== "active") {
      return res.status(403).json({ error: "This account is suspended. Contact the desk." });
    }
    await pool.query("UPDATE accounts SET last_login = now() WHERE id = $1", [acc.id]);
    res.json({
      token: sign({ kind: "client", accountId: acc.id }, 24 * 30),
      account: accountOut(acc)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Login failed. Try again." });
  }
});

app.get("/api/state", async (req, res) => {
  try {
    const p = anyAuth(req);
    if (!p) return res.status(401).json({ error: "Please log in again." });
    const only = p.kind === "client" ? p.accountId : null;
    res.json(await stateOut(only));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not load your book." });
  }
});

/* place an order — the server does the arithmetic so it cannot be faked */
app.post("/api/trade", async (req, res) => {
  const client = user(req);
  if (!client) return res.status(401).json({ error: "Please log in again." });
  const b = req.body || {};
  try {
    const { rows } = await pool.query("SELECT * FROM accounts WHERE id = $1", [client.accountId]);
    if (!rows.length) return res.status(404).json({ error: "Account not found." });
    const acc = rows[0];
    const settings = await settingsOut();

    const symbol = String(b.symbol || "").trim();
    const side = b.side === "SELL" ? "SELL" : "BUY";
    const lots = Math.floor(Number(b.lots));
    const type = b.type === "LIMIT" ? "LIMIT" : "MARKET";
    const mult = Math.floor(Number(b.mult));
    const dec = Number(b.dec) || 2;

    if (!symbol) return res.status(400).json({ error: "Pick an instrument first." });
    if (!lots || lots < 1) return res.status(400).json({ error: "Enter a whole number of lots." });
    if (!mult || mult < 1) return res.status(400).json({ error: "Invalid lot size." });

    const ltp = Number(b.ltp);
    if (!ltp || ltp <= 0) return res.status(400).json({ error: "Price feed unavailable. Try again." });

    let px = ltp;
    if (type === "LIMIT") {
      px = Number(b.limit);
      if (!px || px <= 0) return res.status(400).json({ error: "Enter a valid limit price." });
    }

    const isOption = / (CE|PE)$/.test(symbol);
    const notional = px * mult * lots;
    const margin = Math.round(isOption ? notional : notional * (settings.marginPct / 100));

    /* available margin = capital + realised - brokerage - blocked */
    const agg = await pool.query(
      `SELECT
         coalesce(sum(CASE WHEN status = 'CLOSED' THEN pnl ELSE 0 END), 0) AS realised,
         coalesce(sum(coalesce(entry_fee,0) + coalesce(exit_fee,0)), 0) AS brokerage,
         coalesce(sum(CASE WHEN status IN ('ACTIVE','PENDING') THEN coalesce(margin,0) ELSE 0 END), 0) AS blocked
       FROM trades WHERE account_id = $1`,
      [acc.id]
    );
    const a = agg.rows[0];
    const ledger = num(acc.capital) + num(a.realised) - num(a.brokerage);
    const avail = ledger - num(a.blocked);
    if (margin > avail + 1) {
      return res.status(400).json({ error: "Insufficient margin. Need " + margin.toFixed(2) + ", available " + avail.toFixed(2) + "." });
    }

    const fee = 50 * lots;
    const id = "T" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
    const status = type === "LIMIT" ? "PENDING" : "ACTIVE";

    await pool.query(
      `INSERT INTO trades
         (id, account_id, symbol, name, side, lots, mult, dec, entry, limit_price, type, status,
          entry_fee, margin, filled_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        id, acc.id, symbol, String(b.name || symbol), side, lots, mult, dec,
        type === "LIMIT" ? null : r2(ltp),
        type === "LIMIT" ? r2(px) : null,
        type, status, fee, margin, type === "LIMIT" ? null : new Date()
      ]
    );

    res.json({
      ok: true,
      message: type === "LIMIT"
        ? "Limit " + side.toLowerCase() + " placed: " + lots + " lot(s) " + symbol + " @ " + px
        : side + " " + lots + " lot(s) " + symbol + " filled @ " + ltp,
      state: await stateOut(acc.id)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Order failed. Try again." });
  }
});

/* close a position or fill/cancel a pending order */
app.post("/api/close", async (req, res) => {
  const client = user(req);
  if (!client) return res.status(401).json({ error: "Please log in again." });
  try {
    const id = String(req.body.id || "");
    const { rows } = await pool.query("SELECT * FROM trades WHERE id = $1 AND account_id = $2", [id, client.accountId]);
    if (!rows.length) return res.status(404).json({ error: "Trade not found." });
    const t = rows[0];
    if (t.status !== "ACTIVE") return res.status(400).json({ error: "Not an open position." });

    const ltp = Number(req.body.ltp);
    if (!ltp || ltp <= 0) return res.status(400).json({ error: "Price feed unavailable. Try again." });

    const dir = t.side === "BUY" ? 1 : -1;
    const pnl = r2((ltp - num(t.entry)) * dir * t.mult * t.lots);
    const exitFee = 50 * t.lots;

    await pool.query(
      `UPDATE trades SET status='CLOSED', exit_price=$1, pnl=$2, exit_fee=$3, closed_at=now() WHERE id=$4`,
      [r2(ltp), pnl, exitFee, id]
    );
    res.json({
      ok: true,
      message: "Closed " + t.symbol + " at " + ltp + " · " + (pnl >= 0 ? "+" : "-") + "₹" + Math.abs(pnl).toFixed(2),
      state: await stateOut(client.accountId)
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not close that position." });
  }
});

app.post("/api/cancel", async (req, res) => {
  const client = user(req);
  if (!client) return res.status(401).json({ error: "Please log in again." });
  try {
    const id = String(req.body.id || "");
    const r = await pool.query("DELETE FROM trades WHERE id = $1 AND account_id = $2 AND status = 'PENDING'", [id, client.accountId]);
    if (r.rowCount === 0) return res.status(400).json({ error: "Not a pending order." });
    res.json({ ok: true, message: "Pending order cancelled.", state: await stateOut(client.accountId) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not cancel that order." });
  }
});

app.post("/api/password", async (req, res) => {
  const client = user(req);
  if (!client) return res.status(401).json({ error: "Please log in again." });
  try {
    const cur = String(req.body.current || "");
    const next = String(req.body.next || "");
    if (next.length < 5) return res.status(400).json({ error: "New password needs 5+ characters." });
    const { rows } = await pool.query("SELECT password_hash FROM accounts WHERE id = $1", [client.accountId]);
    if (!rows.length) return res.status(404).json({ error: "Account not found." });
    if (!(await bcrypt.compare(cur, rows[0].password_hash))) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }
    await pool.query("UPDATE accounts SET password_hash = $1 WHERE id = $2", [await bcrypt.hash(next, 10), client.accountId]);
    res.json({ ok: true, message: "Password updated." });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not update the password." });
  }
});

/* let the client tell the desk which order was pending and got filled */
app.post("/api/fill", async (req, res) => {
  const client = user(req);
  if (!client) return res.status(401).json({ error: "Please log in again." });
  try {
    const id = String(req.body.id || "");
    const ltp = Number(req.body.ltp);
    const { rows } = await pool.query("SELECT * FROM trades WHERE id = $1 AND account_id = $2", [id, client.accountId]);
    if (!rows.length) return res.status(404).json({ error: "Trade not found." });
    const t = rows[0];
    if (t.status !== "PENDING" || !ltp) return res.json({ ok: false });
    await pool.query("UPDATE trades SET status='ACTIVE', entry=$1, filled_at=now(), limit_price=NULL WHERE id=$2", [r2(ltp), id]);
    res.json({ ok: true, state: await stateOut(client.accountId) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not fill that order." });
  }
});

/* ------------------------------------------------------------
   routes: desk console
   ------------------------------------------------------------ */
app.post("/api/admin/login", async (req, res) => {
  try {
    const user_ = String(req.body.user || "");
    const pass = String(req.body.pass || "");
    const { rows } = await pool.query("SELECT * FROM settings WHERE id = 1");
    const s = rows[0];
    if (user_ !== s.admin_user) return res.status(401).json({ error: "Wrong console credentials." });
    if (!(await bcrypt.compare(pass, s.admin_hash))) return res.status(401).json({ error: "Wrong console credentials." });
    res.json({ token: sign({ kind: "desk" }, 24 * 30) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Login failed." });
  }
});

app.post("/api/admin/account", async (req, res) => {
  if (!desk(req)) return res.status(401).json({ error: "Desk login required." });
  try {
    const b = req.body || {};
    const name = String(b.name || "").trim();
    if (!name) return res.status(400).json({ error: "Name is required." });
    let pass = String(b.password || "").trim();
    if (!pass) pass = "tf" + Math.random().toString(36).slice(2, 8);

    const seq = await pool.query(
      "SELECT coalesce(max(nullif(regexp_replace(id, '\\D', '', 'g'), '')::int), 1000) AS m FROM accounts WHERE id ~ '^TD[0-9]+$'"
    );
    const next = Number(seq.rows[0].m) + 1;
    const id = "TD" + String(next).padStart(4, "0");

    await pool.query(
      `INSERT INTO accounts (id, name, email, phone, capital, password_hash, sections, watch, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id, name, String(b.email || ""), String(b.phone || ""),
        Number(b.capital) || 0, await bcrypt.hash(pass, 10),
        JSON.stringify(["MCX", "NSE", "OPTIONS"]),
        JSON.stringify(["GOLD", "SILVER", "CRUDEOIL", "NIFTY", "BANKNIFTY"]),
        String(b.note || "")
      ]
    );
    res.json({ ok: true, id: id, password: pass, state: await stateOut() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not create the account." });
  }
});

app.patch("/api/admin/account/:id", async (req, res) => {
  if (!desk(req)) return res.status(401).json({ error: "Desk login required." });
  try {
    const id = req.params.id;
    const b = req.body || {};
    if (b.name !== undefined) await pool.query("UPDATE accounts SET name = $1 WHERE id = $2", [String(b.name), id]);
    if (b.email !== undefined) await pool.query("UPDATE accounts SET email = $1 WHERE id = $2", [String(b.email), id]);
    if (b.phone !== undefined) await pool.query("UPDATE accounts SET phone = $1 WHERE id = $2", [String(b.phone), id]);
    if (b.note !== undefined) await pool.query("UPDATE accounts SET note = $1 WHERE id = $2", [String(b.note), id]);
    if (b.status !== undefined) await pool.query("UPDATE accounts SET status = $1 WHERE id = $2", [String(b.status), id]);
    if (b.capital !== undefined) {
      if (b.addCapital !== undefined) {
        await pool.query("UPDATE accounts SET capital = capital + $1 WHERE id = $2", [Number(b.addCapital) || 0, id]);
      } else {
        await pool.query("UPDATE accounts SET capital = $1 WHERE id = $2", [Number(b.capital) || 0, id]);
      }
    }
    if (b.password !== undefined) {
      await pool.query("UPDATE accounts SET password_hash = $1 WHERE id = $2", [await bcrypt.hash(String(b.password), 10), id]);
    }
    res.json({ ok: true, state: await stateOut() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not update the account." });
  }
});

app.delete("/api/admin/account/:id", async (req, res) => {
  if (!desk(req)) return res.status(401).json({ error: "Desk login required." });
  try {
    await pool.query("DELETE FROM accounts WHERE id = $1", [req.params.id]);
    res.json({ ok: true, state: await stateOut() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not delete the account." });
  }
});

/* desk force-close of any position */
app.post("/api/admin/close", async (req, res) => {
  if (!desk(req)) return res.status(401).json({ error: "Desk login required." });
  try {
    const id = String(req.body.id || "");
    const ltp = Number(req.body.ltp);
    const { rows } = await pool.query("SELECT * FROM trades WHERE id = $1", [id]);
    if (!rows.length) return res.status(404).json({ error: "Trade not found." });
    const t = rows[0];
    if (t.status !== "ACTIVE" || !ltp) return res.status(400).json({ error: "Not an open position." });
    const dir = t.side === "BUY" ? 1 : -1;
    const pnl = r2((ltp - num(t.entry)) * dir * t.mult * t.lots);
    await pool.query(
      "UPDATE trades SET status='CLOSED', exit_price=$1, pnl=$2, exit_fee=$3, closed_at=now() WHERE id=$4",
      [r2(ltp), pnl, 50 * t.lots, id]
    );
    res.json({ ok: true, state: await stateOut() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not close that position." });
  }
});

app.patch("/api/admin/settings", async (req, res) => {
  if (!desk(req)) return res.status(401).json({ error: "Desk login required." });
  try {
    const b = req.body || {};
    if (b.marginPct !== undefined) await pool.query("UPDATE settings SET margin_pct = $1 WHERE id = 1", [Number(b.marginPct) || 5]);
    if (b.defaultCapital !== undefined) await pool.query("UPDATE settings SET default_capital = $1 WHERE id = 1", [Number(b.defaultCapital) || 0]);
    if (b.ticker !== undefined) await pool.query("UPDATE settings SET ticker = $1 WHERE id = 1", [String(b.ticker)]);
    if (b.notices !== undefined) await pool.query("UPDATE settings SET notices = $1 WHERE id = 1", [JSON.stringify(b.notices)]);
    if (b.overrides !== undefined) await pool.query("UPDATE settings SET overrides = $1 WHERE id = 1", [JSON.stringify(b.overrides)]);
    if (b.adminPass !== undefined) {
      const { rows } = await pool.query("SELECT admin_hash FROM settings WHERE id = 1");
      if (b.currentPass !== undefined) {
        if (!(await bcrypt.compare(String(b.currentPass), rows[0].admin_hash))) {
          return res.status(400).json({ error: "Current console password is wrong." });
        }
      }
      if (String(b.adminPass).length < 6) return res.status(400).json({ error: "Use at least 6 characters." });
      await pool.query("UPDATE settings SET admin_hash = $1 WHERE id = 1", [await bcrypt.hash(String(b.adminPass), 10)]);
    }
    res.json({ ok: true, state: await stateOut() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not save settings." });
  }
});

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: true });
  } catch (e) {
    res.status(500).json({ ok: false, db: false, error: e.message });
  }
});

/* ------------------------------------------------------------
   static app (last, so /api wins)
   ------------------------------------------------------------ */
/* the desk console lives at its own address and is never linked
   from the client app, so clients cannot stumble into it */
app.get(["/desk", "/desk/"], (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(ROOT, "admin.html"));
});
app.get(["/admin", "/admin.html"], (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(ROOT, "admin.html"));
});

/* HTML must never be cached, or clients keep running last week's app */
app.use(express.static(ROOT, {
  extensions: ["html"],
  setHeaders: (res, filePath) => {
    if (filePath.endsWith(".html")) res.set("Cache-Control", "no-store");
    else res.set("Cache-Control", "public, max-age=300");
  }
}));

/* ------------------------------------------------------------
   start
   ------------------------------------------------------------ */
migrate()
  .then(() => {
    app.listen(PORT, () => console.log("  Tradefy running on port " + PORT));
  })
  .catch((e) => {
    console.error("  Database setup failed:", e.message);
    process.exit(1);
  });
