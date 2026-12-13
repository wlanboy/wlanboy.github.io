(function () {
  'use strict';

  const { C, mksvg, mkm, rr, tx, bx, ar, arp, grp, frame } = window.DiagramKit;

  // Farbzuordnung PostgreSQL: Client=ingress, Server/Backend=data, Dateien/WAL=policy,
  // Replica/Backup=external, Hintergrundprozesse=routing, Risiko=security
  const K = {
    client: C.ingress, server: C.data, disk: C.policy,
    backup: C.external, job: C.routing, risk: C.security,
  };

  function mount(cont, s) { cont.innerHTML = ''; cont.appendChild(s); }

  // ── d1: Prozess- und Speicherarchitektur ────────────────────────
  function d1(cont) {
    const W = 820, H = 360;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server, d: K.disk, j: K.job });
    s.appendChild(d);
    frame(s, W, H);

    [40, 110, 180].forEach((y, i) => {
      bx(s, 15, y, 105, 44, 'Client ' + 'ABC'[i], null, K.client);
    });

    bx(s, 160, 18, 130, 48, 'Postmaster', ':5432, fork()', K.server);
    ar(s, 120, 50, 160, 44, M.c, K.client);

    grp(s, 150, 80, 150, 175, 'BACKENDS', C.dim);
    [105, 155, 205].forEach((y, i) => {
      bx(s, 165, y, 120, 38, 'Backend ' + (i + 1), null, K.server);
      ar(s, 120, 62 + i * 70, 165, y + 19, M.c, K.client);
    });
    arp(s, 'M 260 66 V 105', M.s, K.server, '4 3');

    grp(s, 330, 18, 230, 232, 'SHARED MEMORY', C.dim);
    bx(s, 345, 45, 200, 90, 'Shared Buffers', '8-kB-Seiten', K.server);
    bx(s, 345, 150, 200, 44, 'WAL-Puffer', null, K.disk);
    s.appendChild(tx(445, 225, 'Locks, CLOG, Visibility', C.dim, 9.5, 'middle', false, true));

    ar(s, 285, 119, 345, 100, M.s, K.server);
    ar(s, 285, 219, 345, 172, M.d, K.disk);

    grp(s, 595, 18, 210, 232, 'HINTERGRUND', C.dim);
    ['Checkpointer', 'Background Writer', 'WAL Writer', 'Autovacuum', 'WAL Sender', 'I/O-Worker (18+)']
      .forEach((t, i) => {
        s.appendChild(rr(610, 40 + i * 34, 180, 26, K.job + '1c', K.job, 6, 1.2));
        s.appendChild(tx(700, 53 + i * 34, t, K.job, 10.5, 'middle', true));
      });

    bx(s, 345, 285, 200, 54, 'Datendateien', 'base/, Tabellen + Indizes', K.disk);
    bx(s, 595, 285, 210, 54, 'pg_wal/', '16-MB-Segmente', K.disk);
    ar(s, 445, 250, 445, 285, M.d, K.disk);
    s.appendChild(tx(452, 268, 'Checkpoint / Writer', K.disk, 9, 'start', false, true));
    arp(s, 'M 545 172 H 575 V 312 H 595', M.d, K.disk);
    s.appendChild(tx(582, 268, 'COMMIT', K.disk, 9, 'start', true, true));

    mount(cont, s);
  }

  // ── d2: MVCC mit Tuple-Versionen ────────────────────────────────
  function d2(cont) {
    const W = 800, H = 280;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server, r: K.risk });
    s.appendChild(d);
    frame(s, W, H);

    s.appendChild(tx(400, 26, 'Heap-Seite der Tabelle products', C.txt, 11, 'middle', true));

    // alte Version
    s.appendChild(rr(250, 50, 300, 62, K.risk + '14', K.risk, 8, 1.5, '5 4'));
    s.appendChild(tx(400, 68, 'id=7  price=10', C.txt, 11, 'middle', true, true));
    s.appendChild(tx(400, 92, 'xmin=90   xmax=101', K.risk, 10, 'middle', false, true));

    // neue Version
    s.appendChild(rr(250, 140, 300, 62, K.server + '1c', K.server, 8, 1.5));
    s.appendChild(tx(400, 158, 'id=7  price=12', C.txt, 11, 'middle', true, true));
    s.appendChild(tx(400, 182, 'xmin=101  xmax=0', K.server, 10, 'middle', false, true));
    arp(s, 'M 550 81 H 575 V 171 H 552', M.s, K.server, '4 3');
    s.appendChild(tx(582, 126, 'Update-Kette', K.server, 9, 'start', false, true));

    bx(s, 20, 50, 170, 62, 'Transaktion 100', 'Snapshot vor 101', K.client);
    ar(s, 190, 81, 250, 81, M.c, K.client);
    s.appendChild(tx(105, 130, 'sieht price=10', K.client, 10, 'middle'));

    bx(s, 20, 160, 170, 62, 'Transaktion 101', 'UPDATE … price=12', K.server);
    ar(s, 190, 191, 250, 180, M.s, K.server);

    s.appendChild(tx(640, 70, 'tot, sobald keine', C.dim, 10, 'start'));
    s.appendChild(tx(640, 86, 'Transaktion sie sieht', C.dim, 10, 'start'));
    s.appendChild(tx(640, 102, '→ Fall für VACUUM', K.risk, 10, 'start', true));

    s.appendChild(tx(400, 248, 'Kein Lesen wartet auf Schreiben, kein Schreiben wartet auf Lesen', C.txt, 10.5, 'middle', true));

    mount(cont, s);
  }

  // ── d3: Lange Transaktion blockiert VACUUM ──────────────────────
  function d3(cont) {
    const W = 800, H = 240;
    const s = mksvg(W, H);
    const [d, M] = mkm({ t: C.dim });
    s.appendChild(d);
    frame(s, W, H);

    const lanes = [
      { y: 50, label: 'Session A' },
      { y: 105, label: 'Anwendung' },
      { y: 160, label: 'Tabelle' },
    ];
    lanes.forEach(({ y, label }) => s.appendChild(tx(20, y, label, C.txt, 10.5, 'start', true)));

    bx(s, 120, 32, 70, 36, 'BEGIN', null, K.client);
    s.appendChild(rr(195, 32, 560, 36, K.risk + '1c', K.risk, 8, 1.5, '5 4'));
    s.appendChild(tx(475, 50, 'idle in transaction: Snapshot hält den Horizont fest', K.risk, 10.5, 'middle', true));

    for (let i = 0; i < 9; i++) {
      s.appendChild(rr(140 + i * 68, 92, 56, 26, K.server + '1c', K.server, 6, 1.2));
      s.appendChild(tx(168 + i * 68, 105, 'UPDATE', K.server, 9, 'middle', true, true));
    }

    // wachsender Balken
    for (let i = 0; i < 9; i++) {
      s.appendChild(rr(140 + i * 68, 172 - (i * 3), 56, 12 + i * 3, K.disk + '55', 'none', 3, 0));
      if (i === 8) s.appendChild(tx(140 + i * 68 + 28, 150 - i * 3, 'Bloat', K.disk, 9.5, 'middle', true));
    }

    ar(s, 120, 210, 780, 210, M.t, C.dim);
    s.appendChild(tx(776, 225, 'Zeit', C.dim, 9, 'end'));

    mount(cont, s);
  }

  // ── d4: Replikation physisch und logisch ────────────────────────
  function d4(cont) {
    const W = 820, H = 300;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server, d: K.disk, b: K.backup, j: K.job });
    s.appendChild(d);
    frame(s, W, H);

    bx(s, 15, 120, 120, 56, 'Anwendung', 'schreibt', K.client);
    ar(s, 135, 148, 190, 148, M.c, K.client);

    bx(s, 190, 88, 160, 124, 'Primary', 'liest und schreibt', K.server);
    bx(s, 205, 178, 130, 26, 'pg_wal/', null, K.disk);

    bx(s, 470, 25, 150, 60, 'Standby 1', 'Hot Standby, read-only', K.backup);
    bx(s, 470, 118, 150, 60, 'Standby 2', 'synchron', K.backup);
    bx(s, 470, 220, 150, 60, 'Andere Datenbank', 'Subscription', K.job);

    arp(s, 'M 350 120 H 400 V 55 H 470', M.b, K.backup);
    s.appendChild(tx(405, 45, 'WAL-Stream', K.backup, 9, 'start', false, true));
    ar(s, 350, 148, 470, 148, M.b, K.backup);
    s.appendChild(tx(410, 138, 'WAL + ACK', K.backup, 9, 'middle', false, true));
    arp(s, 'M 350 180 H 400 V 250 H 470', M.j, K.job, '5 4');
    s.appendChild(tx(365, 268, 'Zeilenänderungen', K.job, 9, 'start', false, true));
    s.appendChild(tx(365, 282, 'einzelner Tabellen', K.job, 9, 'start', false, true));

    bx(s, 660, 25, 145, 60, 'Leser', 'WAIT FOR LSN (19)', K.client);
    ar(s, 660, 55, 620, 55, M.c, K.client);

    s.appendChild(tx(640, 140, 'Commit wartet', C.dim, 9.5, 'start'));
    s.appendChild(tx(640, 156, 'auf Bestätigung', C.dim, 9.5, 'start'));
    s.appendChild(tx(640, 240, 'eigenes Schema,', C.dim, 9.5, 'start'));
    s.appendChild(tx(640, 256, 'auch andere Major-Version', C.dim, 9.5, 'start'));

    mount(cont, s);
  }

  // ── d5: Connection Pooling ──────────────────────────────────────
  function d5(cont) {
    const W = 800, H = 290;
    const s = mksvg(W, H);
    const [d, M] = mkm({ c: K.client, s: K.server });
    s.appendChild(d);
    frame(s, W, H);

    grp(s, 15, 18, 200, 234, '30 PODS × 20 VERBINDUNGEN', C.dim);
    for (let i = 0; i < 5; i++) {
      bx(s, 35, 40 + i * 42, 160, 32, 'Pod ' + (i + 1) + ' · Pool 20', null, K.client);
      ar(s, 195, 56 + i * 42, 300, 135, M.c, K.client);
    }
    s.appendChild(tx(115, 270, '600 Client-Verbindungen', K.client, 9.5, 'middle', true));

    bx(s, 300, 95, 170, 80, 'PgBouncer', 'pool_mode = transaction', K.client);
    s.appendChild(tx(385, 196, 'default_pool_size 20', C.dim, 9.5, 'middle', false, true));

    grp(s, 530, 18, 255, 234, 'POSTGRESQL', C.dim);
    for (let i = 0; i < 4; i++) {
      bx(s, 560, 45 + i * 48, 195, 36, 'Backend', null, K.server);
      ar(s, 470, 135, 560, 63 + i * 48, M.s, K.server);
    }
    s.appendChild(tx(657, 270, 'nur ~20 Backend-Prozesse', K.server, 9.5, 'middle', true));

    mount(cont, s);
  }

  document.addEventListener('DOMContentLoaded', function () {
    [['diag-arch', d1], ['diag-mvcc', d2], ['diag-vacuum', d3],
     ['diag-repl', d4], ['diag-pool', d5]]
      .forEach(([id, fn]) => { const e = document.getElementById(id); if (e) fn(e); });
  });
})();
