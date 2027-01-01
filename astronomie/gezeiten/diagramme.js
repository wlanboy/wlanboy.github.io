// Kleine Liniendiagramme als SVG, mit Fadenkreuz und Werteanzeige für Maus und Tastatur.
const NS = "http://www.w3.org/2000/svg";
const B = 340, H = 158, RAND = { l: 34, r: 34, o: 16, u: 20 };

function el(name, attr = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

// figur: <figure> mit <svg> und <output>. lies(x) liefert den Text zur Stelle x oder null.
export function diagramm(figur, { schritt, lies }) {
  const svg = figur.querySelector("svg"), ausgabe = figur.querySelector("output");
  svg.setAttribute("viewBox", `0 0 ${B} ${H}`);
  svg.tabIndex = 0;
  const grund = el("g"), vorn = el("g"), faden = el("line", { class: "faden", y1: RAND.o, y2: H - RAND.u });
  faden.style.display = "none";
  svg.append(grund, vorn, faden);
  let achse = { x0: 0, x1: 1, y0: 0, y1: 1 }, zeiger = null;
  const px = x => RAND.l + (x - achse.x0) / (achse.x1 - achse.x0) * (B - RAND.l - RAND.r);
  const py = y => H - RAND.u - (y - achse.y0) / (achse.y1 - achse.y0) * (H - RAND.o - RAND.u);

  function zeigeZeiger() {
    const text = zeiger === null ? null : lies(zeiger);
    faden.style.display = text === null ? "none" : "";
    ausgabe.textContent = text ?? "";
    if (text === null) return;
    faden.setAttribute("x1", px(zeiger));
    faden.setAttribute("x2", px(zeiger));
  }
  const klemme = x => Math.min(achse.x1, Math.max(achse.x0, x));
  svg.addEventListener("pointermove", e => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * B;
    zeiger = klemme(achse.x0 + (x - RAND.l) / (B - RAND.l - RAND.r) * (achse.x1 - achse.x0));
    zeigeZeiger();
  });
  const weg = () => { zeiger = null; zeigeZeiger(); };
  svg.addEventListener("pointerleave", weg);
  svg.addEventListener("blur", weg);
  svg.addEventListener("keydown", e => {
    const r = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!r) return;
    e.preventDefault();
    e.stopPropagation();
    zeiger = klemme((zeiger ?? (achse.x0 + achse.x1) / 2) + r * schritt);
    zeigeZeiger();
  });

  return {
    // Achsen, Gitter und Linien: nur bei neuen Daten neu zeichnen
    zeichne({ x0, x1, y0, y1, xMarken, yMarken, linien, einheit }) {
      achse = { x0, x1, y0, y1 };
      const teile = [];
      for (const [y, text] of yMarken) {
        teile.push(el("line", { class: y === 0 && y0 < 0 ? "null" : "gitter", x1: RAND.l, x2: B - RAND.r, y1: py(y), y2: py(y) }));
        teile.push(el("text", { class: "achse", x: RAND.l - 5, y: py(y) + 3, "text-anchor": "end" }, text));
      }
      if (einheit) teile.push(el("text", { class: "achse", x: RAND.l - 5, y: 9, "text-anchor": "end" }, einheit));
      for (const [x, text] of xMarken) teile.push(el("text", { class: "achse", x: px(x), y: H - 6, "text-anchor": "middle" }, text));
      for (const { punkte, klasse, name } of linien) {
        teile.push(el("path", { class: klasse, d: "M" + punkte.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join("L") }));
        if (name) {
          const [x, y] = punkte.at(-1);
          teile.push(el("text", { class: "achse", x: px(x) + 4, y: py(y) + 3 }, name));
        }
      }
      grund.replaceChildren(...teile);
      zeigeZeiger();
    },
    // Bewegliche Teile: Jetzt-Linie, Punkt auf der Kurve, Beschriftungen, Mondphasen
    marken({ jetzt, punkt, texte = [], monde = [] }) {
      const teile = [];
      if (jetzt !== undefined) teile.push(el("line", { class: "jetzt", x1: px(jetzt), x2: px(jetzt), y1: RAND.o, y2: H - RAND.u }));
      for (const { x, y, text, unten } of texte) {
        teile.push(el("text", { class: "marke", x: px(x), y: y === undefined ? RAND.o - 5 : py(y) + (unten ? 11 : -5), "text-anchor": "middle" }, text));
      }
      for (const { x, hell } of monde) { // hell: -1 Neumond, 0 halb rechts, 1 Vollmond, 2 halb links beleuchtet
        const cx = px(x), cy = RAND.o - 8, r = 5;
        teile.push(el("circle", { class: hell === 1 ? "mond-hell" : "mond-dunkel", cx, cy, r }));
        if (hell === 0 || hell === 2) {
          teile.push(el("path", { class: "mond-hell", d: `M${cx},${cy - r}A${r},${r} 0 0 ${hell === 0 ? 1 : 0} ${cx},${cy + r}Z` }));
        }
      }
      if (punkt) teile.push(el("circle", { class: "punkt", cx: px(punkt[0]), cy: py(punkt[1]), r: 4.5 }));
      vorn.replaceChildren(...teile);
    },
  };
}
