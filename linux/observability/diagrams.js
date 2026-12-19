(function () {
  'use strict';

  const { C, mksvg, mkm, rr, tx, bx, ar, arp, ln, grp, pill, frame } = window.DiagramKit;

  // Farbcode: ingress = Quellen, routing = Collector, policy = Metriken,
  // data = Logs, security = Traces, external = Grafana/Profile

  // ── d1: Der Stack im Überblick ─────────────────────────────────────
  function d1(cont) {
    const W = 900, H = 330;
    const s = mksvg(W, H);
    const [d, M] = mkm({ b: C.ingress, r: C.routing, y: C.policy, g: C.data, p: C.security, c: C.external });
    s.appendChild(d);
    frame(s, W, H);

    grp(s, 20, 20, 190, 290, 'QUELLEN', C.ingress);
    bx(s, 35, 45, 160, 46, 'Anwendung', 'OTel SDK / OTLP', C.ingress);
    bx(s, 35, 103, 160, 46, 'Host / Node', '/proc, /sys, /var/log', C.ingress);
    bx(s, 35, 161, 160, 46, 'Container', 'Docker / Kubernetes', C.ingress);
    bx(s, 35, 219, 160, 46, 'Exporter', '/metrics, Blackbox', C.ingress);
    s.appendChild(tx(115, 290, 'eBPF: Beyla ohne Code-Änderung', C.dim, 9, 'middle', false, true));

    [68, 126, 184, 242].forEach(y => ar(s, 195, y, 268, 165, M.b, C.ingress));

    bx(s, 270, 110, 170, 110, 'Grafana Alloy', 'Collector', C.routing);
    s.appendChild(tx(355, 192, 'discovery · scrape', C.dim, 9, 'middle', false, true));
    s.appendChild(tx(355, 206, 'process · write', C.dim, 9, 'middle', false, true));

    grp(s, 505, 20, 190, 290, 'BACKENDS', C.policy);
    const backends = [
      { y: 45,  name: 'Mimir / Prometheus', sub: 'Metriken', c: C.policy,   m: M.y },
      { y: 112, name: 'Loki',               sub: 'Logs',     c: C.data,     m: M.g },
      { y: 179, name: 'Tempo',              sub: 'Traces',   c: C.security, m: M.p },
      { y: 246, name: 'Pyroscope',          sub: 'Profile',  c: C.external, m: M.c },
    ];
    backends.forEach(({ y, name, sub, c, m }) => {
      bx(s, 520, y, 160, 50, name, sub, c);
      arp(s, `M 440 165 H 475 V ${y + 25} H 520`, m, c);
    });

    bx(s, 755, 130, 125, 70, 'Grafana', 'Abfrage + Alerting', C.external);
    backends.forEach(({ y }) => ln(s, 680, y + 25, 755, 165, C.dim, 1, '3 3'));

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d2: Komponenten-Graph aus der lgtm-Konfiguration ───────────────
  function d2(cont) {
    const W = 940, H = 300;
    const s = mksvg(W, H);
    const [d, M] = mkm({ r: C.routing, y: C.policy, g: C.data, p: C.security });
    s.appendChild(d);
    frame(s, W, H);

    // Zeile 1: Traces
    bx(s, 20, 25, 220, 50, 'otelcol.receiver.otlp', '"otlp_receiver"', C.routing);
    ar(s, 240, 50, 330, 50, M.p, C.security);
    s.appendChild(tx(285, 38, 'traces', C.security, 9, 'middle', true));
    bx(s, 330, 25, 220, 50, 'otelcol.exporter.otlp', '"tempo"', C.security);
    ar(s, 550, 50, 620, 50, M.p, C.security);
    s.appendChild(tx(670, 50, 'tempo:4317', C.dim, 10, 'middle', false, true));

    // Zeile 2: Metriken
    bx(s, 20, 115, 220, 50, 'prometheus.exporter.unix', '"host"', C.routing);
    ar(s, 240, 140, 330, 140, M.y, C.policy);
    s.appendChild(tx(285, 128, 'targets', C.policy, 9, 'middle', true));
    bx(s, 330, 115, 220, 50, 'prometheus.scrape', '"host_metrics"', C.policy);
    ar(s, 550, 140, 620, 140, M.y, C.policy);
    s.appendChild(tx(585, 128, 'forward_to', C.policy, 9, 'middle', true));
    bx(s, 620, 115, 230, 50, 'prometheus.remote_write', '"prometheus"', C.policy);

    // Zeile 3: Logs
    bx(s, 20, 205, 160, 50, 'discovery.docker', '"containers"', C.routing);
    ar(s, 180, 230, 220, 230, M.g, C.data);
    bx(s, 220, 205, 160, 50, 'discovery.relabel', '"docker_logs"', C.routing);
    ar(s, 380, 230, 420, 230, M.g, C.data);
    bx(s, 420, 205, 180, 50, 'loki.source.docker', '"docker_logs"', C.data);
    ar(s, 600, 230, 660, 230, M.g, C.data);
    s.appendChild(tx(630, 218, 'forward_to', C.data, 9, 'middle', true));
    bx(s, 660, 205, 160, 50, 'loki.write', '"loki"', C.data);

    s.appendChild(tx(470, 282, 'Pfeil = Ausdruck in einem Argument, z. B. forward_to = [loki.write.loki.receiver]', C.dim, 9.5, 'middle', false, true));

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d3: Zwei Engines in einem Binary ───────────────────────────────
  function d3(cont) {
    const W = 860, H = 270;
    const s = mksvg(W, H);
    const [d, M] = mkm({ r: C.routing, b: C.ingress });
    s.appendChild(d);
    frame(s, W, H);

    grp(s, 20, 20, 380, 200, 'alloy run config.alloy', C.routing);
    bx(s, 40, 50, 340, 46, 'Default Engine', 'Alloy-Syntax, Komponenten-Graph', C.routing);
    s.appendChild(tx(210, 120, 'prometheus.* · loki.* · otelcol.* · pyroscope.*', C.dim, 9.5, 'middle', false, true));
    s.appendChild(tx(210, 140, 'beyla.ebpf · database_observability.*', C.dim, 9.5, 'middle', false, true));
    s.appendChild(tx(210, 175, 'Status: GA seit Alloy 1.0', C.txt, 10, 'middle', true));
    s.appendChild(tx(210, 195, 'UI + Live Debugging auf :12345', C.dim, 9.5, 'middle', false, true));

    grp(s, 460, 20, 380, 200, 'alloy otel --config=config.yaml', C.ingress);
    bx(s, 480, 50, 340, 46, 'OTel Engine', 'Collector-YAML ohne Übersetzung', C.ingress);
    s.appendChild(tx(650, 120, 'receivers · processors · exporters', C.dim, 9.5, 'middle', false, true));
    s.appendChild(tx(650, 140, 'Extension alloyengine (experimentell)', C.dim, 9.5, 'middle', false, true));
    s.appendChild(tx(650, 175, 'Status: Public Preview seit 1.21', C.txt, 10, 'middle', true));
    s.appendChild(tx(650, 195, 'validate · components · print-config', C.dim, 9.5, 'middle', false, true));

    ar(s, 400, 240, 460, 240, M.b, C.ingress);
    ar(s, 460, 250, 400, 250, M.r, C.routing);
    s.appendChild(tx(430, 228, 'nur übers Netz (OTLP)', C.dim, 9, 'middle', false, true));

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  // ── d4: Collector kombinieren ──────────────────────────────────────
  function d4(cont) {
    const W = 920, H = 300;
    const s = mksvg(W, H);
    const [d, M] = mkm({ r: C.routing, y: C.policy, g: C.data, p: C.security });
    s.appendChild(d);
    frame(s, W, H);

    grp(s, 20, 20, 300, 240, 'EDGE / KNOTEN', C.ingress);
    bx(s, 35, 45, 270, 52, 'Fluent Bit', 'Logs auf kleinen Knoten, Forward / OTLP', C.routing);
    bx(s, 35, 115, 270, 52, 'Vector', 'Logs umbauen mit VRL, Routing, Sampling', C.routing);
    bx(s, 35, 185, 270, 52, 'App mit OTel SDK', 'OTLP direkt', C.ingress);

    bx(s, 400, 100, 190, 90, 'Alloy Gateway', 'batch + memory_limiter', C.routing);
    [71, 141, 211].forEach(y => ar(s, 305, y, 398, 145, M.r, C.routing));
    pill(s, 352, 72, 'OTLP', C.routing, '#fff');

    bx(s, 680, 40, 210, 50, 'Mimir / Prometheus', 'remote_write / OTLP', C.policy);
    bx(s, 680, 120, 210, 50, 'Loki', '/otlp oder Push-API', C.data);
    bx(s, 680, 200, 210, 50, 'Tempo', 'OTLP', C.security);
    arp(s, 'M 590 130 H 630 V 65 H 680', M.y, C.policy);
    ar(s, 590, 145, 680, 145, M.g, C.data);
    arp(s, 'M 590 160 H 630 V 225 H 680', M.p, C.security);

    arp(s, 'M 305 128 C 450 20, 560 20, 678 135', M.g, C.data, '4 4');
    s.appendChild(tx(500, 32, 'Vector kann auch direkt nach Loki schreiben (Sink "loki")', C.dim, 9, 'middle', false, true));

    s.appendChild(tx(460, 285, 'Alle Collectoren sprechen OTLP, das Alloy-Gateway nimmt die Daten an und verteilt sie', C.dim, 9.5, 'middle', false, true));

    cont.innerHTML = '';
    cont.appendChild(s);
  }

  document.addEventListener('DOMContentLoaded', function () {
    [['diag-1', d1], ['diag-2', d2], ['diag-3', d3], ['diag-4', d4]]
      .forEach(([id, fn]) => { const e = document.getElementById(id); if (e) fn(e); });
  });
})();
