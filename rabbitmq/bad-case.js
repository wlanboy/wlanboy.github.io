/* ============================================================
   RabbitMQ — Fan-out-Kosten-Visualisierung
   Vanilla JS, keine Frameworks.
   Zwei klickbare Diagramme mit Schritt-für-Schritt-Animation.
   ============================================================ */
(function () {
  "use strict";

  /* Replikationsfaktor einer Quorum Queue (Standard: 3) */
  const RF = 3;

  function cols(prefix, exchangeTitle, exchangeSub, queueSubs) {
    return {
      layout: "cols",
      cols: {
        producers: [
          { id: prefix + "-p1", cls: "is-producer", title: "Service A", sub: "Producer" },
          { id: prefix + "-p2", cls: "is-producer", title: "Service B", sub: "Producer" },
          { id: prefix + "-p3", cls: "is-producer", title: "Service C", sub: "Producer" },
        ],
        broker: [
          { id: prefix + "-x", cls: "is-broker", title: exchangeTitle, sub: exchangeSub },
        ],
        triggers: [
          { id: prefix + "-q1", cls: "is-trigger", title: "Queue 1", sub: queueSubs[0] },
          { id: prefix + "-q2", cls: "is-trigger", title: "Queue 2", sub: queueSubs[1] },
          { id: prefix + "-q3", cls: "is-trigger", title: "Queue 3..N", sub: queueSubs[2] },
        ],
        receivers: [
          { id: prefix + "-c1", cls: "is-receiver", title: "Consumer 1", sub: "Service X" },
          { id: prefix + "-c2", cls: "is-receiver", title: "Consumer 2", sub: "Service Y" },
          { id: prefix + "-c3", cls: "is-receiver", title: "Consumer 3..N", sub: "Services" },
        ],
      },
      edges: [
        { id: "e-p1x", from: prefix + "-p1", to: prefix + "-x" },
        { id: "e-p2x", from: prefix + "-p2", to: prefix + "-x" },
        { id: "e-p3x", from: prefix + "-p3", to: prefix + "-x" },
        { id: "e-xq1", from: prefix + "-x", to: prefix + "-q1" },
        { id: "e-xq2", from: prefix + "-x", to: prefix + "-q2" },
        { id: "e-xq3", from: prefix + "-x", to: prefix + "-q3" },
        { id: "e-q1c", from: prefix + "-q1", to: prefix + "-c1" },
        { id: "e-q2c", from: prefix + "-q2", to: prefix + "-c2" },
        { id: "e-q3c", from: prefix + "-q3", to: prefix + "-c3" },
      ],
    };
  }

  /* ---------- Szenario-Konfiguration ---------- */
  const NODES = {
    topic: cols("t", "Topic-Exchange", "routet nach Key", [
      "binding: order.#\nquorum",
      "binding: payment.#\nquorum",
      "binding: user.#\nquorum",
    ]),
    fanout: cols("f", "Fanout-Exchange", "ignoriert den Key", [
      "quorum · 3 Replikate",
      "quorum · 3 Replikate",
      "quorum · je 3 Replikate",
    ]),
  };

  function fmt(n) { return n.toLocaleString("de-DE"); }
  const ZERO = { published: 0, copies: 0, disk: 0, delivered: 0 };

  /* ---------- Schritt-Definitionen ----------
     Jeder Schritt ist deterministisch: counters (kumulativ),
     nodeState (kumulativ), edge-Hervorhebung, caption, plus
     die beim Vorwärtsgehen abgespielte Animation.            */

  function makeFanoutSteps(n) {
    const nF = fmt(n), dF = fmt(n * RF);
    return [
      {
        count: ZERO, dots: 0, label: "Start",
        caption: "Bereit. Ein Event von Service A geht an einen Fanout-Exchange mit " + nF + " gebundenen Queues.",
      },
      {
        count: { published: 1, copies: 0, disk: 0, delivered: 0 },
        dots: 1, label: "1 / 4 · Publizieren",
        nodes: { "f-p1": "active", "f-x": "active" },
        edges: { "e-p1x": "active" },
        caption: "<strong>Publizieren.</strong> Service A schickt 1 Nachricht an den Fanout-Exchange.",
        anim: (d) => d.fly("f-p1", "f-x", { color: "blue" }),
      },
      {
        count: { published: 1, copies: n, disk: 0, delivered: 0 },
        dots: 2, label: "2 / 4 · Routen",
        nodes: { "f-x": "active", "f-q1": "hot", "f-q2": "hot", "f-q3": "hot" },
        edges: { "e-xq1": "hot", "e-xq2": "hot", "e-xq3": "hot" },
        amp: "×" + nF,
        caption: "<strong>Routen.</strong> Der Fanout-Exchange legt in <strong>jede</strong> der " + nF + " Queues eine eigene Kopie.",
        anim: (d) => {
          d.fly("f-x", "f-q1", { color: "red", delay: 0 });
          d.fly("f-x", "f-q2", { color: "red", delay: 130 });
          d.fly("f-x", "f-q3", { color: "red", delay: 260 });
        },
      },
      {
        count: { published: 1, copies: n, disk: n * RF, delivered: 0 },
        dots: 3, label: "3 / 4 · Replizieren",
        nodes: { "f-q1": "hot", "f-q2": "hot", "f-q3": "hot" },
        edges: {},
        amp: "×" + dF,
        caption: "<strong>Replizieren.</strong> Jede Quorum Queue hat ein eigenes Raft-Log auf " + RF + " Knoten. Aus 1 Nachricht werden " + dF + " Schreibvorgänge auf Disk.",
      },
      {
        count: { published: 1, copies: n, disk: n * RF, delivered: n },
        dots: 4, label: "4 / 4 · Zustellen",
        nodes: { "f-c1": "delivered", "f-c2": "delivered", "f-c3": "delivered" },
        edges: { "e-q1c": "deliver", "e-q2c": "deliver", "e-q3c": "deliver" },
        amp: "×" + dF,
        caption: "<strong>Zustellen.</strong> Bilanz: 1 publiziert, " + nF + " Kopien, " + dF + " Disk-Writes, " + nF + " zugestellt.",
        anim: (d) => {
          d.fly("f-q1", "f-c1", { color: "green", delay: 0 });
          d.fly("f-q2", "f-c2", { color: "green", delay: 130 });
          d.fly("f-q3", "f-c3", { color: "green", delay: 260 });
        },
      },
    ];
  }

  function makeTopicSteps(n) {
    const rest = { "t-c2": "dim", "t-c3": "dim" };
    return [
      {
        count: ZERO, dots: 0, label: "Start",
        caption: "Bereit. Ein Event von Service A mit dem Key order.created geht an einen Topic-Exchange mit " + fmt(n) + " Queues.",
        nodes: { "t-p2": "dim", "t-p3": "dim" },
        edges: { "e-p2x": "dim", "e-p3x": "dim" },
      },
      {
        count: { published: 1, copies: 0, disk: 0, delivered: 0 },
        dots: 1, label: "1 / 4 · Publizieren",
        nodes: { "t-p1": "active", "t-x": "active" },
        edges: { "e-p1x": "active", "e-p2x": "dim", "e-p3x": "dim" },
        caption: "<strong>Publizieren.</strong> Service A schickt 1 Nachricht mit dem Key order.created.",
        anim: (d) => d.fly("t-p1", "t-x", { color: "blue" }),
      },
      {
        count: { published: 1, copies: 1, disk: 0, delivered: 0 },
        dots: 2, label: "2 / 4 · Routen",
        nodes: Object.assign({ "t-x": "active", "t-q1": "match", "t-q2": "discard", "t-q3": "discard" }, rest),
        edges: { "e-xq1": "active", "e-xq2": "dim", "e-xq3": "dim", "e-p2x": "dim", "e-p3x": "dim" },
        amp: "×1",
        caption: "<strong>Routen.</strong> Nur das Binding order.# passt. Queue 1 bekommt die einzige Kopie, die anderen Queues bekommen nichts.",
        anim: (d) => d.fly("t-x", "t-q1", { color: "blue" }),
      },
      {
        count: { published: 1, copies: 1, disk: RF, delivered: 0 },
        dots: 3, label: "3 / 4 · Replizieren",
        nodes: rest,
        edges: { "e-xq2": "dim", "e-xq3": "dim", "e-p2x": "dim", "e-p3x": "dim" },
        caption: "<strong>Replizieren.</strong> Queue 1 schreibt die Nachricht auf " + RF + " Knoten. Die Zahl der übrigen Queues spielt keine Rolle.",
      },
      {
        count: { published: 1, copies: 1, disk: RF, delivered: 1 },
        dots: 4, label: "4 / 4 · Zustellen",
        nodes: Object.assign({ "t-c1": "delivered" }, rest),
        edges: { "e-q1c": "deliver", "e-xq2": "dim", "e-xq3": "dim", "e-p2x": "dim", "e-p3x": "dim" },
        caption: "<strong>Zustellen.</strong> Bilanz: 1 publiziert, 1 Kopie, " + RF + " Disk-Writes, 1 zugestellt.",
        anim: (d) => d.fly("t-q1", "t-c1", { color: "green" }),
      },
    ];
  }

  const MAKERS = { topic: makeTopicSteps, fanout: makeFanoutSteps };
  const STEPS = { topic: makeTopicSteps(3), fanout: makeFanoutSteps(3) };

  const SVGNS = "http://www.w3.org/2000/svg";

  /* ---------- Diagramm-Klasse ---------- */
  class Diagram {
    constructor(root, panel, scenario) {
      this.root = root;
      this.panel = panel;
      this.scenario = scenario;
      this.cfg = NODES[scenario];
      this.steps = STEPS[scenario];
      this.stage = root.querySelector(".stage");
      this.svg = root.querySelector(".edges");
      this.tokensLayer = root.querySelector(".tokens");
      this.ampEl = root.querySelector("[data-amp]");
      this.nodeEls = {};
      this.edgeEls = {};
      this.step = 0;
      this.timers = [];
      this.accumBase = Object.assign({}, ZERO);
      this.isPlaying = false;
      this.autoPlayTimer = null;

      this.buildStage();
      this.buildEdges();
      this.bindPanel();

      // Klick ins Diagramm = weiter
      root.addEventListener("click", () => this.next());

      // Layout nach erstem Paint + bei Resize
      const relayout = () => this.positionEdges();
      if (window.ResizeObserver) {
        this.ro = new ResizeObserver(relayout);
        this.ro.observe(root);
      } else {
        window.addEventListener("resize", relayout);
      }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        this.positionEdges();
        this.applyStep(0, false);
      }));
    }

    buildStage() {
      const mk = (n) => {
        const el = document.createElement("div");
        el.className = "node " + n.cls;
        el.dataset.node = n.id;
        const sub = (n.sub || "").replace(/\n/g, "<br>");
        el.innerHTML = '<span class="n-title">' + n.title + "</span>" +
          (n.sub ? '<span class="n-sub">' + sub + "</span>" : "");
        this.nodeEls[n.id] = el;
        return el;
      };

      if (this.cfg.layout === "cols") {
        const wrap = document.createElement("div");
        wrap.className = "stage-cols";
        ["producers", "broker", "triggers", "receivers"].forEach((key) => {
          const col = document.createElement("div");
          col.className = "col col-" + key;
          this.cfg.cols[key].forEach((n) => col.appendChild(mk(n)));
          wrap.appendChild(col);
        });
        this.stage.appendChild(wrap);
      } else {
        const wrap = document.createElement("div");
        wrap.className = "stage-rows";
        this.cfg.rows.forEach((row) => row.forEach((n) => wrap.appendChild(mk(n))));
        this.stage.appendChild(wrap);
      }
    }

    buildEdges() {
      this.cfg.edges.forEach((e) => {
        const path = document.createElementNS(SVGNS, "path");
        path.setAttribute("class", "edge");
        path.dataset.edge = e.id;
        this.svg.appendChild(path);
        this.edgeEls[e.id] = path;
      });
    }

    anchor(id, side) {
      const el = this.nodeEls[id];
      const cr = this.root.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const y = r.top - cr.top + r.height / 2;
      const x = side === "right" ? r.right - cr.left : r.left - cr.left;
      return { x, y };
    }

    positionEdges() {
      const cr = this.root.getBoundingClientRect();
      this.svg.setAttribute("viewBox", "0 0 " + cr.width + " " + cr.height);
      this.svg.setAttribute("width", cr.width);
      this.svg.setAttribute("height", cr.height);
      this.cfg.edges.forEach((e) => {
        const a = this.anchor(e.from, "right");
        const b = this.anchor(e.to, "left");
        const dx = Math.max(28, (b.x - a.x) * 0.45);
        const d = "M " + a.x + " " + a.y +
          " C " + (a.x + dx) + " " + a.y + " " + (b.x - dx) + " " + b.y + " " + b.x + " " + b.y;
        this.edgeEls[e.id].setAttribute("d", d);
      });
    }

    /* Fliegendes Event-Token von Node A nach Node B */
    fly(fromId, toId, opts) {
      opts = opts || {};
      const a = this.anchor(fromId, "right");
      const b = this.anchor(toId, "left");
      const t = document.createElement("div");
      t.className = "token" + (opts.color === "red" ? " red" : opts.color === "green" ? " green" : "");
      t.style.left = a.x + "px";
      t.style.top = a.y + "px";
      const dur = this.isPlaying ? 320 : 720;
      if (this.isPlaying) t.style.transition = "transform " + dur + "ms cubic-bezier(.45,.05,.35,1)";
      this.tokensLayer.appendChild(t);
      const dx = b.x - a.x, dy = b.y - a.y;
      const delay = opts.delay || 0;
      this.timer(() => {
        t.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
      }, 30 + delay);
      this.timer(() => { t.classList.add("pulse"); }, 30 + delay + dur);
      this.timer(() => {
        t.style.transition = "opacity .2s";
        t.style.opacity = "0";
      }, 30 + delay + dur + 120);
      this.timer(() => { if (t.parentNode) t.remove(); }, 30 + delay + dur + 380);
    }

    timer(fn, ms) { this.timers.push(setTimeout(fn, ms)); }
    clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
    clearTokens() { this.tokensLayer.innerHTML = ""; }

    bindPanel() {
      // Step-Dots aufbauen (4 Stück)
      const dotsWrap = this.panel.querySelector(".step-dots");
      this.dotEls = [];
      for (let i = 0; i < 4; i++) {
        const d = document.createElement("i");
        dotsWrap.appendChild(d);
        this.dotEls.push(d);
      }
      this.panel.querySelectorAll("[data-act]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const act = btn.dataset.act;
          if (act === "next") this.next();
          else if (act === "prev") this.prev();
          else if (act === "reset") this.reset();
          else if (act === "auto") { if (this.isPlaying) this.stopAuto(); else this.startAuto(); }
        });
      });
      this.statEls = {};
      this.panel.querySelectorAll("[data-stat]").forEach((s) => {
        this.statEls[s.dataset.stat] = s;
      });
      this.captionEl = this.panel.querySelector("[data-caption]");
      this.stepCountEl = this.panel.querySelector("[data-stepcount]");
      this.playBtnEl = this.panel.querySelector('[data-act="auto"]');
    }

    next() { if (this.isPlaying) { this.stopAuto(); return; } if (this.step < this.steps.length - 1) this.applyStep(this.step + 1, true); }
    prev() { if (this.isPlaying) { this.stopAuto(); return; } if (this.step > 0) this.applyStep(this.step - 1, true); }
    reset() { this.stopAuto(); this.accumBase = Object.assign({}, ZERO); this.applyStep(0, false); }

    setQueueCount(n) {
      this.stopAuto();
      this.accumBase = Object.assign({}, ZERO);
      this.steps = MAKERS[this.scenario](n);
      // Sammelknoten "Queue 3..N" und "Consumer 3..N" beschriften
      const p = this.scenario === "fanout" ? "f" : "t";
      const q3 = this.nodeEls[p + "-q3"], c3 = this.nodeEls[p + "-c3"];
      const rest = n - 2;
      if (q3) q3.querySelector(".n-title").textContent = rest > 1 ? "Queue 3.." + fmt(n) : "Queue 3";
      if (c3) c3.querySelector(".n-title").textContent = rest > 1 ? "Consumer 3.." + fmt(n) : "Consumer 3";
      this.applyStep(0, false);
    }

    applyStep(n, animate) {
      this.clearTimers();
      this.clearTokens();
      this.step = n;

      // Kumulative Node-Zustände aus allen Schritten <= n sammeln
      const nodeState = {};
      const edgeState = {};
      for (let i = 0; i <= n; i++) {
        const s = this.steps[i];
        if (s.nodes) Object.keys(s.nodes).forEach((k) => { if (k !== "e") nodeState[k] = s.nodes[k]; });
      }
      // Edges nur vom aktuellen Schritt hervorheben (transient)
      const cur = this.steps[n];
      if (cur.edges) Object.assign(edgeState, cur.edges);

      // Nodes anwenden
      Object.keys(this.nodeEls).forEach((id) => {
        const el = this.nodeEls[id];
        el.classList.remove("active", "hot", "match", "discard", "delivered", "dim");
        if (nodeState[id]) el.classList.add(nodeState[id]);
      });

      // Edges anwenden
      Object.keys(this.edgeEls).forEach((id) => {
        const el = this.edgeEls[id];
        el.classList.remove("active", "hot", "deliver", "dim");
        if (edgeState[id]) el.classList.add(edgeState[id]);
      });

      // Counter
      this.setCounters(cur.count, animate);

      // Caption + Step-Label
      if (this.captionEl) this.captionEl.innerHTML = cur.caption;
      this.stepCountEl.textContent = cur.label;

      // Dots
      this.dotEls.forEach((d, i) => {
        d.classList.toggle("on", i < cur.dots);
        d.classList.toggle("red", this.scenario === "fanout" && i < cur.dots && cur.dots >= 2);
      });

      // Amplification-Badge
      if (cur.amp && this.scenario === "fanout") {
        this.ampEl.textContent = cur.amp;
        this.ampEl.classList.add("show");
      } else {
        this.ampEl.classList.remove("show");
      }

      // Buttons aktiv/inaktiv
      const prevBtn = this.panel.querySelector('[data-act="prev"]');
      const nextBtn = this.panel.querySelector('[data-act="next"]');
      if (prevBtn) prevBtn.disabled = this.isPlaying || n === 0;
      if (nextBtn) nextBtn.disabled = this.isPlaying || n === this.steps.length - 1;

      // Animation nur beim Vorwärtsgehen
      if (animate && cur.anim) {
        this.positionEdges();
        cur.anim(this);
      }
    }

    setCounters(count, animate) {
      Object.keys(count).forEach((key) => {
        const wrap = this.statEls[key];
        if (!wrap) return;
        const numEl = wrap.querySelector(".stat-num");
        const old = numEl.textContent;
        const total = count[key] + (this.accumBase[key] || 0);
        const val = total.toLocaleString("de-DE");
        numEl.textContent = val;
        if (animate && old !== val) {
          wrap.classList.remove("bump");
          void wrap.offsetWidth;
          wrap.classList.add("bump");
        }
      });
      const copies = this.statEls.copies;
      if (copies) copies.classList.toggle("alarm", (count.copies + (this.accumBase.copies || 0)) > 1);
    }

    startAuto() {
      if (this.isPlaying) return;
      this.isPlaying = true;
      this.updatePlayBtn();
      const delay = this.step === 0 ? 200 : 850;
      this.autoPlayTimer = setTimeout(() => this.autoTick(), delay);
    }

    stopAuto() {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      if (this.autoPlayTimer) { clearTimeout(this.autoPlayTimer); this.autoPlayTimer = null; }
      this.clearTimers();
      this.updatePlayBtn();
      const prevBtn = this.panel.querySelector('[data-act="prev"]');
      const nextBtn = this.panel.querySelector('[data-act="next"]');
      if (prevBtn) prevBtn.disabled = this.step === 0;
      if (nextBtn) nextBtn.disabled = this.step === this.steps.length - 1;
    }

    autoTick() {
      if (!this.isPlaying) return;
      if (this.step < this.steps.length - 1) {
        this.applyStep(this.step + 1, true);
        this.autoPlayTimer = setTimeout(() => this.autoTick(), 850);
      } else {
        // Letzten Schritt anzeigen, Zähler akkumulieren, dann Schleife
        this.autoPlayTimer = setTimeout(() => {
          if (!this.isPlaying) return;
          const finalCount = this.steps[this.step].count;
          Object.keys(finalCount).forEach(k => {
            this.accumBase[k] = (this.accumBase[k] || 0) + finalCount[k];
          });
          this.applyStep(1, true);
          this.autoPlayTimer = setTimeout(() => this.autoTick(), 850);
        }, 1200);
      }
    }

    updatePlayBtn() {
      if (!this.playBtnEl) return;
      if (this.isPlaying) {
        this.playBtnEl.textContent = "◼ Stopp";
        this.playBtnEl.classList.add("is-playing");
      } else {
        this.playBtnEl.textContent = "► Abspielen";
        this.playBtnEl.classList.remove("is-playing");
      }
    }
  }

  /* ---------- Initialisierung ---------- */
  function init() {
    const diagrams = {};
    document.querySelectorAll(".diagram[data-scenario]").forEach((root) => {
      const scenario = root.dataset.scenario;
      const panel = document.querySelector('[data-panel="' + scenario + '"]');
      const diag = new Diagram(root, panel, scenario);
      root._diagram = diag;
      diagrams[scenario] = diag;
    });

    // Ein Slider pro Szenario: Anzahl der Queues am Exchange
    document.querySelectorAll("[data-queue-slider]").forEach((slider) => {
      const scenario = slider.dataset.queueSlider;
      const valDisplay = document.querySelector("[data-queue-val=\"" + scenario + "\"]");
      slider.addEventListener("input", function() {
        const n = parseInt(slider.value, 10);
        if (valDisplay) valDisplay.textContent = fmt(n);
        if (diagrams[scenario]) diagrams[scenario].setQueueCount(n);
      });
    });

    // Beim Drucken: beide Diagramme in den Endzustand
    window.addEventListener("beforeprint", () => {
      document.querySelectorAll(".diagram[data-scenario]").forEach((root) => {
        if (root._diagram) root._diagram.applyStep(root._diagram.steps.length - 1, false);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
