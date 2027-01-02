import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import {
  elementeZu, elementeKlein, epochenBereich, positionAusElementen, linieAusElementen, mondGeozentrisch,
  asteroidPosition, jdAusMs, msAusJd, kalenderHinweis, J2000,
} from "./bahnen.js";
import { SONNE, PLANETEN, MOND } from "./planeten.js";
import { ASTEROIDEN } from "./asteroiden.js";
import { ASTEROIDEN_EPOCHEN } from "./asteroiden-daten.js";
import {
  erzeugeTexturen, ringTextur, scheinTextur, asteroidTextur, asteroidGeometrie, RING_INNEN, RING_AUSSEN,
} from "./texturen.js";

const DEG = Math.PI / 180;
const AE_KM = 149597870.7;
const EPSILON = 23.4392911 * DEG; // Schiefe der Ekliptik J2000

// Gültigkeitsbereich der Bahnelemente: 3000 v. Chr. bis 3000 n. Chr.
const JD_MIN = 625697.5;   // 1. Januar -2999 (astronomisch)
const JD_MAX = 2817151.5;  // 31. Dezember 3000

// ─── Maßstab ───
// gestaucht: 10·√r, maßstabsgetreu: 10·r (r in AE). Zwischen beiden wird überblendet.
let mix = 0, mixZiel = 0;
const abstand = (r, m = mix) => (1 - m) * 10 * Math.sqrt(r) + m * 10 * r;
const planetRadius = km => 0.35 * Math.pow(km / 12742, 0.45);
const sonnenRadius = () => 2.2 - 1.0 * mix;

function skaliere(v, out) { // v: Ekliptik [x, y, z] in AE → three.js (y oben)
  const r = Math.hypot(v[0], v[1], v[2]);
  const f = r > 0 ? abstand(r) / r : 0;
  return out.set(v[0] * f, v[2] * f, -v[1] * f);
}

// Nordpol aus Rektaszension/Deklination (äquatorial J2000) in three.js-Koordinaten
function polVektor([ra, dec]) {
  const x = Math.cos(dec * DEG) * Math.cos(ra * DEG), y = Math.cos(dec * DEG) * Math.sin(ra * DEG), z = Math.sin(dec * DEG);
  const ye = y * Math.cos(EPSILON) + z * Math.sin(EPSILON), ze = -y * Math.sin(EPSILON) + z * Math.cos(EPSILON);
  return new THREE.Vector3(x, ze, -ye).normalize();
}

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 20000);
camera.position.set(0, 55, 95);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.08;
controls.maxDistance = 3000;

scene.add(new THREE.AmbientLight(0xffffff, 0.12));
const sonnenLicht = new THREE.PointLight(0xffffff, 3, 0, 0);
scene.add(sonnenLicht);

// Sterne
{
  const n = 4000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = Math.random() * 2 - 1, phi = Math.random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    pos.set([8000 * r * Math.cos(phi), 8000 * z, 8000 * r * Math.sin(phi)], i * 3);
    const h = 0.4 + Math.random() * 0.6, warm = Math.random();
    col.set([h * (0.85 + 0.15 * warm), h * 0.9, h * (1 - 0.15 * warm)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true })));
}

const tex = erzeugeTexturen();
const kugel = new THREE.SphereGeometry(1, 64, 32);
const koerper = []; // alle anklickbaren Himmelskörper

const EKLIPTIKPOL = [270, 66.560709];

function baueKoerper(daten, material, radius, geometrie = kugel) {
  const gruppe = new THREE.Group();           // Position
  const achse = new THREE.Group();            // Ausrichtung der Rotationsachse
  achse.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), polVektor(daten.pol ?? EKLIPTIKPOL));
  const mesh = new THREE.Mesh(geometrie, material);
  mesh.scale.setScalar(radius);
  mesh.userData.koerper = daten;
  achse.add(mesh);
  gruppe.add(achse);
  scene.add(gruppe);
  const k = { daten, gruppe, achse, mesh, radius, au: [0, 0, 0], label: null };
  koerper.push(k);
  return k;
}

const sonne = baueKoerper(SONNE, new THREE.MeshBasicMaterial({ map: tex.sonne }), sonnenRadius());
const schein = new THREE.Sprite(new THREE.SpriteMaterial({
  map: scheinTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
}));
sonne.gruppe.add(schein);

function setzeBahn(k, elemente, deckkraft) {
  k.elemente = elemente;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(257 * 3), 3));
  k.bahn = new THREE.Line(g, new THREE.LineBasicMaterial({ color: k.daten.farbe, transparent: true, opacity: deckkraft }));
  k.bahnAu = null;
  k.bahnJd = -Infinity;
  scene.add(k.bahn);
}

const planeten = PLANETEN.map(p => {
  const k = baueKoerper(p, new THREE.MeshLambertMaterial({ map: tex[p.id] }), planetRadius(p.durchmesser));
  setzeBahn(k, jdWert => elementeZu(p.id, jdWert), 0.35);
  return k;
});
const erde = planeten.find(p => p.daten.id === "erde");
const saturn = planeten.find(p => p.daten.id === "saturn");

// Saturnringe in der Äquatorebene
{
  const g = new THREE.RingGeometry(RING_INNEN, RING_AUSSEN, 128, 1);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, (r - RING_INNEN) / (RING_AUSSEN - RING_INNEN), 0.5);
  }
  // Unbeleuchtet: Seit dem Ringebenen-Durchgang 2025 steht die Sonne sehr flach zu den Ringen, mit Lichtberechnung
  // wären sie jahrelang fast schwarz
  const ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    map: ringTextur(), color: 0xcccccc, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));
  ring.rotation.x = -Math.PI / 2;
  ring.scale.setScalar(saturn.radius);
  saturn.achse.add(ring);
}

const mond = baueKoerper(MOND, new THREE.MeshLambertMaterial({ map: tex.mond }), planetRadius(MOND.durchmesser));
const MOND_ABSTAND = 1.0; // Darstellung: mittlerer Mondabstand in Szeneneinheiten, unabhängig vom Maßstab

// Asteroidengürtel: zufällige Bahnen zwischen 2,1 und 3,3 AE
const asteroiden = (() => {
  const n = 2500, liste = [];
  for (let i = 0; i < n; i++) {
    liste.push({
      a: 2.1 + Math.pow(Math.random(), 0.8) * 1.2, e: Math.random() * 0.18, I: Math.random() * 14 * DEG,
      w: Math.random() * 2 * Math.PI, O: Math.random() * 2 * Math.PI, M0: Math.random() * 2 * Math.PI,
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const punkte = new THREE.Points(g, new THREE.PointsMaterial({
    size: 1.6, sizeAttenuation: false, color: 0x9a8f80, transparent: true, opacity: 0.8,
  }));
  punkte.visible = false; // Gürtel standardmäßig ausgeblendet
  scene.add(punkte);
  return { liste, punkte, au: new Float32Array(n * 3) };
})();

// Benannte Asteroiden mit eigener Gestalt, Bahnen aus den Horizons-Epochen
const kleine = ASTEROIDEN.map((a, i) => {
  const epochen = ASTEROIDEN_EPOCHEN[a.id];
  const k = baueKoerper(a, new THREE.MeshLambertMaterial({ map: asteroidTextur(a.hell, a.dunkel, 31 + i * 7) }),
    Math.max(planetRadius(a.durchmesser), 0.045), asteroidGeometrie(a, i * 13.7));
  setzeBahn(k, jdWert => elementeKlein(epochen, jdWert), 0.22);
  k.klein = true;
  k.bereich = epochenBereich(epochen);
  return k;
});
const bahnKoerper = [...planeten, ...kleine];

// ─── Beschriftungen ───
const labelEbene = document.getElementById("labels");
for (const k of koerper) {
  const el = document.createElement("button");
  el.className = k.klein ? "label klein" : "label";
  el.type = "button";
  el.textContent = k.daten.name;
  el.style.setProperty("--farbe", k.daten.farbe);
  el.addEventListener("click", () => waehle(k));
  labelEbene.appendChild(el);
  k.label = el;
}

// ─── Zeitsteuerung ───
const TEMPI = [
  { text: "1 Std./s", tage: 1 / 24 },
  { text: "1 Tag/s", tage: 1 },
  { text: "1 Woche/s", tage: 7 },
  { text: "1 Monat/s", tage: 30.4375 },
  { text: "1 Jahr/s", tage: 365.25 },
  { text: "10 Jahre/s", tage: 3652.5 },
];
let jd = jdAusMs(Date.now());
let laeuft = true, richtung = 1, tempo = 1;

const $ = id => document.getElementById(id);
const ui = {
  play: $("btn-play"), zurueck: $("btn-zurueck"), vor: $("btn-vor"), heute: $("btn-heute"),
  tempo: $("tempo"), datum: $("datum"), eingabe: $("datum-eingabe"), aera: $("aera"), kalender: $("kalender"), springen: $("btn-springen"),
  massstab: $("btn-massstab"), bahnen: $("btn-bahnen"), namen: $("btn-namen"), hinweis: $("hinweis"),
  asteroiden: $("btn-asteroiden"), guertel: $("btn-guertel"),
  info: $("info"), infoTitel: $("info-titel"), infoText: $("info-text"), infoWerte: $("info-werte"),
  infoZu: $("info-zu"), infoArt: $("info-art"),
};

function zeigeSteuerung() {
  ui.play.textContent = laeuft ? "⏸" : "▶";
  ui.play.setAttribute("aria-label", laeuft ? "Anhalten" : "Abspielen");
  ui.play.classList.toggle("aktiv", laeuft);
  ui.zurueck.classList.toggle("aktiv", laeuft && richtung < 0);
  ui.vor.classList.toggle("aktiv", laeuft && richtung > 0);
  ui.tempo.textContent = (richtung < 0 ? "− " : "") + TEMPI[tempo].text;
}

// Zurück/Vor: erster Druck setzt die Richtung, jeder weitere erhöht das Tempo
function spule(r) {
  if (laeuft && richtung === r) tempo = Math.min(tempo + 1, TEMPI.length - 1);
  richtung = r;
  laeuft = true;
  zeigeSteuerung();
}

ui.play.addEventListener("click", () => { laeuft = !laeuft; zeigeSteuerung(); synchronisiereEingabe(); });
ui.zurueck.addEventListener("click", () => spule(-1));
ui.vor.addEventListener("click", () => spule(1));
ui.tempo.addEventListener("click", () => { tempo = (tempo + 1) % TEMPI.length; zeigeSteuerung(); });
ui.heute.addEventListener("click", () => { setzeJd(jdAusMs(Date.now())); });

function setzeJd(neu) {
  jd = Math.min(JD_MAX, Math.max(JD_MIN, neu));
  aktualisiereBahnen(true);
  synchronisiereEingabe();
}

// Datum ↔ Text. Jahre ≤ 0 sind astronomisch gezählt: Jahr 0 = 1 v. Chr.
function zerlege(jdWert) {
  const d = new Date(msAusJd(jdWert));
  return { j: d.getUTCFullYear(), m: d.getUTCMonth() + 1, t: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
const zwei = n => String(n).padStart(2, "0");

function datumText(jdWert) {
  const { j, m, t, h, min } = zerlege(jdWert);
  const jahr = j > 0 ? String(j) : `${1 - j} v. Chr.`;
  return `${zwei(t)}.${zwei(m)}.${jahr} · ${zwei(h)}:${zwei(min)} UTC`;
}

function synchronisiereEingabe() {
  if (document.activeElement === ui.eingabe || document.activeElement === ui.aera) return;
  const { j, m, t } = zerlege(jd);
  ui.aera.value = j >= 1 ? "n" : "v";
  ui.eingabe.value = `${String(j >= 1 ? j : 1 - j).padStart(4, "0")}-${zwei(m)}-${zwei(t)}`;
}

function springe() {
  const treffer = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(ui.eingabe.value);
  if (!treffer) { ui.eingabe.focus(); return; }
  const d = new Date(0);
  const jahr = ui.aera.value === "v" ? 1 - treffer[1] : +treffer[1];
  d.setUTCFullYear(jahr, +treffer[2] - 1, +treffer[3]);
  d.setUTCHours(12, 0, 0, 0);
  ui.eingabe.blur();
  ui.aera.blur();
  setzeJd(jdAusMs(d.getTime()));
}
ui.springen.addEventListener("click", springe);
ui.eingabe.addEventListener("keydown", e => { if (e.key === "Enter") springe(); });

// Ansicht
let bahnenSichtbar = true, namenSichtbar = true, kleineSichtbar = true;
ui.massstab.addEventListener("click", () => {
  mixZiel = mixZiel ? 0 : 1;
  ui.massstab.textContent = mixZiel ? "Echte Abstände" : "Gestaucht";
  ui.massstab.classList.toggle("aktiv", mixZiel === 1);
  ui.hinweis.textContent = mixZiel
    ? "Abstände maßstabsgetreu, Größen vergrößert"
    : "Abstände gestaucht (Wurzel), Größen vergrößert";
});
function zeigeBahnen() {
  bahnKoerper.forEach(k => { k.bahn.visible = bahnenSichtbar && (!k.klein || kleineSichtbar); });
}
ui.bahnen.addEventListener("click", () => {
  bahnenSichtbar = !bahnenSichtbar;
  zeigeBahnen();
  ui.bahnen.classList.toggle("aktiv", bahnenSichtbar);
});
ui.asteroiden.addEventListener("click", () => {
  kleineSichtbar = !kleineSichtbar;
  kleine.forEach(k => { k.gruppe.visible = kleineSichtbar; if (!kleineSichtbar) k.label.hidden = true; });
  zeigeBahnen();
  ui.asteroiden.classList.toggle("aktiv", kleineSichtbar);
  if (!kleineSichtbar && fokus?.klein) waehle(null);
});
ui.guertel.addEventListener("click", () => {
  asteroiden.punkte.visible = !asteroiden.punkte.visible;
  ui.guertel.classList.toggle("aktiv", asteroiden.punkte.visible);
});
ui.namen.addEventListener("click", () => {
  namenSichtbar = !namenSichtbar;
  labelEbene.hidden = !namenSichtbar;
  ui.namen.classList.toggle("aktiv", namenSichtbar);
});

document.addEventListener("keydown", e => {
  if (e.target === ui.eingabe || e.target === ui.aera) return;
  if (e.key === " ") { e.preventDefault(); ui.play.click(); }
  else if (e.key === "ArrowLeft") spule(-1);
  else if (e.key === "ArrowRight") spule(1);
  else if (e.key === "Escape") waehle(null);
});

// ─── Auswahl und Kamerafahrt ───
let fokus = null, flug = null;
const letztePos = new THREE.Vector3();

function waehle(k) {
  fokus = k;
  const ziel = k ? k.gruppe.position : new THREE.Vector3();
  const dist = k ? Math.max(k.mesh.scale.x * (k === saturn ? 9 : 6), k.klein ? 0.35 : 1.2) : null;
  const richtungKamera = camera.position.clone().sub(ziel).normalize();
  if (k) richtungKamera.y += 0.45;
  else richtungKamera.set(0, 0.5, 0.86);
  richtungKamera.normalize();
  flug = {
    t: 0,
    vonZiel: controls.target.clone(), vonKamera: camera.position.clone(),
    offset: richtungKamera.multiplyScalar(dist ?? abstand(32) * 1.9),
  };
  letztePos.copy(ziel);
  zeigeInfo();
}

const raycaster = new THREE.Raycaster();
let druck = null;
canvas.addEventListener("pointerdown", e => { druck = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", e => {
  if (!druck || Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 5) return;
  const r = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const treffer = raycaster.intersectObjects(koerper.filter(k => k.gruppe.visible).map(k => k.mesh), false)[0];
  if (treffer) waehle(koerper.find(k => k.mesh === treffer.object));
});
ui.infoZu.addEventListener("click", () => waehle(null));

// ─── Infobox ───
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

function dauerText(stunden) {
  const h = Math.abs(stunden);
  const t = h < 48 ? `${zahl(h, 1)} h` : `${zahl(h / 24, 1)} Tage`;
  return stunden < 0 ? `${t} (rückläufig)` : t;
}

function umlaufText(tage) {
  return tage < 730 ? `${zahl(tage, 1)} Tage` : `${zahl(tage / 365.25, 1)} Jahre`;
}

function lichtzeit(km) {
  const s = km / 299792.458;
  return s < 3600 ? `${zahl(s / 60, 1)} min` : `${zahl(s / 3600, 1)} h`;
}

function zeigeInfo() {
  ui.info.hidden = !fokus;
  if (!fokus) return;
  ui.infoTitel.textContent = fokus.daten.name;
  ui.infoArt.textContent = fokus.daten.art ?? "";
  ui.infoTitel.style.setProperty("--farbe", fokus.daten.farbe);
  ui.infoText.textContent = fokus.daten.text;
  aktualisiereInfoWerte();
}

function aktualisiereInfoWerte() {
  if (!fokus) return;
  const d = fokus.daten, zeilen = [];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const erdeAu = erde.au;
  if (fokus !== sonne) {
    const rSonne = Math.hypot(...fokus.au);
    zeilen.push(["Abstand zur Sonne", `${zahl(rSonne, 3)} AE · ${zahl(rSonne * AE_KM / 1e6, 1)} Mio. km`]);
  }
  if (fokus !== erde) {
    const km = dist(fokus.au, erdeAu) * AE_KM;
    zeilen.push(["Abstand zur Erde", km < 1.5e6 ? `${zahl(km)} km` : `${zahl(km / AE_KM, 3)} AE · ${zahl(km / 1e6, 1)} Mio. km`]);
    zeilen.push(["Licht braucht von dort", lichtzeit(km)]);
  }
  const km = v => v < 10 ? `${zahl(v * 1000)} m` : `${zahl(v)} km`;
  zeilen.push(["Durchmesser", km(d.durchmesser)]);
  const el = fokus.elemente?.(jd);
  const umlauf = d.umlauf ?? (el && 365.25 * Math.pow(el.a, 1.5));
  if (umlauf) zeilen.push([fokus === mond ? "Umlauf um die Erde" : "Umlauf um die Sonne", umlaufText(umlauf)]);
  zeilen.push(["Rotation", dauerText(d.rotation)]);
  if (el) {
    zeilen.push(["Exzentrizität", zahl(el.e, 4)]);
    zeilen.push(["Bahnneigung zur Ekliptik", `${zahl(Math.abs(el.I / DEG), 2)}°`]);
  }
  if (fokus.klein) {
    const [von, bis] = fokus.bereich.map(j => new Date(msAusJd(j)).getUTCFullYear());
    const drin = jd >= fokus.bereich[0] - 3650 && jd <= fokus.bereich[1] + 3650;
    zeilen.push(["Bahndaten", drin ? `${von} bis ${bis}` : `${von} bis ${bis}, Position nur grob`]);
  }
  ui.infoWerte.replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    return [dt, dd];
  }));
}

// ─── Aktualisierung ───
const tmp = new THREE.Vector3();
let letzterMix = -1;

function aktualisiereBahnen(erzwingen = false) {
  for (const p of bahnKoerper) {
    // Die Elemente ändern sich langsam. Planetenbahnen werden jedes Jahr Simulationszeit neu gezeichnet,
    // Asteroidenbahnen jeden Monat, weil nahe Begegnungen sie schneller verändern (Apophis 2029).
    if (erzwingen || Math.abs(jd - p.bahnJd) > (p.klein ? 30 : 365)) {
      p.bahnAu = linieAusElementen(p.elemente(jd), 256);
      p.bahnJd = jd;
      p.bahnNeu = true;
    }
  }
}

const geo = new THREE.Vector3();

function aktualisierePositionen() {
  for (const p of bahnKoerper) {
    p.au = positionAusElementen(p.elemente(jd));
    skaliere(p.au, p.gruppe.position);
    if (p.bahnNeu || mix !== letzterMix) {
      const attr = p.bahn.geometry.attributes.position;
      p.bahnAu.forEach((pt, i) => { skaliere(pt, tmp); attr.setXYZ(i, tmp.x, tmp.y, tmp.z); });
      attr.needsUpdate = true;
      p.bahn.geometry.computeBoundingSphere();
      p.bahnNeu = false;
    }
  }
  // Asteroiden dicht an der Erde (Apophis 2029) aus der vergrößerten Erdkugel herausschieben:
  // Abstand d wird zu √(d² + r²), weit weg ändert sich praktisch nichts
  const rFrei = erde.mesh.scale.x * 1.3;
  for (const k of kleine) {
    geo.subVectors(k.gruppe.position, erde.gruppe.position);
    const d = geo.length();
    if (d > 0 && d < 20) k.gruppe.position.copy(erde.gruppe.position).addScaledVector(geo, Math.sqrt(d * d + rFrei * rFrei) / d);
  }

  // Mond: echte Richtung, Abstand für die Darstellung vergrößert
  const m = mondGeozentrisch(jd);
  mond.au = [erde.au[0] + m[0], erde.au[1] + m[1], erde.au[2] + m[2]];
  const f = MOND_ABSTAND / 0.002569; // 0,002569 AE = mittlerer Mondabstand
  mond.gruppe.position.set(erde.gruppe.position.x + m[0] * f, erde.gruppe.position.y + m[2] * f, erde.gruppe.position.z - m[1] * f);

  // Asteroidengürtel, nur wenn eingeblendet
  if (asteroiden.punkte.visible) {
    const attr = asteroiden.punkte.geometry.attributes.position;
    asteroiden.liste.forEach((a, i) => {
      asteroidPosition(a, jd, asteroiden.au, i * 3);
      skaliere([asteroiden.au[i * 3], asteroiden.au[i * 3 + 1], asteroiden.au[i * 3 + 2]], tmp);
      attr.setXYZ(i, tmp.x, tmp.y, tmp.z);
    });
    attr.needsUpdate = true;
  }

  // Sonne
  const rs = sonnenRadius();
  sonne.mesh.scale.setScalar(rs);
  schein.scale.setScalar(rs * 5);
  letzterMix = mix;
}

function dreheKoerper(tageProSekunde) {
  // Bei hohem Tempo flimmert die Eigenrotation nur noch, dann bleibt sie stehen
  if (Math.abs(tageProSekunde) > 40) return;
  const stunden = (jd - J2000) * 24;
  for (const k of koerper) {
    const phase = (stunden / k.daten.rotation) % 1;
    k.mesh.rotation.y = phase * 2 * Math.PI;
  }
}

function setzeLabels() {
  if (!namenSichtbar) return;
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const proPixel = h / 2 / Math.tan(camera.fov * DEG / 2);
  // Bildschirmposition, Bildschirmradius und Kameraabstand aller Körper
  const schirm = koerper.map(k => {
    const p = tmp.copy(k.gruppe.position).project(camera);
    const dist = camera.position.distanceTo(k.gruppe.position);
    return { x: (p.x + 1) / 2 * b, y: (1 - p.y) / 2 * h, vorne: p.z < 1 && k.gruppe.visible, dist, r: k.mesh.scale.x / dist * proPixel };
  });
  const erdeS = schirm[koerper.indexOf(erde)];
  koerper.forEach((k, i) => {
    const s = schirm[i];
    let sichtbar = s.vorne && k.gruppe.visible;
    // Name ausblenden, wenn ein näherer Körper davor steht
    sichtbar &&= !schirm.some((o, j) => j !== i && o.vorne && o.dist < s.dist && Math.hypot(o.x - s.x, o.y - s.y) < o.r);
    // Mondname nur zeigen, wenn er auf dem Bildschirm genug Abstand zur Erde hat
    if (k === mond) sichtbar &&= Math.hypot(s.x - erdeS.x, s.y - erdeS.y) > 40;
    k.label.hidden = !sichtbar;
    if (sichtbar) k.label.style.transform = `translate(${s.x}px, ${s.y + Math.max(s.r, 3) + 4}px) translateX(-50%)`;
  });
}

function groesse() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", groesse);
groesse();

const glaett = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let letzteZeit = performance.now(), letzteInfo = 0, letztesDatum = "";

function bild(jetzt) {
  const dt = Math.min(Math.max((jetzt - letzteZeit) / 1000, 0), 0.1);
  letzteZeit = jetzt;

  const tageProSekunde = laeuft ? richtung * TEMPI[tempo].tage : 0;
  if (laeuft) {
    jd += tageProSekunde * dt;
    if (jd <= JD_MIN || jd >= JD_MAX) {
      jd = Math.min(JD_MAX, Math.max(JD_MIN, jd));
      laeuft = false;
      zeigeSteuerung();
      synchronisiereEingabe();
    }
  }

  // Maßstab überblenden; ohne Fokus zoomt die Kamera mit
  if (mix !== mixZiel) {
    const alt = abstand(32);
    mix += Math.sign(mixZiel - mix) * Math.min(Math.abs(mixZiel - mix), dt * 1.2);
    if (!fokus && !flug) {
      const faktor = abstand(32) / alt;
      camera.position.sub(controls.target).multiplyScalar(faktor).add(controls.target);
    }
  }

  aktualisiereBahnen();
  aktualisierePositionen();
  dreheKoerper(tageProSekunde);

  // Kamera: erst Flug zum Ziel, danach mitführen
  const zielPos = fokus ? fokus.gruppe.position : tmp.set(0, 0, 0);
  if (flug) {
    flug.t = Math.min(flug.t + dt / 1.2, 1);
    const e = glaett(flug.t);
    controls.target.lerpVectors(flug.vonZiel, zielPos, e);
    camera.position.lerpVectors(flug.vonKamera, zielPos.clone().add(flug.offset), e);
    if (flug.t >= 1) flug = null;
  } else if (fokus) {
    const delta = zielPos.clone().sub(letztePos);
    camera.position.add(delta);
    controls.target.add(delta);
  }
  letztePos.copy(zielPos);
  controls.update();

  const text = datumText(jd);
  if (text !== letztesDatum) {
    ui.datum.textContent = text; letztesDatum = text;
    ui.kalender.textContent = kalenderHinweis(jd);
  }
  if (jetzt - letzteInfo > 250) { aktualisiereInfoWerte(); letzteInfo = jetzt; }

  renderer.render(scene, camera);
  setzeLabels();
  requestAnimationFrame(bild);
}

aktualisiereBahnen(true);
zeigeSteuerung();
synchronisiereEingabe();
requestAnimationFrame(bild);
