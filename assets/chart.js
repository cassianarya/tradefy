/* ============================================================
   Tradify — candlestick chart (dependency-free, canvas 2D)
   ============================================================ */
(function () {
  'use strict';
  const TFX = window.TFX;
  const C = {
    up: '#0ecb81', upFill: 'rgba(14,203,129,.85)',
    down: '#f6465d', downFill: 'rgba(246,70,93,.85)',
    grid: 'rgba(255,255,255,.055)', axis: '#7b8fa9',
    ma: '#3d7dff', cross: 'rgba(255,255,255,.32)',
    lastLine: 'rgba(61,125,255,.7)'
  };
  const FONT = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif';

  /* one resize handler for every chart, keeps listeners from piling up */
  let CHARTS = [];
  window.addEventListener('resize', function () {
    CHARTS = CHARTS.filter(function (c) { return c.canvas && c.canvas.isConnected; });
    CHARTS.forEach(function (c) { c.resize(); c.draw(); });
  });

  function Chart(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.data = [];
    this.dec = 2;
    this.label = '';
    this.cross = null;
    this.pad = { t: 12, r: 62, b: 20, l: 8 };
    this._bind();
    this.resize();
  }

  Chart.prototype._bind = function () {
    const self = this, c = this.canvas;
    function pos(e) {
      const r = c.getBoundingClientRect();
      const p = e.touches ? e.touches[0] : e;
      return { x: p.clientX - r.left, y: p.clientY - r.top };
    }
    c.addEventListener('pointermove', function (e) { self.cross = pos(e); self.draw(); });
    c.addEventListener('pointerdown', function (e) { self.cross = pos(e); self.draw(); });
    c.addEventListener('pointerleave', function () { self.cross = null; self.draw(); });
    CHARTS = CHARTS.filter(function (x) { return x.canvas && x.canvas.isConnected; });
    CHARTS.push(this);
  };

  Chart.prototype.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 260;
    if (!w || !h) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  };

  Chart.prototype.setData = function (data, dec, label) {
    this.data = data || [];
    this.dec = dec === undefined ? 2 : dec;
    this.label = label || '';
  };

  Chart.prototype.draw = function () {
    const d = this.data;
    if (!d || !d.length || !this.w) return;
    const ctx = this.ctx, w = this.w, h = this.h, pad = this.pad;
    ctx.clearRect(0, 0, w, h);

    const volH = Math.round((h - pad.t - pad.b) * 0.18);
    const plotH = h - pad.t - pad.b - volH - 8;
    const plotW = w - pad.l - pad.r;

    let lo = Infinity, hi = -Infinity, vmax = 0;
    for (let i = 0; i < d.length; i++) {
      if (d[i].l < lo) lo = d[i].l;
      if (d[i].h > hi) hi = d[i].h;
      if (d[i].v > vmax) vmax = d[i].v;
    }
    if (!isFinite(lo) || !isFinite(hi) || hi === lo) { hi = lo + 1; }
    const padv = (hi - lo) * 0.08;
    lo -= padv; hi += padv;

    const y = function (v) { return pad.t + plotH * (hi - v) / (hi - lo); };
    const step = plotW / d.length;
    const x = function (i) { return pad.l + step * i + step / 2; };

    /* grid + price axis */
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const yy = pad.t + (plotH * g) / 4;
      const price = hi - ((hi - lo) * g) / 4;
      ctx.strokeStyle = C.grid;
      ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(w - pad.r, yy); ctx.stroke();
      ctx.fillStyle = C.axis;
      ctx.textAlign = 'left';
      ctx.fillText(price.toFixed(this.dec), w - pad.r + 7, yy);
    }

    /* time axis */
    ctx.textAlign = 'center';
    ctx.fillStyle = C.axis;
    const ticks = 3;
    for (let t = 0; t <= ticks; t++) {
      const i = Math.min(d.length - 1, Math.round((d.length - 1) * (t / ticks)));
      const date = new Date(d[i].t);
      const lbl = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
      const xx = Math.max(pad.l + 14, Math.min(w - pad.r - 14, x(i)));
      ctx.fillText(lbl, xx, h - pad.b + 10);
    }

    /* volume */
    const volTop = pad.t + plotH + 8;
    for (let i = 0; i < d.length; i++) {
      const bw = Math.max(1, step * 0.62);
      const bh = Math.max(1, (d[i].v / (vmax || 1)) * volH);
      ctx.fillStyle = d[i].c >= d[i].o ? 'rgba(14,203,129,.35)' : 'rgba(246,70,93,.35)';
      ctx.fillRect(x(i) - bw / 2, volTop + volH - bh, bw, bh);
    }

    /* candles */
    for (let i = 0; i < d.length; i++) {
      const c = d[i];
      const up = c.c >= c.o;
      const col = up ? C.up : C.down;
      const bw = Math.max(1, step * 0.62);
      ctx.strokeStyle = col;
      ctx.fillStyle = up ? C.upFill : C.downFill;
      ctx.beginPath();
      ctx.moveTo(Math.round(x(i)) + 0.5, y(c.h));
      ctx.lineTo(Math.round(x(i)) + 0.5, y(c.l));
      ctx.stroke();
      const yo = y(c.o), yc = y(c.c);
      const top = Math.min(yo, yc);
      const bh = Math.max(1, Math.abs(yc - yo));
      ctx.fillRect(Math.round(x(i) - bw / 2), Math.round(top), Math.round(bw), Math.round(bh));
    }

    /* moving average 20 */
    if (d.length > 21) {
      ctx.strokeStyle = C.ma;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (let i = 19; i < d.length; i++) {
        let sum = 0;
        for (let k = i - 19; k <= i; k++) sum += d[k].c;
        const val = sum / 20;
        const px = x(i), py = y(val);
        if (py < pad.t || py > pad.t + plotH) { started = false; continue; }
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    /* last price */
    const last = d[d.length - 1];
    const ly = Math.max(pad.t, Math.min(pad.t + plotH, y(last.c)));
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = C.lastLine;
    ctx.beginPath(); ctx.moveTo(pad.l, ly); ctx.lineTo(w - pad.r, ly); ctx.stroke();
    ctx.setLineDash([]);
    const txt = last.c.toFixed(this.dec);
    ctx.font = FONT;
    const tw = ctx.measureText(txt).width + 12;
    ctx.fillStyle = last.c >= last.o ? '#0ecb81' : '#f6465d';
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(w - pad.r + 2, ly - 9, Math.max(tw, pad.r - 6), 18, 5); ctx.fill(); }
    else ctx.fillRect(w - pad.r + 2, ly - 9, Math.max(tw, pad.r - 6), 18);
    ctx.fillStyle = '#04170f';
    ctx.textAlign = 'left';
    ctx.fillText(txt, w - pad.r + 8, ly);

    /* top-left legend */
    if (this.label) {
      ctx.font = FONT;
      ctx.fillStyle = 'rgba(233,240,251,.8)';
      ctx.textAlign = 'left';
      ctx.fillText(this.label, pad.l + 4, pad.t + 4);
    }

    /* crosshair */
    if (this.cross && this.cross.x > pad.l && this.cross.x < w - pad.r && this.cross.y > pad.t && this.cross.y < pad.t + plotH + volH + 8) {
      const idx = Math.max(0, Math.min(d.length - 1, Math.floor((this.cross.x - pad.l) / step)));
      const c = d[idx];
      const cx = x(idx);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = C.cross;
      ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, pad.t + plotH + volH + 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad.l, this.cross.y); ctx.lineTo(w - pad.r, this.cross.y); ctx.stroke();
      ctx.setLineDash([]);

      const box = [
        'O ' + c.o.toFixed(this.dec), 'H ' + c.h.toFixed(this.dec),
        'L ' + c.l.toFixed(this.dec), 'C ' + c.c.toFixed(this.dec)
      ].join('   ');
      const tt = new Date(c.t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
      ctx.font = FONT;
      const bw2 = ctx.measureText(box).width + 20;
      const bx = pad.l + 4, by = pad.t + 18;
      ctx.fillStyle = 'rgba(6,12,22,.92)';
      ctx.strokeStyle = 'rgba(255,255,255,.14)';
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(bx, by, Math.min(bw2, plotW - 8), 30, 6); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(bx, by, Math.min(bw2, plotW - 8), 30); ctx.strokeRect(bx, by, Math.min(bw2, plotW - 8), 30); }
      ctx.fillStyle = '#dfe9f8';
      ctx.textAlign = 'left';
      ctx.fillText(box, bx + 8, by + 10);
      ctx.fillStyle = '#8b9db8';
      ctx.fillText(tt, bx + 8, by + 22);
    }
  };

  TFX.CandleChart = Chart;
})();
