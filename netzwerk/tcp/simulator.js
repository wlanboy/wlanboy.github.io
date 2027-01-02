// Bedienung und Diagramme des Simulators. Die Rechnung steht in simulation.js.
(function () {
  'use strict';
  const { simulate, START, STOP, END } = window.TcpSim;
  const $ = id => document.getElementById(id);
  const RANGES = {
    mbit: { v: [5, 10, 20, 40, 100], f: x => `${x} Mbit/s` },
    rtt: { v: [10, 25, 50, 100], f: x => `${x} ms` },
    buffer: { v: [32, 64, 125, 250, 500, 1000, 2000], f: x => `${x} kB` },
    flows: { v: [1, 2, 4, 8, 16, 32], f: x => String(x) },
  };
  const QDISC = { fifo: 'FIFO im Modem', unshaped: 'fq_codel ohne Shaper', fq_codel: 'fq_codel mit Shaper', cake: 'CAKE mit Shaper' };
  const CC = { reno: 'Reno', cubic: 'CUBIC', bbr: 'BBRv1' };
  const num = (x, d = 0) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const ms = x => Number.isFinite(x) ? `${num(x)} ms` : 'keine Pakete';

  function options() {
    const o = {};
    for (const k in RANGES) o[k] = RANGES[k].v[$(`s-${k}`).value];
    o.cc = document.querySelector('input[name=cc]:checked').value;
    o.qdisc = document.querySelector('input[name=qdisc]:checked').value;
    return o;
  }

  // Videocalls vertragen nur wenig Verlust, deshalb zählt neben der Verzögerung auch er.
  function rate(r) {
    if (r.callLoss > 0.1 || r.p95 > 400) return 'bad';
    return r.callLoss > 0.02 || r.p95 > 150 ? 'warn' : 'ok';
  }
  const WORD = { ok: 'gut', warn: 'gestört', bad: 'unbrauchbar' };
  const BADGE = { ok: 'b-server', warn: 'b-disk', bad: 'b-risk' };

  // Je 100 ms das Maximum, damit kurze Spitzen sichtbar bleiben
  function bucket(points) {
    const out = new Map();
    for (const [t, v] of points) {
      if (t > END) continue;
      const k = Math.floor(t * 10);
      if (!out.has(k) || v > out.get(k)) out.set(k, v);
    }
    return [...out].map(([k, v]) => [k / 10, v]);
  }
  function niceMax(v) {
    const e = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 4, 5, 8, 10].map(f => f * e).find(x => x >= v);
  }

  function chart(id, points, { color, unit, ref, refLabel }) {
    const box = $(id), W = Math.max(280, box.clientWidth), H = W < 600 ? 200 : 250, L = 42, R = 14, T = 22, B = 30;
    const max = niceMax(Math.max(ref * 1.2, ...points.map(p => p[1])) * 1.02);
    const X = t => L + t / END * (W - L - R), Y = v => H - B - v / max * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${box.previousElementSibling.textContent}">`;
    s += `<rect x="${X(START)}" y="${T}" width="${X(STOP) - X(START)}" height="${H - T - B}" fill="rgba(255,255,255,.035)"/>`;
    s += `<text x="${X(START) + 6}" y="${T - 7}">Upload läuft</text>`;
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4;
      s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)"/>` +
        `<text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${num(v, max < 4 ? 1 : 0)}</text>`;
    }
    for (let t = 0; t <= END; t += W < 600 ? 10 : 5) s += `<text x="${X(t)}" y="${H - 9}" text-anchor="${t === END ? 'end' : 'middle'}">${t} s</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${Y(ref)}" y2="${Y(ref)}" stroke="#a3adbd" stroke-dasharray="6 5"/>` +
      `<text x="${W - R - 4}" y="${Y(ref) - 6}" text-anchor="end">${refLabel}</text>`;
    s += `<path fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" d="M${points.map(p => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('L')}"/>`;
    s += `<g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="#cbd5e1"/><circle r="5" fill="${color}" stroke="#0b0b12" stroke-width="2"/></g></svg><div class="tip" hidden></div>`;
    box.innerHTML = s;
    const svg = box.firstChild, cross = svg.querySelector('.cross'), tip = box.lastChild;
    svg.addEventListener('pointermove', e => {
      const r = svg.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * END;
      const p = points.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a);
      cross.setAttribute('visibility', 'visible');
      cross.firstChild.setAttribute('x1', X(p[0])); cross.firstChild.setAttribute('x2', X(p[0]));
      cross.lastChild.setAttribute('cx', X(p[0])); cross.lastChild.setAttribute('cy', Y(p[1]));
      tip.hidden = false; tip.textContent = `${num(p[0], 1)} s: ${num(p[1], p[1] < 10 ? 1 : 0)} ${unit}`;
      const left = X(p[0]) / W * r.width;
      tip.style.left = `${left > r.width / 2 ? left - tip.offsetWidth - 4 : left + 24}px`;
    });
    svg.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; });
  }

  function verdict(o, r) {
    const grade = rate(r);
    if (r.callLoss > 0.1) return [grade, `Der Call verliert ${num(r.callLoss * 100)} % seiner Pakete. ${o.qdisc === 'fq_codel'
      ? 'fq_codel teilt den Uplink gleichmäßig auf alle Flows auf, und der Anteil des Calls ist kleiner als die 1,5 Mbit/s, die er braucht.'
      : 'Sein Anteil am Uplink reicht nicht für 1,5 Mbit/s, oder die Uploads halten den Puffer voll.'}`];
    if (grade === 'bad') return [grade, 'Die Gesprächspartner fallen sich ständig ins Wort. Der Puffer ist voll, obwohl die Leitung selbst schnell genug ist.'];
    if (grade === 'warn') return [grade, 'Der Call läuft, aber mit hörbarer Verzögerung oder Aussetzern.'];
    return [grade, 'Der Call merkt fast nichts vom Upload.'];
  }

  function run() {
    const o = options(), r = simulate(o);
    for (const k in RANGES) $(`o-${k}`).textContent = RANGES[k].f(o[k]);
    const [grade, text] = verdict(o, r);
    $('verdict').className = `verdict ${grade}`;
    $('verdict').innerHTML = `<strong>Call ${WORD[grade]}.</strong> ${text}`;
    const maxWait = o.buffer * 8 / o.mbit;
    $('tiles').innerHTML = [
      [ms(r.median), 'Verzögerung des Calls, Median'],
      [ms(r.p95), 'Verzögerung, 95. Perzentil'],
      [`${num(r.callLoss * 100, 1)} %`, 'verlorene Call-Pakete'],
      [`${num(r.upload, 1)} Mbit/s`, 'Durchsatz aller Uploads'],
      [`${num(maxWait)} ms`, 'Wartezeit bei vollem Modempuffer'],
    ].map(([a, b]) => `<div class="tile"><b>${a}</b><small>${b}</small></div>`).join('');
    chart('c-delay', bucket(r.delay), { color: '#3b82f6', unit: 'ms', ref: 150, refLabel: '150 ms (ITU-T G.114)' });
    chart('c-cwnd', bucket(r.cwnd), { color: '#a855f7', unit: 'Pakete', ref: r.bdp, refLabel: `BDP der Leitung: ${num(r.bdp)} Pakete` });
  }

  function compare() {
    const o = options();
    $('cmp').innerHTML = '<div class="table-wrap narrow"><table><thead><tr><th>Queue am Engpass</th>' +
      Object.values(CC).map(n => `<th>${n}</th>`).join('') + '</tr></thead><tbody>' +
      Object.entries(QDISC).filter(([q]) => q !== 'unshaped').map(([q, name]) => `<tr><td>${name}</td>` + Object.keys(CC).map(cc => {
        const r = simulate({ ...o, qdisc: q, cc }), g = rate(r);
        return `<td><span class="badge ${BADGE[g]}">${WORD[g]}</span> ${ms(r.median)}, Verlust ${num(r.callLoss * 100, 1)} %<br>Upload ${num(r.upload, 1)} Mbit/s</td>`;
      }).join('') + '</tr>').join('') + '</tbody></table></div>' +
      `<p class="callout">Simuliert mit ${RANGES.flows.f(o.flows)} ${o.flows === 1 ? 'Upload' : 'Uploads'}, ${RANGES.mbit.f(o.mbit)}, ${RANGES.rtt.f(o.rtt)} Grundlaufzeit und ${RANGES.buffer.f(o.buffer)} Puffer. Die Verzögerung ist der Median in eine Richtung.</p>`;
  }

  let timer, width = innerWidth;
  $('sim').addEventListener('input', () => {
    for (const k in RANGES) $(`o-${k}`).textContent = RANGES[k].f(RANGES[k].v[$(`s-${k}`).value]);
    $('cmp').replaceChildren();
    clearTimeout(timer); timer = setTimeout(run, 120);
  });
  $('b-cmp').addEventListener('click', compare);
  addEventListener('resize', () => {
    if (innerWidth === width) return;
    width = innerWidth; clearTimeout(timer); timer = setTimeout(run, 200);
  });
  run();
})();
