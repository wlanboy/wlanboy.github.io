(function () {
  'use strict';

  const { C, mksvg, mkm, rr, tx, bx, ar, arp, grp, frame } = window.DiagramKit;

  // Farbzuordnung HAProxy: Client=ingress, HAProxy=routing, Regeln=policy,
  // Backends=data, Fehler/Risiko=security, Monitoring/extern=external
  const K = {
    client: C.ingress, proxy: C.routing, policy: C.policy,
    backend: C.data, risk: C.security, ext: C.external,
  };

  function mount(id, s) {
    const cont = document.getElementById(id);
    if (!cont) return;
    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d1: Weg einer Anfrage durch HAProxy ─────────────────────────
  function flow() {
    const W = 860, H = 320;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, p: K.proxy, l: K.policy, b: K.backend, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 20, 130, 110, 60, 'Client', 'Browser, App', K.client);
    ar(s, 130, 160, 190, 160, M.c, K.client);
    s.appendChild(tx(160, 148, ':443', K.client, 9, 'middle', false, true));

    grp(s, 180, 20, 400, 280, 'HAPROXY', K.proxy);

    bx(s, 200, 120, 130, 80, 'frontend', 'bind, TLS, Logs', K.proxy);
    ar(s, 330, 160, 370, 160, M.p, K.proxy);
    bx(s, 370, 105, 190, 110, 'ACLs', 'Host, Pfad, Header', K.policy);
    s.appendChild(tx(465, 182, 'use_backend … if …', K.policy, 9, 'middle', false, true));
    s.appendChild(tx(465, 198, 'default_backend', K.policy, 9, 'middle', false, true));

    // Backends
    arp(s, 'M 560 130 H 590 V 70 H 620', M.l, K.policy);
    arp(s, 'M 560 190 H 590 V 240 H 620', M.l, K.policy);

    bx(s, 620, 40, 220, 60, 'backend be_api', 'balance leastconn', K.backend);
    bx(s, 620, 210, 220, 60, 'backend be_web', 'balance roundrobin', K.backend);

    s.appendChild(tx(640, 120, 'api1 ✓   api2 ✓', K.backend, 10, 'start', true, true));
    s.appendChild(tx(640, 290, 'web1 ✓   web2 ✗ (Check rot)', K.risk, 10, 'start', true, true));

    s.appendChild(tx(380, 60, 'Health Checks laufen ständig,', C.dim, 9.5, 'middle'));
    s.appendChild(tx(380, 76, 'unabhängig vom Traffic', C.dim, 9.5, 'middle'));

    mount('diag-flow', s);
  }

  // ── d2: Rate Limit mit Stick Table ──────────────────────────────
  function ratelimit() {
    const W = 820, H = 260;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, p: K.proxy, l: K.policy, b: K.backend, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 20, 40, 130, 50, 'Client A', '12 Req / 10 s', K.client);
    bx(s, 20, 160, 130, 50, 'Client B', '480 Req / 10 s', K.risk);
    ar(s, 150, 65, 240, 110, M.c, K.client);
    ar(s, 150, 185, 240, 150, M.r, K.risk);

    bx(s, 240, 90, 140, 80, 'frontend', 'track-sc0 src', K.proxy);
    ar(s, 310, 170, 310, 200, M.l, K.policy);

    s.appendChild(rr(220, 200, 180, 46, K.policy + '1c', K.policy, 8, 1.5));
    s.appendChild(tx(230, 214, 'stick-table type ip', K.policy, 9, 'start', true, true));
    s.appendChild(tx(230, 232, '10.1.2.3 → 1,2   10.9.9.9 → 48', C.dim, 9, 'start', false, true));

    arp(s, 'M 380 110 H 470 V 70 H 520', M.b, K.backend);
    bx(s, 520, 40, 170, 56, 'Backend', 'normal bedient', K.backend);

    arp(s, 'M 380 150 H 470 V 190 H 520', M.r, K.risk, '5 4');
    bx(s, 520, 162, 170, 56, 'HTTP 429', 'direkt von HAProxy', K.risk);

    s.appendChild(tx(705, 68, 'Rate ≤ 100', C.dim, 9.5, 'start'));
    s.appendChild(tx(705, 190, 'Rate > 100', C.dim, 9.5, 'start'));

    mount('diag-ratelimit', s);
  }

  // ── d3: Blue/Green über Gewichte ────────────────────────────────
  function bluegreen() {
    const W = 820, H = 270;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, p: K.proxy, b: K.backend, e: K.ext });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 20, 105, 110, 56, 'Clients', null, K.client);
    ar(s, 130, 133, 200, 133, M.c, K.client);

    bx(s, 200, 95, 170, 76, 'backend be_shop', 'balance roundrobin', K.proxy);

    arp(s, 'M 370 115 H 420 V 65 H 470', M.b, K.backend);
    bx(s, 470, 35, 170, 60, 'blue · v1.8', 'weight 90', C.ingress);

    arp(s, 'M 370 151 H 420 V 201 H 470', M.b, K.backend);
    bx(s, 470, 171, 170, 60, 'green · v1.9', 'weight 10', K.backend);

    bx(s, 200, 205, 170, 50, 'Runtime API', 'set weight …', K.ext);
    arp(s, 'M 285 205 V 171', M.e, K.ext, '4 3');

    s.appendChild(tx(655, 58, '90 % der Anfragen', C.txt, 10, 'start'));
    s.appendChild(tx(655, 194, '10 % zum Testen,', C.txt, 10, 'start'));
    s.appendChild(tx(655, 212, 'dann 50, dann 100', C.dim, 10, 'start'));
    s.appendChild(tx(285, 30, 'Gewichte ändern ohne Reload', C.dim, 10, 'middle'));

    mount('diag-bluegreen', s);
  }

  flow();
  ratelimit();
  bluegreen();
})();
