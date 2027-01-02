// Zustandsmaschine nach RFC 9293, Abbildung 5, mit durchklickbaren Abläufen für Client und Server.
(function () {
  'use strict';
  const { mksvg, el, mkm, rr, tx, frame } = window.DiagramKit;
  const CLIENT = '#3b82f6', SERVER = '#d97706', IDLE = '#3b4160', MUTED = '#a3adbd';
  const W = 900, H = 640, NW = 132, NH = 38;

  const NODES = {
    CLOSED: [450, 40], LISTEN: [450, 135], 'SYN-RECEIVED': [170, 215], 'SYN-SENT': [730, 215],
    ESTABLISHED: [450, 300], 'FIN-WAIT-1': [170, 390], 'CLOSE-WAIT': [730, 390],
    'FIN-WAIT-2': [170, 520], CLOSING: [450, 470], 'LAST-ACK': [730, 520], 'TIME-WAIT': [450, 590],
  };
  // id: [Pfad, Beschriftung, x, y, Textanker]
  const EDGES = {
    passiv: ['M 450 59 V 114', 'listen()', 458, 88, 'start'],
    aktiv: ['M 516 40 H 730 V 194', 'connect() / SYN senden', 738, 110, 'start'],
    synrein: ['M 384 142 L 200 194', 'SYN empfangen /', 262, 142, 'end', 'SYN,ACK senden'],
    simopen: ['M 664 215 H 238', 'SYN empfangen / SYN,ACK senden', 450, 203, 'middle'],
    ackrein: ['M 236 228 L 382 288', 'ACK empfangen', 300, 274, 'end'],
    synack: ['M 664 228 L 518 288', 'SYN,ACK empfangen /', 602, 268, 'start', 'ACK senden'],
    close1: ['M 384 312 L 238 378', 'close() / FIN senden', 290, 338, 'end'],
    closesr: ['M 170 234 V 369', 'close() / FIN', 162, 300, 'end'],
    finrein: ['M 516 312 L 662 378', 'FIN empfangen /', 612, 332, 'start', 'ACK senden'],
    ackfin: ['M 170 409 V 499', 'ACK für FIN', 162, 455, 'end'],
    beide: ['M 236 400 L 382 458', 'FIN empfangen /', 322, 412, 'start', 'ACK senden'],
    finack: ['M 196 409 C 226 490 290 560 382 580', 'FIN,ACK', 262, 508, 'start'],
    close2: ['M 730 409 V 499', 'close() / FIN senden', 722, 455, 'end'],
    closing: ['M 450 489 V 569', 'ACK für FIN', 458, 530, 'start'],
    fin2: ['M 170 539 V 596 H 382', 'FIN empfangen / ACK senden', 180, 612, 'start'],
    lastack: ['M 796 520 H 870 V 24 H 518', 'ACK für FIN', 862, 440, 'end'],
    ende: ['M 516 590 H 886 V 10 H 450 V 19', 'nach 2 × MSL', 530, 606, 'start'],
  };

  const S = (c, s, seg, text, ...edges) => ({ c, s, seg, text, edges });
  const OPEN = [
    S('CLOSED', 'LISTEN', 'Server: listen()', 'Der Server wartet auf Port 443. Der Client hat noch keine Verbindung.', 'passiv'),
    S('SYN-SENT', 'LISTEN', 'Client → Server: SYN, seq=1000', 'Der Client ruft connect() auf und nennt seine Startnummer. Bleibt die Antwort aus, wiederholt Linux das SYN nach etwa einer Sekunde.', 'aktiv'),
    S('SYN-SENT', 'SYN-RECEIVED', 'Server → Client: SYN,ACK, seq=5000, ack=1001', 'Der Server bestätigt die Nummer des Clients und nennt seine eigene. Beide kündigen dabei auch MSS und Window Scaling an.', 'synrein'),
    S('ESTABLISHED', 'SYN-RECEIVED', 'Client → Server: ACK, ack=5001', 'Der Client ist fertig und darf mit diesem Paket schon Daten schicken. Ein Umlauf ist vergangen.', 'synack'),
    S('ESTABLISHED', 'ESTABLISHED', 'Daten und ACKs in beide Richtungen', 'Ab hier bleibt der Zustand gleich, egal wie viel übertragen wird. Wie schnell gesendet wird, regelt allein die Staukontrolle.', 'ackrein'),
  ];
  const FIN1 = S('FIN-WAIT-1', 'ESTABLISHED', 'Client → Server: FIN, seq=2000', 'Der Client ruft close() auf. Er sendet keine Daten mehr, kann aber noch welche empfangen.', 'close1');
  const HALF = S('FIN-WAIT-2', 'CLOSE-WAIT', 'Server → Client: ACK, ack=2001', 'Der Kernel des Servers bestätigt das FIN von selbst. Jetzt ist die Anwendung auf dem Server am Zug.', 'finrein', 'ackfin');

  const FLOWS = {
    normal: { name: 'Normaler Ablauf', steps: [...OPEN, FIN1, HALF,
      S('FIN-WAIT-2', 'LAST-ACK', 'Server → Client: FIN, seq=7000', 'Die Anwendung auf dem Server ruft ebenfalls close() auf.', 'close2'),
      S('TIME-WAIT', 'CLOSED', 'Client → Server: ACK, ack=7001', 'Der Server ist fertig. Der Client wartet noch, falls sein letztes ACK verloren ging und das FIN erneut eintrifft. TIME-WAIT liegt immer auf der Seite, die zuerst geschlossen hat.', 'fin2', 'lastack'),
      S('CLOSED', 'CLOSED', 'Wartezeit abgelaufen', 'RFC 9293 verlangt zweimal die maximale Lebensdauer eines Segments. Linux wartet fest 60 Sekunden.', 'ende')] },
    leak: { name: 'Server vergisst close()', steps: [...OPEN, FIN1, HALF,
      S('CLOSED', 'CLOSE-WAIT', 'Client gibt auf', 'Die Anwendung auf dem Server schließt den Socket nicht. Der Client wartet nach close() 60 Sekunden (tcp_fin_timeout) und verwirft die Verbindung. Der Server behält CLOSE-WAIT, bis der Prozess schließt oder endet. Viele Sockets in CLOSE-WAIT deuten deshalb auf einen Fehler in der lokalen Anwendung hin.')] },
    beide: { name: 'Beide schließen gleichzeitig', steps: [...OPEN,
      S('FIN-WAIT-1', 'FIN-WAIT-1', 'FIN in beide Richtungen', 'Beide Seiten rufen close() auf, bevor das FIN der Gegenseite ankommt.', 'close1'),
      S('CLOSING', 'CLOSING', 'ACK in beide Richtungen', 'Jede Seite bekommt ein FIN, obwohl ihr eigenes noch nicht bestätigt ist.', 'beide'),
      S('TIME-WAIT', 'TIME-WAIT', 'ACKs kommen an', 'In diesem Fall warten beide Seiten in TIME-WAIT.', 'closing'),
      S('CLOSED', 'CLOSED', 'Wartezeit abgelaufen', 'Beide Seiten geben die Verbindung frei.', 'ende')] },
    rst: { name: 'Port geschlossen', steps: [
      S('CLOSED', 'CLOSED', 'Kein Dienst auf dem Port', 'Auf dem Zielport lauscht kein Prozess.'),
      S('SYN-SENT', 'CLOSED', 'Client → Server: SYN, seq=1000', 'Der Client versucht trotzdem eine Verbindung.', 'aktiv'),
      S('CLOSED', 'CLOSED', 'Server → Client: RST,ACK', 'Der Kernel des Servers lehnt sofort ab, und connect() meldet „Connection refused“. Verwirft eine Firewall das SYN ohne Antwort, bleibt der Client dagegen in SYN-SENT, bis seine Versuche aufgebraucht sind.')] },
  };

  const host = document.getElementById('fsm'), now = document.getElementById('fsm-now');
  const pos = document.getElementById('fsm-pos'), choice = document.getElementById('fsm-flow');
  const back = document.getElementById('fsm-back'), next = document.getElementById('fsm-next');
  let flow = 'normal', step = 0;

  function draw(st) {
    const s = mksvg(W, H), [defs, M] = mkm({ idle: '#5b6385', on: '#f1f5f9' });
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', `TCP-Zustandsmaschine. Client: ${st.c}, Server: ${st.s}`);
    s.appendChild(defs); frame(s, W, H);
    for (const [id, [d, label, x, y, anchor, label2]] of Object.entries(EDGES)) {
      const on = st.edges.includes(id);
      s.appendChild(el('path', { d, fill: 'none', stroke: on ? '#f1f5f9' : IDLE, 'stroke-width': on ? 2.5 : 1.3, 'marker-end': `url(#${on ? M.on : M.idle})` }));
      [label, label2].forEach((t, i) => t && s.appendChild(tx(x, y + i * 14, t, on ? '#f1f5f9' : MUTED, 11, anchor, on)));
    }
    for (const [name, [x, y]] of Object.entries(NODES)) {
      const c = st.c === name, v = st.s === name, color = c ? CLIENT : v ? SERVER : IDLE;
      s.appendChild(rr(x - NW / 2, y - NH / 2, NW, NH, c || v ? color : '#15151f', color, 8, 1.5));
      if (c && v) s.appendChild(el('path', { d: `M ${x} ${y - NH / 2} h ${NW / 2 - 8} q 8 0 8 8 v ${NH - 16} q 0 8 -8 8 h ${8 - NW / 2} z`, fill: SERVER }));
      const t = tx(x, y, name, c || v ? '#fff' : '#cbd5e1', 12, 'middle', true);
      if (c || v) { t.setAttribute('stroke', 'rgba(0,0,0,.55)'); t.setAttribute('stroke-width', 3); t.setAttribute('paint-order', 'stroke'); }
      s.appendChild(t);
    }
    host.replaceChildren(s);
  }

  function show() {
    const steps = FLOWS[flow].steps, st = steps[step];
    draw(st);
    now.innerHTML = `<div class="peers"><span><i style="background:${CLIENT}"></i>Client: <strong>${st.c}</strong></span>` +
      `<span><i style="background:${SERVER}"></i>Server: <strong>${st.s}</strong></span></div><div class="seg">${st.seg}</div><p>${st.text}</p>`;
    pos.textContent = `Schritt ${step + 1} von ${steps.length}`;
    back.disabled = step === 0; next.disabled = step === steps.length - 1;
  }

  choice.innerHTML = Object.entries(FLOWS).map(([k, f]) =>
    `<label><input type="radio" name="flow" value="${k}"${k === flow ? ' checked' : ''}><span>${f.name}</span></label>`).join('');
  choice.addEventListener('change', e => { flow = e.target.value; step = 0; show(); });
  back.addEventListener('click', () => { step--; show(); });
  next.addEventListener('click', () => { step++; show(); });
  show();
})();
