// Ereignisgesteuerte Simulation auf Paketebene: N Uploads und ein Videocall teilen sich einen Uplink.
// Vereinfacht gegenüber echten Stacks: der Rückweg ist frei, jeder Empfänger bestätigt jedes Paket sofort,
// Wiederholungen zählen als neue Pakete, und der Call passt seine Bitrate nicht an.
(function (root) {
  'use strict';

  const MTU = 1500, CALL_BYTES = 1200, CALL_BPS = 1.5e6;
  const START = 3, STOP = 25, END = 30;
  const TARGET = 0.005, INTERVAL = 0.1, QUANTUM = 1514;
  const SHAPER = 0.95;

  // ── Ereignisliste (binärer Heap, bei Gleichstand nach Reihenfolge) ──
  class Events {
    constructor() { this.h = []; this.n = 0; }
    push(t, fn, arg) {
      const h = this.h, e = { t, n: this.n++, fn, arg };
      let i = h.length;
      h.push(e);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (!before(e, h[p])) break;
        h[i] = h[p]; i = p;
      }
      h[i] = e;
    }
    pop() {
      const h = this.h, top = h[0], e = h.pop();
      if (h.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= h.length) break;
          if (c + 1 < h.length && before(h[c + 1], h[c])) c++;
          if (!before(h[c], e)) break;
          h[i] = h[c]; i = c;
        }
        h[i] = e;
      }
      return top;
    }
  }
  const before = (a, b) => a.t < b.t || (a.t === b.t && a.n < b.n);

  // Schlange mit schnellem Entnehmen vorn
  class Fifo {
    constructor() { this.a = []; this.i = 0; this.bytes = 0; }
    get length() { return this.a.length - this.i; }
    push(p) { this.a.push(p); this.bytes += p.size; }
    shift() {
      if (!this.length) return null;
      const p = this.a[this.i++];
      this.bytes -= p.size;
      if (this.i > 1024 && this.i * 2 > this.a.length) { this.a = this.a.slice(this.i); this.i = 0; }
      return p;
    }
  }

  // ── Warteschlangen ──
  class FifoQueue {
    constructor(limit, drop) { this.q = new Fifo(); this.limit = limit; this.drop = drop; }
    enqueue(p, t) {
      if (this.q.bytes + p.size > this.limit) { this.drop(p); return; }
      p.in = t; this.q.push(p);
    }
    dequeue() { return this.q.shift(); }
  }

  // CoDel nach RFC 8289, eine Instanz je Flow
  class Codel {
    constructor(drop) { this.q = new Fifo(); this.drop = drop; this.first = 0; this.next = 0; this.count = 0; this.last = 0; this.dropping = false; }
    take(t) {
      const p = this.q.shift();
      let ok = false;
      if (!p) { this.first = 0; return { p, ok }; }
      if (t - p.in < TARGET || this.q.bytes <= MTU) this.first = 0;
      else if (this.first === 0) this.first = t + INTERVAL;
      else if (t >= this.first) ok = true;
      return { p, ok };
    }
    law(t) { return t + INTERVAL / Math.sqrt(this.count); }
    dequeue(t) {
      let r = this.take(t);
      if (this.dropping) {
        if (!r.ok) this.dropping = false;
        while (this.dropping && t >= this.next) {
          this.drop(r.p); this.count++;
          r = this.take(t);
          if (!r.ok) this.dropping = false; else this.next = this.law(this.next);
        }
      } else if (r.ok) {
        this.drop(r.p);
        r = this.take(t);
        this.dropping = true;
        const delta = this.count - this.last;
        this.count = delta > 1 && t - this.next < 16 * INTERVAL ? delta : 1;
        this.next = this.law(t); this.last = this.count;
      }
      return r.p;
    }
  }

  // Flow Queueing nach RFC 8290. perHost: CAKE teilt das Quantum durch die Zahl der Flows desselben Hosts.
  class FqCodel {
    constructor(limit, drop, perHost) { this.flows = new Map(); this.fresh = []; this.old = []; this.limit = limit; this.bytes = 0; this.drop = drop; this.perHost = perHost; this.busy = new Map(); }
    active(f, n) { this.busy.set(f.host, (this.busy.get(f.host) || 0) + n); }
    quantum(f) {
      return this.perHost ? QUANTUM / this.busy.get(f.host) : QUANTUM;
    }
    enqueue(p, t) {
      let f = this.flows.get(p.flow.id);
      if (!f) {
        f = { codel: new Codel(x => { this.bytes -= x.size; this.drop(x); }), deficit: 0, list: null, host: p.flow.host };
        this.flows.set(p.flow.id, f);
      }
      p.in = t; f.codel.q.push(p); this.bytes += p.size;
      if (!f.list) { f.list = 'fresh'; this.fresh.push(f); this.active(f, 1); f.deficit = this.quantum(f); }
      if (this.bytes > this.limit) {
        let fat = f;
        for (const g of this.flows.values()) if (g.codel.q.bytes > fat.codel.q.bytes) fat = g;
        const x = fat.codel.q.shift();
        this.bytes -= x.size; this.drop(x);
      }
    }
    dequeue(t) {
      for (;;) {
        const fromFresh = this.fresh.length > 0, list = fromFresh ? this.fresh : this.old;
        if (!list.length) return null;
        const f = list[0];
        if (f.deficit <= 0) {
          f.deficit += this.quantum(f);
          list.shift(); f.list = 'old'; this.old.push(f);
          continue;
        }
        const p = f.codel.dequeue(t);
        if (!p) {
          list.shift();
          if (fromFresh) { f.list = 'old'; this.old.push(f); } else { f.list = null; this.active(f, -1); }
          continue;
        }
        this.bytes -= p.size; f.deficit -= p.size;
        return p;
      }
    }
  }

  // ── Staukontrollen: onAck, onLoss (einmal je Umlauf), onTimeout ──
  class Reno {
    constructor() { this.cwnd = 10; this.ssthresh = Infinity; this.round = 0; this.roundMin = Infinity; }
    hystart(a) {
      if (a.newRound) { this.lastMin = this.roundMin; this.roundMin = Infinity; }
      this.roundMin = Math.min(this.roundMin, a.rtt);
      const slack = Math.min(0.016, Math.max(0.004, a.minRtt / 8));
      if (this.cwnd >= 16 && this.roundMin > a.minRtt + slack) this.ssthresh = this.cwnd;
    }
    onAck(a) {
      if (!a.limited) return;
      if (this.cwnd < this.ssthresh) { this.cwnd++; this.hystart(a); }
      else this.cwnd += 1 / this.cwnd;
    }
    onLoss() { this.ssthresh = this.cwnd = Math.max(2, this.cwnd / 2); }
    onTimeout() { this.ssthresh = Math.max(2, this.cwnd / 2); this.cwnd = 1; }
  }

  class Cubic extends Reno {
    constructor() { super(); this.wmax = 0; this.epoch = 0; }
    onAck(a) {
      if (!a.limited) return;
      if (this.cwnd < this.ssthresh) { this.cwnd++; this.hystart(a); return; }
      if (!this.epoch) {
        this.epoch = a.t; this.est = this.cwnd;
        if (this.cwnd >= this.wmax) { this.k = 0; this.origin = this.cwnd; }
        else { this.k = Math.cbrt((this.wmax - this.cwnd) / 0.4); this.origin = this.wmax; }
      }
      const target = this.origin + 0.4 * (a.t - this.epoch + a.rtt - this.k) ** 3;
      this.est += (this.est < this.wmax ? 3 * 0.3 / 1.7 : 1) / this.cwnd;
      if (target > this.cwnd) this.cwnd += Math.min(0.5, (target - this.cwnd) / this.cwnd);
      if (this.est > this.cwnd) this.cwnd = this.est;
    }
    reduce() {
      this.epoch = 0;
      this.wmax = this.cwnd < this.wmax ? this.cwnd * 0.85 : this.cwnd; // Fast Convergence
      this.ssthresh = Math.max(2, this.cwnd * 0.7);
    }
    onLoss() { this.reduce(); this.cwnd = this.ssthresh; }
    onTimeout() { this.reduce(); this.cwnd = 1; }
  }

  // BBRv1 wie in Linux: Startup, Drain, ProbeBW, ProbeRTT. Paketverlust ändert das Modell nicht.
  const CYCLE = [1.25, 0.75, 1, 1, 1, 1, 1, 1];
  class Bbr {
    constructor(id) {
      this.cwnd = 10; this.state = 'startup'; this.gain = 2.885; this.cwndGain = 2.885; this.samples = []; this.bw = 0;
      this.rounds = 0; this.full = 0; this.fullCount = 0; this.minRtt = Infinity; this.stamp = 0; this.phase = 2 + id % 6;
      this.rate = 0;
    }
    bdp() { return this.bw * this.minRtt; }
    probeBw(t) { this.state = 'probe'; this.cwndGain = 2; this.cycleAt = t; this.gain = CYCLE[this.phase]; }
    onAck(a) {
      if (a.newRound) this.rounds++;
      const s = this.samples;
      while (s.length && s[s.length - 1].bw <= a.bw) s.pop();
      s.push({ r: this.rounds, bw: a.bw });
      while (s[0].r < this.rounds - 10) s.shift();
      this.bw = s[0].bw;

      const expired = a.t > this.stamp + 10;
      if (a.rtt <= this.minRtt || expired) { this.minRtt = a.rtt; this.stamp = a.t; }

      if (this.state === 'startup' && a.newRound) {
        if (this.bw >= this.full * 1.25) { this.full = this.bw; this.fullCount = 0; }
        else if (++this.fullCount >= 3) { this.state = 'drain'; this.gain = 1 / 2.885; }
      }
      if (this.state === 'drain' && a.inflight <= this.bdp()) this.probeBw(a.t);
      if (this.state === 'probe') {
        const due = a.t - this.cycleAt > this.minRtt;
        const next = this.gain > 1 ? due && a.inflight >= 1.25 * this.bdp()
          : this.gain < 1 ? due || a.inflight <= this.bdp() : due;
        if (next || (this.gain > 1 && due && a.lost)) {
          this.phase = (this.phase + 1) % 8; this.cycleAt = a.t; this.gain = CYCLE[this.phase];
        }
      }
      if (expired && this.state !== 'rtt') { this.state = 'rtt'; this.gain = 1; this.done = 0; }
      if (this.state === 'rtt') {
        if (!this.done && a.inflight <= 4) this.done = a.t + 0.2;
        if (this.done && a.t > this.done) { this.stamp = a.t; this.phase = 2; this.probeBw(a.t); }
      }
      this.rate = this.gain * this.bw;
      const goal = Math.max(4, this.cwndGain * this.bdp());
      if (this.state === 'rtt') this.cwnd = Math.min(this.cwnd, 4);
      else if (this.state === 'startup') { if (this.cwnd < goal) this.cwnd++; }
      else this.cwnd = Math.min(this.cwnd + 1, goal);
    }
    onLoss() {}
    onTimeout() { this.cwnd = 4; }
  }
  const CC = { reno: Reno, cubic: Cubic, bbr: Bbr };

  // ── TCP-Sender mit unbegrenzt vielen Daten ──
  class Upload {
    constructor(id, cc, sim) {
      this.id = id; this.host = 'pc'; this.cc = new CC[cc](id); this.sim = sim;
      this.seq = 0; this.out = new Map(); this.delivered = 0; this.acked = 0;
      this.minRtt = Infinity; this.srtt = 0; this.rttvar = 0; this.roundEnd = 0; this.recover = -1; this.nextSend = 0;
      this.timer = false; this.lastAck = 0; this.lost = false; this.backoff = 1;
    }
    send(t) {
      if (t >= STOP) return;
      while (this.out.size < Math.floor(this.cc.cwnd)) {
        if (this.cc.rate) {
          if (t < this.nextSend - 1e-9) {
            if (!this.timer) { this.timer = true; this.sim.at(this.nextSend, x => { this.timer = false; this.send(x); }); }
            return;
          }
          this.nextSend = Math.max(t, this.nextSend) + 1 / this.cc.rate;
        }
        const p = { flow: this, size: MTU, seq: this.seq++, sent: t, delivered: this.delivered, in: 0 };
        this.out.set(p.seq, p);
        if (this.out.size === 1) this.lastAck = t;
        this.sim.enqueue(p, t);
      }
    }
    arrive(p, t) { this.sim.at(t + this.sim.rtt / 2, x => this.ack(p, x)); }
    ack(p, t) {
      if (!this.out.delete(p.seq)) return;
      const limited = this.out.size + 1 >= Math.floor(this.cc.cwnd) - 1;
      const rtt = t - p.sent;
      this.delivered++; this.lastAck = t; this.backoff = 1;
      this.minRtt = Math.min(this.minRtt, rtt);
      if (!this.srtt) { this.srtt = rtt; this.rttvar = rtt / 2; }
      else { this.rttvar += (Math.abs(this.srtt - rtt) - this.rttvar) / 4; this.srtt += (rtt - this.srtt) / 8; }
      const newRound = p.seq >= this.roundEnd;
      if (newRound) { this.roundEnd = this.seq; this.lost = false; }
      // Innerhalb eines Flows überholt kein Paket: was vor p gesendet wurde und fehlt, ist verloren.
      let loss = -1;
      for (const s of this.out.keys()) { if (s >= p.seq) break; loss = s; this.out.delete(s); }
      if (loss >= 0) {
        this.lost = true;
        if (loss > this.recover) { this.recover = this.seq; this.cc.onLoss(); }
      }
      this.cc.onAck({ t, rtt, minRtt: this.minRtt, newRound, limited, inflight: this.out.size, lost: this.lost,
        bw: (this.delivered - p.delivered) / rtt });
      this.send(t);
    }
    watchdog(t) {
      const rto = Math.max(0.2, this.srtt ? this.srtt + Math.max(0.001, 4 * this.rttvar) : 1) * this.backoff;
      if (this.out.size && t - this.lastAck > rto) {
        this.out.clear(); this.cc.onTimeout(); this.recover = this.seq; this.lastAck = t; this.backoff *= 2; this.send(t);
      }
    }
  }

  function simulate(opt) {
    const rtt = opt.rtt / 1000, line = opt.mbit * 1e6 / 8;
    const limit = opt.buffer * 1000, shaped = opt.qdisc === 'fq_codel' || opt.qdisc === 'cake';
    const rate = shaped ? line * SHAPER : line;
    const ev = new Events();
    let busy = false, dropped = 0, callLost = 0, callSent = 0, sentBytes = 0;
    const delay = [], cwnd = [];

    const drop = p => { if (p.flow === call) { if (p.sent >= START && p.sent < STOP) callLost++; } else dropped++; };
    // Ohne Shaper staut es sich im Modem. Ein fq_codel davor bleibt leer, deshalb rechnet „unshaped“ wie „fifo“.
    const q = shaped ? new FqCodel(32e6, drop, opt.qdisc === 'cake') : new FifoQueue(limit, drop);
    const sim = { rtt, at: (t, fn, arg) => ev.push(t, fn, arg), enqueue(p, t) { q.enqueue(p, t); if (!busy) serve(t); } };
    const call = { id: 'call', host: 'laptop', arrive(p, t) { delay.push([p.sent, (t - p.sent) * 1000]); } };
    const ups = Array.from({ length: opt.flows }, (_, i) => new Upload(i, opt.cc, sim));

    function serve(t) {
      const p = q.dequeue(t);
      busy = !!p;
      if (p) ev.push(t + p.size / rate, done, p);
    }
    function done(t, p) {
      if (p.flow !== call && t >= START && t < STOP) sentBytes += p.size;
      ev.push(t + rtt / 2, x => p.flow.arrive(p, x));
      serve(t);
    }
    const gap = CALL_BYTES * 8 / CALL_BPS;
    const talk = t => {
      if (t >= START && t < STOP) callSent++;
      sim.enqueue({ flow: call, size: CALL_BYTES, sent: t, in: 0 }, t);
      if (t + gap < END) ev.push(t + gap, talk);
    };
    ev.push(0, talk);
    ups.forEach((u, i) => ev.push(START + i * 0.02, x => u.send(x)));
    const tick = t => {
      if (t >= START && t < STOP) { cwnd.push([t, ups[0].cc.cwnd]); for (const u of ups) u.watchdog(t); }
      if (t + 0.02 < END) ev.push(t + 0.02, tick);
    };
    ev.push(0, tick);

    while (ev.h.length) {
      const e = ev.pop();
      if (e.t > END + 5) break;
      e.fn(e.t, e.arg);
    }

    const load = delay.filter(d => d[0] >= START && d[0] < STOP).map(d => d[1]).sort((a, b) => a - b);
    const pick = f => load.length ? load[Math.min(load.length - 1, Math.floor(load.length * f))] : Infinity;
    return {
      delay, cwnd, dropped,
      median: pick(0.5), p95: pick(0.95),
      callLoss: callSent ? callLost / callSent : 0,
      upload: sentBytes * 8 / (STOP - START) / 1e6,
      bdp: line * rtt / MTU,
    };
  }

  root.TcpSim = { simulate, START, STOP, END };
  if (typeof module !== 'undefined') module.exports = root.TcpSim;
})(typeof window !== 'undefined' ? window : globalThis);
