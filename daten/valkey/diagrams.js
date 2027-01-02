(function () {
  'use strict';

  const { C, mksvg, mkm, rr, tx, bx, ar, arp, grp, frame } = window.DiagramKit;

  // Farbzuordnung Valkey: Client=ingress, Server=data, Persistenz=policy,
  // Backup/S3=external, Jobs=routing, Risiko/Secret=security
  const K = {
    client: C.ingress, server: C.data, disk: C.policy,
    backup: C.external, job: C.routing, risk: C.security,
  };

  function mount(cont, s) { cont.innerHTML = ''; cont.appendChild(s); }

  // ── v1: Cache-Aside ──────────────────────────────────────────────
  function v1(cont) {
    const W = 780, H = 270;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, d: K.disk, s: K.server });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 20, 100, 130, 56, 'Service', 'liest Daten', K.client);
    bx(s, 340, 30, 170, 56, 'Valkey', 'Cache im RAM', K.server);
    bx(s, 340, 170, 170, 56, 'Datenbank', 'Quelle der Wahrheit', K.disk);

    arp(s, 'M 150 112 H 200 V 58 H 340', M.s, K.server);
    s.appendChild(tx(270, 46, '① GET user:42', K.server, 9.5, 'middle', true, true));

    arp(s, 'M 150 144 H 200 V 198 H 340', M.d, K.disk);
    s.appendChild(tx(270, 186, '② nur bei Miss', K.disk, 9.5, 'middle', true, true));

    arp(s, 'M 85 156 V 246 H 530 V 58 H 510', M.c, K.client, '5 4');
    s.appendChild(tx(300, 258, '③ SET user:42 … EX 300 (mit TTL zurückschreiben)', K.client, 9.5, 'middle', false, true));

    s.appendChild(tx(555, 50, 'Hit: Antwort direkt aus dem RAM', C.txt, 10, 'start'));
    s.appendChild(tx(555, 72, 'TTL begrenzt, wie alt ein Wert sein darf', C.dim, 10, 'start'));
    s.appendChild(tx(555, 190, 'Valkey weg oder leer:', C.txt, 10, 'start'));
    s.appendChild(tx(555, 210, 'Service liest langsamer, aber korrekt', C.dim, 10, 'start'));

    mount(cont, s);
  }

  // ── v2: Ausführungsmodell ───────────────────────────────────────
  function v2(cont) {
    const W = 800, H = 290;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, j: K.job, s: K.server, d: K.disk });
    s.appendChild(d);
    frame(s, W, H);

    [40, 110, 180].forEach((y, i) => {
      bx(s, 20, y, 110, 44, 'Client ' + 'ABC'[i], null, K.client);
      ar(s, 130, y + 22, 190, y + 22, M.c, K.client);
    });

    bx(s, 190, 30, 150, 204, 'I/O-Threads', 'lesen, parsen, antworten', K.job);
    s.appendChild(tx(265, 212, 'nur mit io-threads > 1', C.dim, 9.5, 'middle', false, true));
    ar(s, 340, 132, 400, 132, M.j, K.job);
    bx(s, 400, 95, 170, 74, 'Haupt-Thread', 'ein Befehl nach dem anderen', K.server);

    arp(s, 'M 570 120 H 600 V 77 H 630', M.s, K.server);
    bx(s, 630, 40, 150, 74, 'Datensatz', 'komplett im RAM', K.server);
    ar(s, 705, 114, 705, 160, M.d, K.disk, '5 4');
    s.appendChild(tx(712, 137, 'fork()', K.disk, 9.5, 'start', true, true));
    bx(s, 630, 160, 150, 74, 'Kindprozess', 'schreibt RDB-Snapshot', K.disk);

    s.appendChild(tx(400, 268, 'Ein langsamer Befehl im Haupt-Thread lässt alle anderen Clients warten', K.risk, 10.5, 'middle', true));

    mount(cont, s);
  }

  // ── v3: Betrieb auf Kubernetes ──────────────────────────────────
  function v3(cont) {
    const W = 820, H = 300;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server, d: K.disk, b: K.backup, j: K.job, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    grp(s, 150, 18, 480, 264, 'NAMESPACE valkey', C.dim);

    bx(s, 15, 110, 115, 60, 'Microservices', 'VALKEY_URL', K.client);
    ar(s, 130, 140, 175, 140, M.c, K.client);

    bx(s, 170, 110, 115, 60, 'Service', 'headless :6379', K.server);
    ar(s, 285, 140, 315, 140, M.s, K.server);

    bx(s, 315, 95, 140, 90, 'StatefulSet', '1 Replica, AUTH', K.server);
    ar(s, 385, 185, 385, 212, M.d, K.disk);
    s.appendChild(tx(392, 199, 'save-Regeln', K.disk, 9, 'start', false, true));
    bx(s, 315, 212, 140, 52, 'PVC', 'dump.rdb', K.disk);

    bx(s, 170, 40, 115, 46, 'Secret', 'AUTH-Passwort', K.risk);
    arp(s, 'M 285 63 H 385 V 95', M.r, K.risk, '4 3');

    bx(s, 500, 40, 115, 56, 'CronJob', 'täglich 02:30', K.job);
    arp(s, 'M 455 140 H 557 V 96', M.j, K.job);
    s.appendChild(tx(506, 156, 'valkey-cli --rdb', K.job, 9, 'middle', false, true));

    bx(s, 670, 110, 135, 60, 'S3 / SeaweedFS', 'letzte 7 Snapshots', K.backup);
    arp(s, 'M 615 68 H 737 V 110', M.b, K.backup);
    s.appendChild(tx(676, 56, 's5cmd cp', K.backup, 9, 'middle', false, true));

    mount(cont, s);
  }

  // ── a1: O(N)-Befehl blockiert alle ──────────────────────────────
  function a1(cont) {
    const W = 800, H = 230;
    const s = mksvg(W, H);
    const [d, M] = mkm({ t: C.dim });
    s.appendChild(d);
    frame(s, W, H);

    const lanes = [
      { y: 60, label: 'Haupt-Thread' },
      { y: 120, label: 'Client B' },
      { y: 165, label: 'Client C' },
    ];
    lanes.forEach(({ y, label }) => s.appendChild(tx(20, y, label, C.txt, 10.5, 'start', true)));

    bx(s, 130, 40, 40, 40, 'GET', null, K.server);
    bx(s, 180, 40, 380, 40, 'KEYS user:*', 'läuft über alle Keys der Instanz', K.risk);
    bx(s, 570, 40, 50, 40, 'GET', null, K.server);
    bx(s, 630, 40, 50, 40, 'SET', null, K.server);

    // Client B: kommt während KEYS an, wartet
    s.appendChild(rr(226, 112, 8, 16, K.client, K.client, 2, 0));
    s.appendChild(tx(230, 100, 'GET', K.client, 9, 'middle', true, true));
    s.appendChild(rr(238, 119, 330, 2, C.dim, 'none', 1, 0));
    s.appendChild(tx(400, 132, 'wartet', C.dim, 9, 'middle'));

    // Client C
    s.appendChild(rr(326, 157, 8, 16, K.client, K.client, 2, 0));
    s.appendChild(tx(330, 145, 'SET', K.client, 9, 'middle', true, true));
    s.appendChild(rr(338, 164, 290, 2, C.dim, 'none', 1, 0));
    s.appendChild(tx(480, 177, 'wartet: Timeout, Probe schlägt fehl', K.risk, 9, 'middle'));

    ar(s, 130, 205, 780, 205, M.t, C.dim);
    s.appendChild(tx(776, 192, 'Zeit', C.dim, 9, 'end'));

    mount(cont, s);
  }

  // ── a2: Pub/Sub verliert Nachrichten ────────────────────────────
  function a2(cont) {
    const W = 780, H = 230;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 20, 90, 120, 50, 'Publisher', 'PUBLISH orders', K.client);
    ar(s, 140, 115, 220, 115, M.c, K.client);
    bx(s, 220, 80, 170, 70, 'Kanal orders', 'kein Puffer, kein ACK', K.server);

    arp(s, 'M 390 100 H 430 V 53 H 480', M.s, K.server);
    bx(s, 480, 30, 150, 46, 'Subscriber A', 'verbunden', K.server);

    arp(s, 'M 390 130 H 430 V 177 H 480', M.r, K.risk, '5 4');
    bx(s, 480, 154, 150, 46, 'Subscriber B', 'Neustart / Deployment', K.risk, '5 4');
    s.appendChild(tx(435, 205, 'Nachricht weg', K.risk, 9.5, 'middle', true));

    s.appendChild(tx(645, 53, 'bekommt die Nachricht', C.dim, 9.5, 'start'));
    s.appendChild(tx(645, 170, 'bekommt sie nie,', C.dim, 9.5, 'start'));
    s.appendChild(tx(645, 186, 'auch nicht später', C.dim, 9.5, 'start'));

    mount(cont, s);
  }

  // ── a3: Eine Instanz für alle Teams ─────────────────────────────
  function a3(cont) {
    const W = 790, H = 250;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    const teams = [
      { y: 30, label: 'Team A', sub: 'Produkt-Cache, DB 0' },
      { y: 100, label: 'Team B', sub: 'Sessions, DB 1' },
      { y: 170, label: 'Team C', sub: 'Rate Limits, DB 2' },
    ];
    teams.forEach(({ y, label, sub }, i) => {
      bx(s, 20, y, 140, 50, label, sub, K.client);
      ar(s, 160, y + 25, 260, 90 + i * 35, M.c, K.client);
    });

    bx(s, 260, 60, 230, 130, 'Eine Valkey-Instanz', 'maxmemory geteilt · allkeys-lru', K.server);
    const bxX = 280, bxW = 190, by = 160;
    s.appendChild(rr(bxX, by, bxW * 0.68, 16, K.risk + '99', 'none', 3, 0));
    s.appendChild(rr(bxX + bxW * 0.68, by, bxW * 0.2, 16, K.client + '99', 'none', 0, 0));
    s.appendChild(rr(bxX + bxW * 0.88, by, bxW * 0.12, 16, K.server + '99', 'none', 3, 0));
    s.appendChild(tx(bxX + bxW * 0.34, by + 8, 'A', C.txt, 9, 'middle', true));
    s.appendChild(tx(bxX + bxW * 0.78, by + 8, 'B', C.txt, 9, 'middle', true));
    s.appendChild(tx(bxX + bxW * 0.94, by + 8, 'C', C.txt, 9, 'middle', true));

    ar(s, 490, 125, 540, 125, M.r, K.risk);
    s.appendChild(rr(540, 50, 230, 150, K.risk + '14', K.risk, 8, 1.5));
    [
      'Team A füllt den Speicher',
      'LRU verdrängt die Sessions von B',
      'FLUSHALL von einem trifft alle',
      'ein langsamer Befehl bremst alle',
      'DB-Nummern allein sind keine Rechte',
    ].forEach((t, i) => s.appendChild(tx(556, 76 + i * 24, t, C.txt, 10, 'start')));

    mount(cont, s);
  }

  document.addEventListener('DOMContentLoaded', function () {
    [['diag-cache', v1], ['diag-thread', v2], ['diag-k8s', v3],
     ['diag-keys', a1], ['diag-pubsub', a2], ['diag-shared', a3]]
      .forEach(([id, fn]) => { const e = document.getElementById(id); if (e) fn(e); });
  });
})();
