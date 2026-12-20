# Tradefy — Virtual Trading Terminal

Paper trading for MCX and NSE futures, plus NIFTY / BANK NIFTY option chains,
with **live candlestick charts** on every instrument.

| Surface | File | Who it's for |
|---|---|---|
| **User app** | `index.html` | Your clients. Log in only — no sign-up. |
| **Desk console** | `admin.html` | You. Create accounts, watch every trade live. |

Logins: user `TD1001` / `trade123`, console `admin` / `tradefy@2026`.

## Two ways to run it

**Local mode** — just open `index.html`. No setup, no server. Each browser keeps
its own book. Perfect for trying it out, but your console only sees the browser
you're using.

**Shared mode** — run the included server plus a Postgres database. Every phone
and your console read and write the same book, so you see every client's trades
live. This is the real thing.

Shared mode switches on automatically when `assets/config.js` points at a server:

```js
window.TRADEFY_API = 'https://your-server-url';
```

Leave it `''` and it stays in local mode. Nothing else to change.

## Deploying shared mode (no coding needed)

You need two free accounts: **Railway** (or Render) and a **Postgres** database.

1. Put this folder on GitHub (github.com → New repository → upload the folder).
2. Go to [railway.app](https://railway.app) → New Project → **Deploy from GitHub**
   → pick the repo.
3. In the same project click **New → Database → Postgres**.
4. Open your app service → **Variables** and add:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | copy from the Postgres service's *Connect* tab |
   | `JWT_SECRET` | any long random string you invent |
   | `ADMIN_USER` | `admin` |
   | `ADMIN_PASS` | your own strong console password |

5. Deploy. Railway gives you a public URL like `https://tradefy.up.railway.app`.
6. Paste that URL into `assets/config.js` as `window.TRADEFY_API`, commit, and
   redeploy. Now open the app — the login screen says **Connected**.

The server creates its own tables on first start, so there is no SQL to run.

### I want the demo accounts on the server

Add the variable `SEED_DEMO=true` once, deploy, then set it back to `false` (or
leave it — it only seeds when there are no accounts at all).

## What's inside

**User app** — login only, no sign-up. Then Market / Trades / Holdings / Account.

- All Market / MCX / NSE / Options tabs, search & discover with expiry, change,
  high, low and LTP per row, plus separate buy and sell prices
- Option chains for NIFTY and BANK NIFTY, ATM strike highlighted
- **Candlestick chart**: 1m / 5m / 15m / 1h / 1D, MA20, volume, crosshair with
  O/H/L/C readout and a live last-price line
- Order ticket: market or limit, lot stepper, margin required vs available
- Trades in Pending / Active / Close with live mark-to-market P&L
- Holdings: ledger balance, margin available, active P/L, M2M, required holding
  margin. Close tab: profit/loss, total brokerage, net profit/loss
- Account: wallet history, profile, practice limits, password change,
  notifications, terms, sign out

**Desk console** — Overview, Accounts (create, edit, reset password, suspend,
adjust capital, copy-ready credentials), Live Trades across every account with
force close, Positions & Risk (margin utilisation, concentration), Instruments
(brokerage and lot caps), Settings (margin %, default capital, ticker, notices,
console password, JSON backup).

## Architecture

```
server/index.js        Express API + serves the site
server/schema.sql      Postgres tables (auto-applied on start)
assets/config.js       where the server is
assets/api.js          talks to the server, falls back to local
assets/feed.js         market data  <-- swap this file for a live feed
assets/core.js         store, accounts, trading engine, P&L, brokerage
assets/chart.js        canvas candlestick renderer, no dependencies
assets/app.js          user app
assets/admin.js        desk console
assets/styles.css      design system
```

### Price engine

Prices are a pure function of `(symbol, timestamp)` built from multi-scale value
noise, so every device sees the same quote at the same instant and candle history
never rewrites itself. No broker needed. When you get one, replace only three
methods in `assets/feed.js` — `Feed.price`, `Feed.candles`, `Feed.chain` — with
your vendor's REST or WebSocket. Nothing else changes.

### What the server enforces

Login, password hashing (bcrypt), order placement, margin checks and closing
positions all run **on the server**, so a user cannot fake a balance by editing
their browser. The browser only draws what the server says is true.

## Before you hand it to anyone

1. Set `ADMIN_PASS` to something only you know, and change every demo password.
2. Delete the demo accounts from the console, then create the real ones.
3. Edit the ticker and terms text to your own wording.
4. Keep a JSON backup (Desk Settings → Export) somewhere safe.

## Shipping to the App Store and Play Store

The web app already installs to a phone home screen (Share → Add to Home Screen)
with its own icon and works offline. To publish in the stores:

1. Port the screens to Expo / React Native, keeping `feed.js`, `api.js` and
   `core.js` as they are.
2. Build with Expo EAS, then submit.
3. Apple needs a paid developer account (99 USD/year); Google Play is 25 USD once.
4. The terms page already states virtual only, no real money, not a SEBI-registered
   broker, no advice — which is what stores ask for on finance apps.
