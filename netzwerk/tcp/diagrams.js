(function () {
  'use strict';
  const { C, mksvg, el, mkm, rr, tx, bx, ar, arp, grp, frame } = window.DiagramKit;
  C.dim = '#a3adbd'; // Unterzeilen mit mehr Kontrast als im gemeinsamen Baukasten
  const DIM = C.dim, CALL = C.ingress, UP = '#d97706';

  function mount(id, s, label) {
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', label);
    document.getElementById(id).replaceChildren(s);
  }
  const pk = (s, x, y, color) => s.appendChild(rr(x, y, 15, 26, color, color, 3, 0));

  // ── Engpass: wo die Warteschlange entsteht ──
  function bottleneck() {
    const W = 860, H = 210, s = mksvg(W, H), [d, M] = mkm({ u: UP, c: CALL, l: DIM });
    s.appendChild(d); frame(s, W, H);
    bx(s, 16, 30, 120, 54, 'PC', 'Upload', UP);
    bx(s, 16, 126, 120, 54, 'Laptop', 'Videocall', CALL);
    bx(s, 210, 78, 110, 54, 'Router', '1 Gbit/s', DIM);
    ar(s, 136, 57, 208, 92, M.u, UP); ar(s, 136, 153, 208, 118, M.c, CALL);
    ar(s, 320, 105, 362, 105, M.l, DIM);
    grp(s, 364, 54, 290, 102, 'PUFFER IM MODEM', C.security);
    for (let i = 0; i < 13; i++) pk(s, 378 + i * 21, 92, i === 1 || i === 9 ? CALL : UP);
    s.appendChild(tx(509, 138, '500 kB sind bei 10 Mbit/s 400 ms Wartezeit', '#f4879c', 11.5));
    ar(s, 654, 105, 712, 105, M.l, DIM);
    s.appendChild(tx(682, 90, '10 Mbit/s', DIM, 11));
    bx(s, 714, 78, 130, 54, 'Internet', null, DIM);
    mount('d-engpass', s, 'Upload und Videocall teilen sich den Puffer im Modem vor der langsamen Leitung');
  }

  // ── Zustände der Staukontrolle ──
  function control() {
    const W = 860, H = 300, s = mksvg(W, H), [d, M] = mkm({ n: C.data, l: C.policy, r: C.security, p: C.routing });
    s.appendChild(d); frame(s, W, H);
    bx(s, 40, 50, 200, 62, 'Slow Start', 'cwnd verdoppelt sich je RTT', C.data);
    bx(s, 600, 50, 220, 62, 'Congestion Avoidance', 'cwnd wächst langsam', C.routing);
    bx(s, 320, 200, 220, 62, 'Fast Recovery', 'Lücken füllen, cwnd kleiner', C.policy);
    ar(s, 240, 81, 598, 81, M.n, C.data);
    s.appendChild(tx(420, 64, 'cwnd erreicht ssthresh', DIM, 11.5));
    arp(s, 'M 660 112 C 650 180 610 218 542 222', M.l, C.policy);
    s.appendChild(tx(525, 150, 'Verlust erkannt', DIM, 11.5, 'start'));
    arp(s, 'M 542 246 C 690 244 750 190 760 114', M.p, C.routing);
    s.appendChild(tx(725, 222, 'alles bestätigt', DIM, 11.5, 'start'));
    arp(s, 'M 120 112 C 140 190 230 228 318 228', M.l, C.policy);
    s.appendChild(tx(215, 172, 'Verlust erkannt', DIM, 11.5, 'start'));
    arp(s, 'M 600 62 C 520 14 300 14 190 48', M.r, C.security);
    s.appendChild(tx(420, 16, 'Timeout (RTO): zurück auf ein Segment', '#f4879c', 11.5));
    mount('d-regelung', s, 'Übergänge zwischen Slow Start, Congestion Avoidance und Fast Recovery');
  }

  // ── CUBIC-Kurve, Wmax = 100 Pakete ──
  function cubic() {
    const W = 860, H = 290, L = 60, B = 40, s = mksvg(W, H), K = Math.cbrt(75);
    frame(s, W, H);
    const X = t => L + t / 8 * (W - L - 30), Y = w => H - B - (w - 60) / 70 * (H - B - 24);
    for (const w of [60, 70, 80, 90, 100, 110, 120]) {
      s.appendChild(el('line', { x1: L, x2: W - 30, y1: Y(w), y2: Y(w), stroke: 'rgba(255,255,255,.08)' }));
      s.appendChild(tx(L - 8, Y(w), String(w), DIM, 11, 'end'));
    }
    for (let t = 0; t <= 8; t += 2) s.appendChild(tx(X(t), H - 22, `${t} s`, DIM, 11));
    s.appendChild(el('line', { x1: X(K), x2: X(K), y1: Y(100), y2: Y(60), stroke: DIM, 'stroke-dasharray': '4 4' }));
    let p = '';
    for (let t = 0; t <= 8; t += 0.1) p += `${p ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(0.4 * (t - K) ** 3 + 100).toFixed(1)}`;
    s.appendChild(el('path', { d: p, fill: 'none', stroke: C.routing, 'stroke-width': 2.5 }));
    s.appendChild(tx(X(0) + 8, Y(70) + 16, 'nach dem Verlust: 70 % von Wmax', '#f1f5f9', 11.5, 'start'));
    s.appendChild(tx(X(K), Y(100) - 16, 'Plateau bei Wmax, dem letzten Verlustpunkt', '#f1f5f9', 11.5));
    s.appendChild(tx(X(7.3) - 14, Y(112), 'Suche nach mehr', '#f1f5f9', 11.5, 'end'));
    s.appendChild(tx(X(K) + 8, Y(64), 'K = 4,2 s', DIM, 11.5, 'start'));
    mount('d-cubic', s, 'CUBIC-Fenster über der Zeit: schneller Anstieg, Plateau bei 100 Paketen, erneuter Anstieg');
  }

  // ── BBR-Phasen ──
  function bbr() {
    const W = 860, H = 220, s = mksvg(W, H), [d, M] = mkm({ p: C.routing, e: C.external });
    s.appendChild(d); frame(s, W, H);
    bx(s, 24, 40, 170, 62, 'Startup', 'sendet mit 2,89 × BtlBw', C.data);
    bx(s, 262, 40, 170, 62, 'Drain', 'baut die Queue ab', C.policy);
    bx(s, 500, 40, 336, 62, 'ProbeBW', '1,25 → 0,75 → 6 × 1,0', C.routing);
    ar(s, 194, 71, 260, 71, M.p, C.routing); ar(s, 432, 71, 498, 71, M.p, C.routing);
    bx(s, 560, 148, 216, 52, 'ProbeRTT', '4 Pakete für 200 ms', C.external);
    ar(s, 610, 102, 610, 146, M.e, C.external); ar(s, 726, 146, 726, 104, M.p, C.routing);
    s.appendChild(tx(600, 125, 'RTprop 10 s alt', DIM, 11.5, 'end'));
    mount('d-bbr', s, 'BBRv1 durchläuft Startup, Drain und ProbeBW, alle zehn Sekunden ProbeRTT');
  }

  // ── FIFO gegen Flow Queueing ──
  function queues() {
    const W = 860, H = 290, s = mksvg(W, H), [d, M] = mkm({ l: DIM, c: CALL });
    s.appendChild(d); frame(s, W, H);
    grp(s, 20, 20, 820, 84, 'FIFO: EINE SCHLANGE FÜR ALLE', C.security);
    for (let i = 0; i < 24; i++) pk(s, 190 + i * 21, 56, i === 2 ? CALL : UP);
    ar(s, 700, 69, 750, 69, M.l, DIM); s.appendChild(tx(790, 69, 'Leitung', DIM, 12));
    grp(s, 20, 122, 820, 150, 'FQ_CODEL: EINE SCHLANGE JE FLOW', C.data);
    const row = (y, name, n, color, note) => {
      s.appendChild(tx(36, y + 13, name, '#f1f5f9', 12, 'start'));
      for (let i = 0; i < n; i++) pk(s, 490 - i * 21, y, color);
      s.appendChild(rr(360, y - 4, 152, 34, 'none', C.line, 5));
      s.appendChild(tx(168, y + 13, note, DIM, 11, 'start'));
    };
    row(148, 'Videocall', 1, CALL, 'Liste „new“, zuerst');
    row(188, 'Upload 1', 4, UP, 'Liste „old“, reihum');
    row(228, 'Upload 2', 4, UP, 'Liste „old“, reihum');
    for (const y of [161, 201, 241]) s.appendChild(el('path', { d: `M 512 ${y} H 550 L 590 201`, fill: 'none', stroke: y === 161 ? CALL : DIM, 'stroke-width': 1.5 }));
    s.appendChild(rr(590, 182, 92, 38, C.surf2, C.data, 8)); s.appendChild(tx(636, 201, 'Scheduler', '#f1f5f9', 12, 'middle', true));
    ar(s, 682, 201, 750, 201, M.l, DIM); s.appendChild(tx(790, 201, 'Leitung', DIM, 12));
    mount('d-queues', s, 'Im FIFO wartet das Call-Paket hinter allen Upload-Paketen, bei fq_codel hat es eine eigene Schlange');
  }

  bottleneck(); control(); cubic(); bbr(); queues();
})();
