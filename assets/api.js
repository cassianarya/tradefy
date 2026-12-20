/* ============================================================
   Tradefy — shared API client
   ------------------------------------------------------------
   If a server URL is configured, accounts, trades and settings
   are stored on the server so every phone and your console see
   the same book. If no server is configured, the app falls back
   to local storage and keeps working exactly as before.

   Configure in assets/config.js:
     window.TRADEFY_API = 'https://your-server';
   ============================================================ */
(function () {
  'use strict';
  const TFX = (window.TFX = window.TFX || {});
  const BASE = (window.TRADEFY_API || '').replace(/\/$/, '');
  const TKEY = 'tradefy.token.v1';

  const Api = {
    enabled: !!BASE,
    base: BASE,
    token: null,
    status: BASE ? 'connecting' : 'local',
    lastError: '',

    /* ---------------- token ---------------- */
    loadToken: function () {
      try { this.token = localStorage.getItem(TKEY) || null; } catch (e) { this.token = null; }
      return this.token;
    },
    setToken: function (t) {
      this.token = t || null;
      try { if (t) localStorage.setItem(TKEY, t); else localStorage.removeItem(TKEY); } catch (e) {}
    },

    /* ---------------- request ---------------- */
    call: async function (method, path, body) {
      const headers = { 'Content-Type': 'application/json' };
      if (this.token) headers.Authorization = 'Bearer ' + this.token;
      const res = await fetch(BASE + path, {
        method: method,
        headers: headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      let data = null;
      try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) {
        const err = new Error((data && data.error) || ('Request failed (' + res.status + ')'));
        err.status = res.status;
        throw err;
      }
      return data;
    },

    /* ---------------- public state ---------------- */
    /* the whole account + settings body, used by both surfaces */
    state: async function () {
      const d = await this.call('GET', '/api/state');
      this.status = 'online';
      return d;
    },

    /* never throws: returns null when the server is unreachable */
    stateOrNull: async function () {
      if (!this.enabled) return null;
      try { return await this.state(); }
      catch (e) { this.status = 'offline'; this.lastError = e.message; return null; }
    },

    login: async function (clientId, password) {
      const d = await this.call('POST', '/api/login', { clientId: clientId, password: password });
      this.setToken(d.token);
      return d;
    },

    logout: function () { this.setToken(null); },

    trade: async function (payload) {
      const d = await this.call('POST', '/api/trade', payload);
      if (d && d.state) this.status = 'online';
      return d;
    },

    cancel: async function (id) {
      return this.call('POST', '/api/cancel', { id: id });
    },

    password: async function (current, next) {
      return this.call('POST', '/api/password', { current: current, next: next });
    },

    /* desk endpoints */
    adminLogin: async function (user, pass) {
      const d = await this.call('POST', '/api/admin/login', { user: user, pass: pass });
      this.setToken(d.token);
      return d;
    },
    adminCreate: async function (payload) { return this.call('POST', '/api/admin/account', payload); },
    adminUpdate: async function (id, payload) { return this.call('PATCH', '/api/admin/account/' + encodeURIComponent(id), payload); },
    adminDelete: async function (id) { return this.call('DELETE', '/api/admin/account/' + encodeURIComponent(id)); },
    adminClose: async function (id) { return this.call('POST', '/api/admin/close', { id: id }); },
    adminSettings: async function (payload) { return this.call('PATCH', '/api/admin/settings', payload); }
  };

  Api.loadToken();
  TFX.Api = Api;
})();
