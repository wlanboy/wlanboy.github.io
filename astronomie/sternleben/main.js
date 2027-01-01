import { ABSCHNITTE, NS_BIS, SCHEMA, WD_BIS, abschnittVon } from "./phasen.js";

const $ = id => document.getElementById(id);
const T_SONNE = 5772;
const ALTER_SONNE = 4.57e9;
const WELTALTER = 13.8e9;
const DAUER = 26; // Sekunden für ein ganzes Leben beim Abspielen
// Sichtbarer Bereich: log T von links (heiß) nach rechts (kühl), log L von unten nach oben
const T_LINKS = 5.65, T_RECHTS = 3.36, L_UNTEN = -5, L_OBEN = 6.6;
const SCHRIFT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";

const KLASSEN = [ // Farben wie in der Sternumgebung, bis = obere Grenze von log T
  ["O", "#7f9cff", T_LINKS], ["B", "#9fbcff", 4.498], ["A", "#dde6ff", 4], ["F", "#fff6d8", 3.875],
  ["G", "#ffe27a", 3.778], ["K", "#ffad5a", 3.72], ["M", "#ff6a4d", 3.58],
];
const FARBE = { ...Object.fromEntries(KLASSEN), D: "#b8f0ff" };
const IMMER_BESCHRIFTET = new Set(["Sonne", "Sirius", "Sirius B", "Wega", "Rigel", "Deneb", "Beteigeuze", "Antares", "Arktur",
  "Aldebaran", "Proxima Centauri", "Barnards Stern", "Spica", "Polarstern", "Van Maanens Stern", "Prokyon B", "Canopus",
  "61 Cygni A", "Lalande 21185", "Regulus"]);

async function ladeJson(datei) {
  const antwort = await fetch(datei);
  if (!antwort.ok) throw new Error(`${datei}: ${antwort.status}`);
  return antwort.json();
}
const [sternDaten, modellDaten] = await Promise.all([ladeJson("sterne.json"), ladeJson("modelle.json")]);

// ─── Zahlen ───
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { maximumFractionDigits: stellen });
const gerundet = (v, ziffern = 2) => v.toLocaleString("de-DE", { maximumSignificantDigits: ziffern });
const masseText = m => `${zahl(m, 2)} Sonnenmasse${m === 1 ? "" : "n"}`;
const temperaturText = lt => `${gerundet(10 ** lt, 3)} K`;
const leuchtkraftText = ll => `${gerundet(10 ** ll)} × Sonne`;
const radiusVon = (lt, ll) => 10 ** (ll / 2) / (10 ** lt / T_SONNE) ** 2;
const radiusText = r => r < 0.1 ? `${gerundet(r * 109.1)} × Erde` : `${gerundet(r)} × Sonne`;
function jahreText(a) {
  for (const [grenze, name] of [[1e12, "Bio."], [1e9, "Mrd."], [1e6, "Mio."]])
    if (a >= grenze) return `${gerundet(a / grenze, 3)} ${name} Jahre`;
  return `${gerundet(a)} Jahre`;
}

// ─── Daten ───
const sterne = sternDaten.sterne.map(([lt, ll, klasse, name, spektrum, lj, mag, eigen, masse]) =>
  ({ lt, ll, klasse, name, spektrum, lj, mag, eigen: eigen === 1, masse }));
$("anzahl").textContent = zahl(sterne.length);

// Jedes Modell bekommt seine Abschnitte mit Punkten und deren Lage u im Abschnitt (0 bis 1). Die Lage mischt Zeit
// und Weg im Diagramm: Nur nach Zeit wären die Riesenphasen kaum zu sehen, nur nach Weg die Hauptreihe.
const modelle = modellDaten.modelle.map(({ m, punkte }) => {
  const alle = punkte.map(([alter, lt, ll, masse, phase]) => ({ alter, lt, ll, masse, phase }));
  const abschnitte = [];
  let vorher = null;
  for (const p of alle) {
    const id = abschnittVon(p.phase, m);
    let a = abschnitte.at(-1);
    if (a?.id !== id) abschnitte.push(a = { id, punkte: vorher ? [vorher] : [] });
    a.punkte.push(p);
    vorher = p;
  }
  if (m > WD_BIS) abschnitte.push({ id: "ende", punkte: [vorher, vorher] });
  const summe = abschnitte.reduce((s, a) => s + ABSCHNITTE[a.id].anteil, 0);
  let start = 0;
  for (const a of abschnitte) {
    a.start = start;
    a.breite = ABSCHNITTE[a.id].anteil / summe;
    start += a.breite;
    const wege = [0];
    for (let i = 1; i < a.punkte.length; i++) {
      const p = a.punkte[i], q = a.punkte[i - 1];
      wege.push(wege[i - 1] + Math.hypot((p.lt - q.lt) * 5.5, p.ll - q.ll));
    }
    const dauer = a.punkte.at(-1).alter - a.punkte[0].alter;
    a.u = a.punkte.map((p, i) => {
      const zeit = dauer ? (p.alter - a.punkte[0].alter) / dauer : 0;
      const weg = wege.at(-1) ? wege[i] / wege.at(-1) : i / (a.punkte.length - 1);
      const anteilZeit = a.id === "haupt" ? 0.85 : 0.25;
      return dauer ? anteilZeit * zeit + (1 - anteilZeit) * weg : weg;
    });
  }
  return { m, alle, abschnitte };
});

// Punkt im Abschnitt a bei Lage u, linear zwischen den Stützpunkten
function punktBei(a, u) {
  let i = 1;
  while (i < a.u.length - 1 && a.u[i] < u) i++;
  const p = a.punkte[i - 1], q = a.punkte[i], du = a.u[i] - a.u[i - 1];
  const f = du > 0 ? Math.min(1, Math.max(0, (u - a.u[i - 1]) / du)) : 1;
  const mix = k => p[k] + (q[k] - p[k]) * f;
  return { alter: mix("alter"), lt: mix("lt"), ll: mix("ll"), masse: mix("masse"), phase: q.phase, i };
}

// ─── Zustand ───
const zustand = {
  modell: modelle.find(x => x.m === 1), abschnitt: null, u: 0, spielt: false,
  stern: null, sterne: true, namen: true, radien: true,
};
const gesamt = () => zustand.abschnitt.start + zustand.u * zustand.abschnitt.breite;
function setzeGesamt(g) {
  const liste = zustand.modell.abschnitte;
  const a = liste.findLast(x => g >= x.start) ?? liste[0];
  zustand.abschnitt = a;
  zustand.u = Math.min(1, (g - a.start) / a.breite);
}
function setzeModell(i) {
  const alt = zustand.abschnitt?.id;
  zustand.modell = modelle[i];
  // Im selben Abschnitt bleiben. Gibt es ihn bei dieser Masse nicht, ans Ende gehen (Weißer Zwerg ↔ Supernova)
  const neu = zustand.modell.abschnitte.find(a => a.id === alt);
  zustand.abschnitt = neu ?? zustand.modell.abschnitte.at(-1);
  baueAbschnitte();
  aktualisiere();
}

// ─── Zeichenfläche ───
const grund = $("grund"), weg = $("weg"), flaeche = $("diagramm");
const g = grund.getContext("2d"), w = weg.getContext("2d");
let breite = 0, hoehe = 0, rand = {};
const X = lt => rand.links + (T_LINKS - lt) / (T_LINKS - T_RECHTS) * (breite - rand.links - rand.rechts);
const Y = ll => rand.oben + (L_OBEN - ll) / (L_OBEN - L_UNTEN) * (hoehe - rand.oben - rand.unten);

function passeAn(canvas, ctx, b, h) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(b * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function groesse() {
  breite = flaeche.clientWidth;
  hoehe = flaeche.clientHeight;
  rand = { links: breite < 600 ? 48 : 64, rechts: 8, oben: 26, unten: 38 };
  passeAn(grund, g, breite, hoehe);
  passeAn(weg, w, breite, hoehe);
  const v = $("vergleich");
  passeAn(v, v.getContext("2d"), v.clientWidth, v.clientHeight);
  zeichneGrund();
  aktualisiere();
}

function text(ctx, t, x, y, { farbe = "#8892a4", px = 11, ausrichtung = "center", fett = 400, rand: kontur = false } = {}) {
  ctx.font = `${fett} ${px}px ${SCHRIFT}`;
  ctx.textAlign = ausrichtung;
  ctx.textBaseline = "middle";
  if (kontur) {
    ctx.strokeStyle = "rgba(5,5,10,0.85)";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeText(t, x, y);
  }
  ctx.fillStyle = farbe;
  ctx.fillText(t, x, y);
}

function zeichneGrund() {
  g.clearRect(0, 0, breite, hoehe);
  const links = rand.links, rechts = breite - rand.rechts, oben = rand.oben, unten = hoehe - rand.unten;
  const schmal = breite < 600;

  // Achsen
  g.strokeStyle = "rgba(255,255,255,0.06)";
  g.lineWidth = 1;
  g.beginPath();
  for (let ll = -4; ll <= 6; ll += 2) {
    g.moveTo(links, Y(ll)); g.lineTo(rechts, Y(ll));
    const t = ll === 6 ? "1 Mio." : zahl(10 ** ll, 4);
    text(g, t, links - 7, Y(ll), { ausrichtung: "right" });
  }
  for (const t of schmal ? [100000, 30000, 10000, 5000, 3000] : [400000, 200000, 100000, 50000, 30000, 20000, 10000, 7000, 5000, 4000, 3000]) {
    const x = X(Math.log10(t));
    g.moveTo(x, oben); g.lineTo(x, unten);
    text(g, zahl(t), x, unten + 11);
  }
  g.stroke();
  text(g, "← heißer · Oberflächentemperatur in Kelvin · kühler →", (links + rechts) / 2, unten + 28);
  g.save();
  g.translate(9, (oben + unten) / 2);
  g.rotate(-Math.PI / 2);
  text(g, "Leuchtkraft (Sonne = 1)", 0, 0);
  g.restore();

  // Spektralklassen am oberen Rand
  KLASSEN.forEach(([k, farbe, bis], i) => {
    const x0 = X(bis), x1 = X(KLASSEN[i + 1]?.[2] ?? T_RECHTS);
    g.fillStyle = farbe;
    g.fillRect(x0 + 1, oben - 4, x1 - x0 - 2, 3);
    text(g, k, (x0 + x1) / 2, oben - 14, { fett: 600, farbe: "#cbd2dc" });
  });

  g.save();
  g.beginPath(); g.rect(links, oben, rechts - links, unten - oben); g.clip();

  if (zustand.radien) {
    const punkt = (lr, lt) => 2 * lr + 4 * (lt - Math.log10(T_SONNE));
    for (const lr of [-2, -1, 0, 1, 2, 3]) {
      g.strokeStyle = "rgba(140,170,255,0.2)";
      g.setLineDash([2, 5]);
      g.beginPath();
      g.moveTo(X(T_LINKS), Y(punkt(lr, T_LINKS))); g.lineTo(X(T_RECHTS), Y(punkt(lr, T_RECHTS)));
      g.stroke();
      g.setLineDash([]);
      // Beschriftung dort, wo die Linie in den sichtbaren Bereich eintritt
      const lt = Math.min(T_LINKS - 0.06, Math.log10(T_SONNE) + (L_OBEN - 0.55 - 2 * lr) / 4);
      g.save();
      g.translate(X(lt), Y(punkt(lr, lt)));
      g.rotate(Math.atan2(Y(punkt(lr, 4)) - Y(punkt(lr, 5)), X(4) - X(5)));
      text(g, lr === 0 ? "1 Sonnenradius" : `${zahl(10 ** lr, 2)} Radien`, 0, -7, { px: 10, farbe: "rgba(160,185,255,0.75)", ausrichtung: "left" });
      g.restore();
    }
  }

  if (zustand.sterne) {
    for (const s of sterne) {
      g.globalAlpha = s.eigen ? 0.85 : 0.5;
      g.fillStyle = FARBE[s.klasse];
      g.beginPath();
      g.arc(X(s.lt), Y(s.ll), s.name === "Sonne" ? 4.5 : s.eigen ? 2.3 : 1.6, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  if (zustand.namen) {
    const gebiet = { px: schmal ? 11 : 13, fett: 600, farbe: "rgba(241,245,249,0.6)", rand: true };
    text(g, "Überriesen", X(4.02), Y(5.95), gebiet);
    text(g, "Rote Riesen", rechts - 6, Y(1.35), { ...gebiet, ausrichtung: "right" });
    text(g, "Weiße Zwerge", X(4.22), Y(-3.4), gebiet);
    g.save();
    g.translate(X(4.28), Y(2.2));
    g.rotate(Math.atan2(Y(1.58) - Y(4.65), X(3.987) - X(4.497)));
    text(g, "Hauptreihe", 0, 0, gebiet);
    g.restore();
  }
  if (zustand.namen && zustand.sterne) {
    const belegt = [];
    for (const s of sterne.filter(x => IMMER_BESCHRIFTET.has(x.name)).sort((a, b) => (b.name === "Sonne") - (a.name === "Sonne"))) {
      const x = X(s.lt), y = Y(s.ll);
      g.font = `400 11px ${SCHRIFT}`;
      const b = g.measureText(s.name).width;
      // rechts vom Stern, sonst links; passt beides nicht, entfällt der Name
      const x0 = [x + 7, x - 7 - b].find(a => a > links && a + b < rechts
        && !belegt.some(r => a < r.x + r.b + 4 && a + b + 4 > r.x && Math.abs(y - r.y) < 13));
      if (x0 === undefined) continue;
      belegt.push({ x: x0, y, b });
      text(g, s.name, x0, y, { farbe: "#dbe2ec", ausrichtung: "left", rand: true });
    }
  }
  g.restore();
}

// Farbe zu einer Temperatur, gemischt aus den Farben der Spektralklassen
const FARBPUNKTE = [[4.6, "O"], [4.2, "B"], [3.93, "A"], [3.82, "F"], [3.75, "G"], [3.66, "K"], [3.52, "M"]];
function farbeBei(lt) {
  const rgb = k => [1, 3, 5].map(i => parseInt(FARBE[k].slice(i, i + 2), 16));
  const j = FARBPUNKTE.findIndex(([t]) => lt >= t);
  if (j === 0) return FARBE.O;
  if (j < 0) return FARBE.M;
  const [t0, a] = FARBPUNKTE[j - 1], [t1, b] = FARBPUNKTE[j], f = (t0 - lt) / (t0 - t1);
  const ca = rgb(a), cb = rgb(b);
  return `rgb(${ca.map((c, i) => Math.round(c + (cb[i] - c) * f)).join(",")})`;
}

function zeichneWeg(p) {
  w.clearRect(0, 0, breite, hoehe);
  w.save();
  w.beginPath();
  w.rect(rand.links, rand.oben, breite - rand.links - rand.rechts, hoehe - rand.oben - rand.unten);
  w.clip();
  w.lineJoin = w.lineCap = "round";
  const linie = (punkte, farbe, dicke) => {
    for (let i = 1; i < punkte.length; i++) {
      w.setLineDash(punkte[i].phase === SCHEMA ? [5, 6] : []);
      w.strokeStyle = farbe;
      w.lineWidth = dicke;
      w.beginPath();
      // zusammenhängende Stücke gleicher Art in einem Zug, sonst wirkt die Strichelung unruhig
      w.moveTo(X(punkte[i - 1].lt), Y(punkte[i - 1].ll));
      const art = punkte[i].phase === SCHEMA;
      for (; i < punkte.length && (punkte[i].phase === SCHEMA) === art; i++) w.lineTo(X(punkte[i].lt), Y(punkte[i].ll));
      i--;
      w.stroke();
    }
    w.setLineDash([]);
  };
  linie(zustand.modell.alle, "rgba(255,255,255,0.38)", 1.5);
  const { abschnitte } = zustand.modell;
  const vorbei = abschnitte.slice(0, abschnitte.indexOf(zustand.abschnitt)).flatMap(a => a.punkte);
  linie([...vorbei, ...zustand.abschnitt.punkte.slice(0, p.i), p], "#f59e0b", 2.2);

  const x = X(p.lt), y = Y(p.ll);
  const marke = (radius, farbe, dicke) => {
    w.strokeStyle = farbe; w.lineWidth = dicke;
    w.beginPath(); w.arc(x, y, radius, 0, 7); w.stroke();
  };
  if (zustand.abschnitt.id === "ende") {
    // Explosion: Ring, der im ersten Teil des Abschnitts wächst und verblasst
    const f = Math.min(1, zustand.u / 0.6);
    marke(8 + 90 * f, `rgba(255,214,140,${0.9 * (1 - f)})`, 4);
    marke(4 + 50 * f, `rgba(255,255,255,${0.8 * (1 - f)})`, 2);
    marke(6, "#f59e0b", 2);
  } else {
    const r = Math.min(20, Math.max(4, 7 + 4 * Math.log10(radiusVon(p.lt, p.ll))));
    w.fillStyle = farbeBei(p.lt);
    w.shadowColor = farbeBei(p.lt);
    w.shadowBlur = 18;
    w.beginPath(); w.arc(x, y, r, 0, 7); w.fill();
    w.shadowBlur = 0;
    marke(r + 2, "#05050a", 2);
    marke(r + 4, "#f59e0b", 1.5);
  }
  if (zustand.stern) {
    w.strokeStyle = "#fff"; w.lineWidth = 1.5;
    w.beginPath(); w.arc(X(zustand.stern.lt), Y(zustand.stern.ll), 8, 0, 7); w.stroke();
    text(w, zustand.stern.name, X(zustand.stern.lt), Y(zustand.stern.ll) - 17, { farbe: "#fff", fett: 600, px: 12, rand: true });
  }
  w.restore();
}

// Größenvergleich: der größere der beiden Körper füllt das Feld, der andere ist maßstäblich dazu
function zeichneVergleich(r, farbe) {
  const v = $("vergleich"), c = v.getContext("2d"), b = v.clientWidth, h = v.clientHeight;
  c.clearRect(0, 0, b, h);
  const max = h / 2 - 2, skala = max / Math.max(r, 1);
  const kreis = (x, radius, fuellung) => {
    c.fillStyle = fuellung;
    c.beginPath(); c.arc(x, h / 2, Math.max(0.6, radius), 0, 7); c.fill();
  };
  kreis(b * 0.3, r * skala, farbe);
  kreis(b * 0.75, skala, FARBE.G);
  const faktor = Math.max(r, 1 / r);
  $("vergleich-text").textContent = `Links der Stern, rechts die Sonne${faktor > 88 ? ", im selben Maßstab wäre der kleinere Punkt hier nicht mehr zu sehen" : " im selben Maßstab"}.`;
}

// ─── Anzeige ───
function dl(ziel, zeilen) {
  ziel.replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k;
    dd.textContent = v;
    return [dt, dd];
  }));
}

function aktualisiere() {
  const { modell, abschnitt, u } = zustand;
  const p = punktBei(abschnitt, u);
  const art = ABSCHNITTE[abschnitt.id];
  $("phase-titel").textContent = art.name(modell.m);
  $("phase-text").textContent = art.text(modell.m);
  const zeilen = [["Alter", jahreText(p.alter)]];
  const tot = abschnitt.id === "ende";
  $("vergleich").hidden = $("vergleich-text").hidden = tot;
  if (tot) {
    if (modell.m <= NS_BIS) zeilen.push(["Überrest", "Neutronenstern"], ["Masse", "etwa 1,2 bis 2 × Sonne"], ["Durchmesser", "etwa 24 km"]);
    else zeilen.push(["Überrest", "Schwarzes Loch"], ["Masse", `höchstens ${gerundet(p.masse)} × Sonne`],
      ["Durchmesser", `höchstens ${gerundet(p.masse * 5.9)} km`]); // Ereignishorizont, 5,9 km je Sonnenmasse
  } else {
    const r = radiusVon(p.lt, p.ll);
    zeilen.push(["Temperatur", temperaturText(p.lt)], ["Leuchtkraft", leuchtkraftText(p.ll)], ["Radius", radiusText(r)],
      ["Masse", `${p.phase === SCHEMA ? "etwa " : ""}${gerundet(p.masse)} × Sonne`]);
    zeichneVergleich(r, farbeBei(p.lt));
  }
  if (p.alter > WELTALTER) zeilen.push(["Hinweis", "älter als das Universum"]);
  dl($("werte"), zeilen);

  const mi = modelle.indexOf(modell);
  $("masse").value = mi;
  $("masse").setAttribute("aria-valuetext", masseText(modell.m));
  $("masse-wert").textContent = masseText(modell.m);
  $("zeit").value = Math.round(gesamt() * 1000);
  $("zeit").setAttribute("aria-valuetext", `${art.name(modell.m)}, ${jahreText(p.alter)}`);
  $("zeit-wert").textContent = jahreText(p.alter);
  for (const el of $("phasen").children) el.classList.toggle("aktiv", el.dataset.id === abschnitt.id);
  for (const el of $("enden").children) el.classList.toggle("aktiv", mi >= el.dataset.von && mi <= el.dataset.bis);
  zeichneWeg(p);
}

function baueAbschnitte() {
  const m = zustand.modell.m;
  $("phasen").replaceChildren(...zustand.modell.abschnitte.map(a => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "abschnitt";
    el.dataset.id = a.id;
    el.style.flexGrow = a.breite;
    el.textContent = el.title = ABSCHNITTE[a.id].name(m);
    el.addEventListener("click", () => { zustand.abschnitt = a; zustand.u = 0; aktualisiere(); });
    return el;
  }));
}

function baueEnden() {
  const letzter = grenze => modelle.findLastIndex(x => x.m <= grenze);
  const wd = letzter(WD_BIS), ns = letzter(NS_BIS), ende = modelle.length - 1;
  const teile = [["Weißer Zwerg", 0, wd, wd + 0.5], ["Neutronenstern", wd + 1, ns, ns - wd], ["Schwarzes Loch", ns + 1, ende, ende - ns - 0.5]];
  $("enden").replaceChildren(...teile.map(([name, von, bis, anteil]) => {
    const el = document.createElement("span");
    el.className = "abschnitt";
    el.dataset.von = von;
    el.dataset.bis = bis;
    el.style.flexGrow = anteil;
    el.textContent = name;
    return el;
  }));
  $("masse").max = ende;
}

// ─── Echte Sterne: Zeiger, Auswahl, Suche ───
function sternBei(x, y) {
  if (!zustand.sterne) return null;
  let beste = null, abstand = 12;
  for (const s of sterne) {
    const d = Math.hypot(X(s.lt) - x, Y(s.ll) - y) - (s.eigen ? 2 : 0); // benannte Sterne gewinnen im Gedränge
    if (d < abstand) { abstand = d; beste = s; }
  }
  return beste;
}
function waehle(s) {
  zustand.stern = s;
  $("stern").hidden = !s;
  if (s) {
    $("stern-titel").textContent = s.name;
    $("stern-art").textContent = s.klasse === "D" ? "Weißer Zwerg" : `Spektralklasse ${s.klasse}`;
    dl($("stern-werte"), [
      ...(s.spektrum ? [["Spektrum", s.spektrum]] : []),
      ["Temperatur", temperaturText(s.lt)], ["Leuchtkraft", leuchtkraftText(s.ll)],
      ["Radius", radiusText(radiusVon(s.lt, s.ll))],
      ...(s.masse ? [["Masse heute", `etwa ${zahl(s.masse, 2)} × Sonne`]] : []),
      ...(s.lj ? [["Entfernung", `${zahl(s.lj, 1)} Lichtjahre`]] : []),
    ]);
    // Nur sinnvoll, wenn die heutige Masse noch etwa die Anfangsmasse ist
    const passt = s.masse && s.klasse !== "D";
    $("stern-masse").hidden = !passt;
    if (passt) $("stern-masse").textContent = `Lebensweg für ${masseText(naechstesModell(s.masse).m)} zeigen`;
  }
  aktualisiere();
}
const naechstesModell = m => modelle.reduce((a, b) => Math.abs(Math.log(b.m / m)) < Math.abs(Math.log(a.m / m)) ? b : a);

const ort = e => { const r = grund.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
grund.addEventListener("pointermove", e => {
  const [x, y] = ort(e), s = sternBei(x, y), tipp = $("tipp");
  grund.style.cursor = s ? "pointer" : "";
  tipp.hidden = !s;
  if (!s) return;
  const klein = document.createElement("small");
  klein.textContent = `${temperaturText(s.lt)} · ${leuchtkraftText(s.ll)}`;
  tipp.replaceChildren(s.name, klein);
  const px = X(s.lt), py = Y(s.ll);
  const tx = px + 14 + tipp.offsetWidth > breite ? px - 14 - tipp.offsetWidth : px + 14;
  tipp.style.transform = `translate(${Math.max(0, tx)}px, ${Math.max(0, py - tipp.offsetHeight - 8)}px)`;
});
grund.addEventListener("pointerleave", () => { $("tipp").hidden = true; });
grund.addEventListener("click", e => waehle(sternBei(...ort(e))));
$("stern-zu").addEventListener("click", () => waehle(null));
$("stern-masse").addEventListener("click", () => setzeModell(modelle.indexOf(naechstesModell(zustand.stern.masse))));

const normal = t => t.toLocaleLowerCase("de").replace(/[^\p{L}\p{N}]+/gu, "");
$("suche-liste").append(...sterne.filter(s => s.eigen).map(s => s.name).sort((a, b) => a.localeCompare(b, "de")).map(n => new Option(n, n)));
$("suche").addEventListener("submit", e => {
  e.preventDefault();
  const feld = $("suche-eingabe"), q = normal(feld.value);
  const s = q && (sterne.find(x => normal(x.name) === q) ?? sterne.find(x => normal(x.name).startsWith(q)));
  feld.setCustomValidity(s || !q ? "" : "Kein Stern mit diesem Namen im Diagramm");
  feld.reportValidity();
  if (s) {
    if (!zustand.sterne) $("btn-sterne").click();
    waehle(s);
  }
});
$("suche-eingabe").addEventListener("input", e => e.target.setCustomValidity(""));

// ─── Bedienung ───
for (const k of ["sterne", "namen", "radien"]) {
  $(`btn-${k}`).addEventListener("click", e => {
    zustand[k] = !zustand[k];
    e.currentTarget.classList.toggle("aktiv", zustand[k]);
    e.currentTarget.setAttribute("aria-pressed", zustand[k]);
    zeichneGrund();
  });
}
$("masse").addEventListener("input", e => setzeModell(Number(e.target.value)));
$("zeit").addEventListener("input", e => { spiele(false); setzeGesamt(e.target.value / 1000); aktualisiere(); });

let letztesBild = 0;
function spiele(an) {
  if (an === zustand.spielt) return;
  zustand.spielt = an;
  const knopf = $("btn-play");
  knopf.textContent = an ? "⏸" : "▶";
  knopf.setAttribute("aria-label", an ? "Anhalten" : "Leben abspielen");
  if (!an) return;
  if (gesamt() >= 0.999) setzeGesamt(0);
  letztesBild = performance.now();
  requestAnimationFrame(bild);
}
function bild(jetzt) {
  if (!zustand.spielt) return;
  const neu = gesamt() + Math.min(0.1, Math.max(0, jetzt - letztesBild) / 1000) / DAUER;
  letztesBild = jetzt;
  setzeGesamt(Math.min(1, neu));
  if (neu >= 1) spiele(false);
  aktualisiere();
  requestAnimationFrame(bild);
}
$("btn-play").addEventListener("click", () => spiele(!zustand.spielt));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && zustand.stern) waehle(null);
  if (e.key !== " " || e.target.closest("button, summary, a, input:not([type=range])")) return;
  e.preventDefault();
  spiele(!zustand.spielt);
});

// ─── Start: die Sonne in ihrem heutigen Alter ───
baueEnden();
zustand.abschnitt = zustand.modell.abschnitte.find(a => a.id === "haupt");
{
  const { punkte, u } = zustand.abschnitt;
  const i = punkte.findIndex(p => p.alter >= ALTER_SONNE);
  zustand.u = u[i - 1] + (u[i] - u[i - 1]) * (ALTER_SONNE - punkte[i - 1].alter) / (punkte[i].alter - punkte[i - 1].alter);
}
baueAbschnitte();
new ResizeObserver(groesse).observe(flaeche);
