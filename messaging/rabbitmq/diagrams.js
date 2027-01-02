(function () {
  'use strict';

  const C = {
    bg: '#0f1117', surf: '#1a1d27', line: '#2d3148',
    blue: '#5b6af0', red: '#e05c7a', grn: '#42c9a0',
    yel: '#f0a742', dim: '#565f89', txt: '#e2e4ef',
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  let _u = 0;

  function mksvg(w, h) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    s.setAttribute('width', '100%');
    Object.assign(s.style, { maxWidth: w + 'px', display: 'block', margin: '0 auto', overflow: 'visible' });
    return s;
  }

  function el(tag, a) {
    const n = document.createElementNS(SVGNS, tag);
    if (a) for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
    return n;
  }

  function mkm(colors) {
    const d = el('defs'), ids = {};
    for (const [nm, clr] of Object.entries(colors)) {
      const id = 'mk' + (++_u);
      ids[nm] = id;
      const m = el('marker', { id, markerWidth: 9, markerHeight: 7, refX: 8, refY: 3.5, orient: 'auto', markerUnits: 'userSpaceOnUse' });
      m.appendChild(el('polygon', { points: '0 0,9 3.5,0 7', fill: clr }));
      d.appendChild(m);
    }
    return [d, ids];
  }

  function rr(x, y, w, h, fill, stroke, rx, sw) {
    return el('rect', { x, y, width: w, height: h, rx: rx ?? 8, fill: fill ?? C.surf, stroke: stroke ?? C.line, 'stroke-width': sw ?? 1.5 });
  }

  function tx(x, y, s, fill, sz, anch, bold, mono) {
    const n = el('text', {
      x, y, fill: fill ?? C.txt, 'font-size': sz ?? 12,
      'font-family': mono ? "'JetBrains Mono','Fira Code',monospace" : "'Segoe UI',system-ui,sans-serif",
      'text-anchor': anch ?? 'middle', 'dominant-baseline': 'middle',
      'font-weight': bold ? '700' : 'normal',
    });
    n.textContent = s;
    return n;
  }

  function bx(p, x, y, w, h, label, sub, clr) {
    p.appendChild(rr(x, y, w, h, clr ? clr + '22' : C.surf, clr ?? C.line));
    if (sub) {
      p.appendChild(tx(x + w / 2, y + h / 2 - 8, label, clr ?? C.txt, 11, 'middle', true));
      p.appendChild(tx(x + w / 2, y + h / 2 + 8, sub, C.dim, 9.5, 'middle', false, true));
    } else {
      p.appendChild(tx(x + w / 2, y + h / 2, label, clr ?? C.txt, 12, 'middle', true));
    }
  }

  function ar(p, x1, y1, x2, y2, mid, clr) {
    p.appendChild(el('line', { x1, y1, x2, y2, stroke: clr ?? C.line, 'stroke-width': 1.5, 'marker-end': `url(#${mid})` }));
  }

  function arp(p, d, mid, clr) {
    p.appendChild(el('path', { d, fill: 'none', stroke: clr ?? C.line, 'stroke-width': 1.5, 'marker-end': `url(#${mid})` }));
  }

  function ln(p, x1, y1, x2, y2, clr, sw) {
    p.appendChild(el('line', { x1, y1, x2, y2, stroke: clr ?? C.line, 'stroke-width': sw ?? 1 }));
  }

  function grp(p, x, y, w, h, label, clr) {
    p.appendChild(rr(x, y, w, h, clr + '15', clr + '55', 10, 1.5));
    p.appendChild(tx(x + 10, y + 13, label, clr, 9.5, 'start', true, true));
  }

  function pill(p, cx, cy, label, bg, fg) {
    const pw = label.length * 6.1 + 14, ph = 18;
    p.appendChild(rr(cx - pw / 2, cy - ph / 2, pw, ph, bg, bg, 9, 0));
    p.appendChild(tx(cx, cy, label, fg, 9.5, 'middle', true));
  }


  function dashed(p, d, mid, clr) {
    p.appendChild(el('path', { d, fill: 'none', stroke: clr, 'stroke-width': 1.5, 'stroke-dasharray': '5 4', 'marker-end': mid ? `url(#${mid})` : '' }));
  }

  // ── d1: Producer → Exchange → Bindings → Queues → Consumer ─────
  function d1(cont) {
    const W = 760, H = 270;
    const s = mksvg(W, H);
    const [d, M] = mkm({ b: C.blue, g: C.grn, y: C.yel });
    s.appendChild(d);
    s.appendChild(rr(0, 0, W, H, C.bg, 'none', 12));

    const mid = 135;
    bx(s, 15, mid - 25, 120, 50, 'Producer', 'publish + key', C.yel);
    ar(s, 135, mid, 180, mid, M.b, C.blue);
    bx(s, 180, mid - 38, 140, 76, 'Exchange', 'routet, speichert nicht', C.blue);

    const rows = [45, 135, 225];
    rows.forEach((rc, i) => {
      if (rc === mid) ar(s, 320, rc, 420, rc, M.g, C.grn);
      else arp(s, `M 320 ${mid} H 350 V ${rc} H 420`, M.g, C.grn);
      s.appendChild(tx(385, rc - 9, 'binding', C.grn, 9, 'middle', false, true));
      bx(s, 420, rc - 22, 140, 44, 'Queue ' + (i + 1), 'speichert bis Ack', C.grn);
      ar(s, 560, rc, 600, rc, M.y, C.yel);
      bx(s, 600, rc - 22, 140, 44, 'Consumer ' + (i + 1), 'ack / nack', C.yel);
    });

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d2: Topic-Exchange filtert im Broker ───────────────────────
  function d2(cont) {
    const W = 820, H = 300;
    const s = mksvg(W, H);
    const [d, M] = mkm({ b: C.blue, g: C.grn, r: C.red, y: C.yel });
    s.appendChild(d);
    s.appendChild(rr(0, 0, W, H, C.bg, 'none', 12));

    const mid = 150;
    bx(s, 15, mid - 30, 160, 60, 'Producer', 'key: order.eu.created', C.yel);
    ar(s, 175, mid, 215, mid, M.b, C.blue);
    bx(s, 215, mid - 40, 140, 80, 'Exchange "orders"', 'type: topic', C.blue);

    const rows = [
      { rc: 60,  key: 'order.*.created', q: 'Queue Versand',  ok: true },
      { rc: 150, key: 'order.#',         q: 'Queue Reporting', ok: true },
      { rc: 240, key: 'payment.#',       q: 'Queue Zahlung',  ok: false },
    ];
    rows.forEach(({ rc, key, q, ok }) => {
      const clr = ok ? C.grn : C.red;
      const path = rc === mid ? `M 355 ${rc} H 510` : `M 355 ${mid} H 385 V ${rc} H 510`;
      if (ok) arp(s, path, M.g, clr); else dashed(s, path, null, clr);
      s.appendChild(tx(450, rc - 10, key + (ok ? '  ✓' : '  ✗'), clr, 9.5, 'middle', true, true));
      if (ok) {
        bx(s, 510, rc - 24, 150, 48, q, '1 Kopie', C.grn);
        ar(s, 660, rc, 690, rc, M.y, C.yel);
        bx(s, 690, rc - 24, 115, 48, 'Consumer', 'liest', C.yel);
      } else {
        bx(s, 510, rc - 24, 150, 48, q, 'keine Kopie', C.dim);
        bx(s, 690, rc - 24, 115, 48, 'Consumer', 'liest nichts', C.dim);
      }
    });

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d3: Quorum Queue – Raft-Replikation ────────────────────────
  function d3(cont) {
    const W = 720, H = 280;
    const s = mksvg(W, H);
    const [d, M] = mkm({ b: C.blue, g: C.grn, y: C.yel });
    s.appendChild(d);
    s.appendChild(rr(0, 0, W, H, C.bg, 'none', 12));

    bx(s, 20, 105, 140, 50, 'Producer', 'publish', C.yel);
    ar(s, 160, 120, 250, 120, M.b, C.blue);
    s.appendChild(tx(205, 110, 'Nachricht', C.dim, 9, 'middle', false, true));
    dashed(s, 'M 250 142 H 160', M.y, C.yel);
    s.appendChild(tx(205, 156, 'confirm', C.yel, 9, 'middle', false, true));

    bx(s, 250, 100, 180, 62, 'Knoten 1 · Leader', 'schreibt ins Raft-Log', C.blue);
    arp(s, 'M 430 120 H 465 V 63 H 500', M.g, C.grn);
    arp(s, 'M 430 142 H 465 V 203 H 500', M.g, C.grn);
    s.appendChild(tx(468, 131, 'append', C.grn, 9, 'start', false, true));
    bx(s, 500, 38, 190, 50, 'Knoten 2 · Follower', 'Kopie im Raft-Log', C.grn);
    bx(s, 500, 178, 190, 50, 'Knoten 3 · Follower', 'Kopie im Raft-Log', C.grn);

    s.appendChild(tx(360, 258, 'Confirm, sobald 2 von 3 Knoten geschrieben haben. Jede Queue hat ihr eigenes Raft-Log.', C.dim, 10, 'middle', false));
    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d4: Retry über DLX und TTL ─────────────────────────────────
  function d4(cont) {
    const W = 860, H = 290;
    const s = mksvg(W, H);
    const [d, M] = mkm({ b: C.blue, g: C.grn, r: C.red, y: C.yel });
    s.appendChild(d);
    s.appendChild(rr(0, 0, W, H, C.bg, 'none', 12));

    const top = 40, bot = 190, h = 54;
    bx(s, 20, top, 130, h, 'Producer', null, C.yel);
    ar(s, 150, top + h / 2, 185, top + h / 2, M.b, C.blue);
    bx(s, 185, top, 140, h, 'Exchange', 'orders', C.blue);
    ar(s, 325, top + h / 2, 360, top + h / 2, M.g, C.grn);
    bx(s, 360, top, 150, h, 'Queue', 'orders (quorum)', C.grn);
    ar(s, 510, top + h / 2, 545, top + h / 2, M.y, C.yel);
    bx(s, 545, top, 140, h, 'Consumer', 'Fehler → nack', C.yel);

    // Queue → DLX
    ar(s, 435, top + h, 435, bot, M.r, C.red);
    s.appendChild(tx(443, 140, 'nack, requeue=false', C.red, 9, 'start', false, true));
    bx(s, 360, bot, 150, h, 'Dead Letter Exchange', 'orders.dlx', C.red);
    // DLX → Retry-Queue
    ar(s, 360, bot + h / 2, 325, bot + h / 2, M.r, C.red);
    bx(s, 185, bot, 140, h, 'Retry-Queue', 'orders.retry · TTL 30 s', C.red);
    // Retry → Exchange
    ar(s, 255, bot, 255, top + h, M.b, C.blue);
    s.appendChild(tx(247, 140, 'TTL abgelaufen', C.blue, 9, 'end', false, true));

    // Consumer → Parking
    arp(s, `M 615 ${top + h} V ${bot + h / 2} H 715`, M.r, C.red);
    s.appendChild(tx(623, 140, 'x-death ≥ n: publish, ack', C.red, 9, 'start', false, true));
    bx(s, 715, bot, 130, h, 'Parking-Queue', 'manuelle Prüfung', C.dim);

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── Init ───────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    [['diag-1', d1], ['diag-2', d2], ['diag-3', d3], ['diag-4', d4]]
      .forEach(([id, fn]) => { const e = document.getElementById(id); if (e) fn(e); });
  });
})();
