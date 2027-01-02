import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { erzeugeTexturen, scheinTextur } from "../sonnensystem/texturen.js";
import { kalenderHinweis } from "../sonnensystem/bahnen.js";
import {
  sonne, mond, knoten, kartesisch, jdAusMs, msAusJd, naechsteFinsternis, naechstePhase, finsternisseZwischen,
  ERDRADIUS_KM, MONDRADIUS_KM, SONNENRADIUS_KM, NEIGUNG_MONDBAHN, SCHIEFE,
} from "./rechnung.js";

const DEG = Math.PI / 180;
const JD_MIN = 2086302.5; // 1. Januar 1000
const JD_MAX = 2817151.5; // 31. Dezember 3000

// Szene: geozentrisch, Ekliptik des Datums, Einheit Erdradius. three.js: y = Ekliptikpol.
const R_MOND = MONDRADIUS_KM / ERDRADIUS_KM;
const R_SONNE = SONNENRADIUS_KM / ERDRADIUS_KM;
const SONNE_BILD = 1800; // dargestellte Entfernung der Sonne (nicht maßstäblich)
const vek = ([x, y, z], out = new THREE.Vector3()) => out.set(x, z, -y);

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 8000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.6;
controls.maxDistance = 2500;

// Hintergrundsterne
{
  const n = 3000, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = Math.random() * 2 - 1, phi = Math.random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    pos.set([6000 * r * Math.cos(phi), 6000 * z, 6000 * r * Math.sin(phi)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.2, sizeAttenuation: false, color: 0x8890a0 })));
}

// ─── Körper mit echter Schattenrechnung ───
// Für jeden Bildpunkt wird berechnet, welcher Teil der Sonnenscheibe vom anderen Körper verdeckt wird.
// Daraus ergeben sich Kern- und Halbschatten von selbst, mit den echten Größen und Entfernungen.
const SCHATTEN_GLSL = /* glsl */ `
  uniform vec3 sonnePos;
  uniform float sonneR;
  uniform vec3 verdeckerPos;
  uniform float verdeckerR;
  // Anteil der Scheibe r1, der von Scheibe r2 im Winkelabstand d verdeckt wird
  float bedeckt(float r1, float r2, float d) {
    if (d >= r1 + r2) return 0.0;
    if (d <= abs(r2 - r1)) return r2 >= r1 ? 1.0 : (r2 * r2) / (r1 * r1);
    float a = acos(clamp((d * d + r1 * r1 - r2 * r2) / (2.0 * d * r1), -1.0, 1.0));
    float b = acos(clamp((d * d + r2 * r2 - r1 * r1) / (2.0 * d * r2), -1.0, 1.0));
    float flaeche = r1 * r1 * (a - 0.5 * sin(2.0 * a)) + r2 * r2 * (b - 0.5 * sin(2.0 * b));
    return flaeche / (3.14159265 * r1 * r1);
  }
  float sonnenlicht(vec3 p) {
    vec3 ds = sonnePos - p, dk = verdeckerPos - p;
    float dS = length(ds), dK = length(dk);
    if (dot(ds, dk) <= 0.0) return 1.0;
    vec3 a = ds / dS, b = dk / dK;
    float abstand = atan(length(cross(a, b)), dot(a, b));
    return 1.0 - bedeckt(asin(sonneR / dS), asin(verdeckerR / dK), abstand);
  }
`;

function koerperMaterial(map, blutmond) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      sonnePos: { value: new THREE.Vector3() }, sonneR: { value: R_SONNE },
      verdeckerPos: { value: new THREE.Vector3() }, verdeckerR: { value: 1 },
      blutmond: { value: blutmond ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal, vPos;
      varying vec2 vUv;
      void main() {
        vec4 welt = modelMatrix * vec4(position, 1.0);
        vPos = welt.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * welt;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float blutmond;
      varying vec3 vNormal, vPos;
      varying vec2 vUv;
      ${SCHATTEN_GLSL}
      void main() {
        vec3 farbe = texture2D(map, vUv).rgb;
        float lambert = max(dot(normalize(vNormal), normalize(sonnePos - vPos)), 0.0);
        float licht = sonnenlicht(vPos);
        // Im Kernschatten der Erde bleibt der Mond schwach rot: Die Erdatmosphäre lenkt rotes Licht hinein
        vec3 rot = vec3(0.55, 0.16, 0.07) * blutmond * (1.0 - licht) * 0.35;
        vec3 col = farbe * (lambert * (licht + rot) + 0.025);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

const tex = erzeugeTexturen();
const kugel = new THREE.SphereGeometry(1, 96, 48);

const erde = (() => {
  const gruppe = new THREE.Group();
  // Himmelsnordpol in Ekliptikkoordinaten: Länge 90°, Breite 90° − Schiefe
  gruppe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vek(kartesisch(90, 90 - SCHIEFE, 1)));
  const mesh = new THREE.Mesh(kugel, koerperMaterial(tex.erde, false));
  gruppe.add(mesh);
  scene.add(gruppe);
  return { gruppe, mesh };
})();

const mondKoerper = (() => {
  const mesh = new THREE.Mesh(kugel, koerperMaterial(tex.mond, true));
  mesh.scale.setScalar(R_MOND);
  scene.add(mesh);
  return { mesh };
})();
erde.mesh.material.uniforms.verdeckerR.value = R_MOND;
mondKoerper.mesh.material.uniforms.verdeckerR.value = 1;

const sonneKoerper = (() => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(28, 48, 24), new THREE.MeshBasicMaterial({ map: tex.sonne }));
  const schein = new THREE.Sprite(new THREE.SpriteMaterial({
    map: scheinTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  schein.scale.setScalar(170);
  mesh.add(schein);
  scene.add(mesh);
  return { mesh };
})();

// ─── Ekliptik, Mondbahn, Knotenlinie, Sonnenrichtung ───
{
  const scheibe = new THREE.Mesh(new THREE.CircleGeometry(95, 128), new THREE.MeshBasicMaterial({
    color: 0xf5c46b, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false,
  }));
  scheibe.rotation.x = -Math.PI / 2;
  scene.add(scheibe);
  const rand = [];
  for (let i = 0; i <= 256; i++) {
    const w = i / 256 * 2 * Math.PI;
    rand.push(new THREE.Vector3(95 * Math.cos(w), 0, 95 * Math.sin(w)));
  }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rand), new THREE.LineBasicMaterial({
    color: 0xf5c46b, transparent: true, opacity: 0.25,
  })));
}

const bahn = (() => {
  const n = 360;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
  const linie = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 }));
  scene.add(linie);
  // Lote von der Mondbahn auf die Ekliptik: zeigen, wie weit der Mond darüber oder darunter steht
  const lote = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    color: 0x9fb4ff, transparent: true, opacity: 0.22,
  }));
  lote.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(36 * 2 * 3), 3));
  scene.add(lote);
  return { linie, lote, n };
})();

const mondLot = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0xe8e6e0, transparent: true, opacity: 0.75 }));
scene.add(mondLot);
const knotenLinie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineDashedMaterial({ color: 0x9fb4ff, dashSize: 2, gapSize: 1.4, transparent: true, opacity: 0.8 }));
scene.add(knotenLinie);
const sonnenLinie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineDashedMaterial({ color: 0xf5c46b, dashSize: 3, gapSize: 2, transparent: true, opacity: 0.5 }));
scene.add(sonnenLinie);

// ─── Schattenkegel ───
// Kegel entlang +y mit Spitze bei y = länge, Basis mit Radius r bei y = 0
function kegel(farbe, deckkraft) {
  const geo = new THREE.CylinderGeometry(0, 1, 1, 64, 1, true);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: farbe, transparent: true, opacity: deckkraft, side: THREE.DoubleSide, depthWrite: false,
  }));
  scene.add(mesh);
  return mesh;
}
function stumpf(farbe, deckkraft) { // Halbschatten: weitet sich vom Körper weg
  const geo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
  geo.translate(0, 0.5, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: farbe, transparent: true, opacity: deckkraft, side: THREE.DoubleSide, depthWrite: false,
  }));
  scene.add(mesh);
  return mesh;
}
const schatten = {
  erdeKern: kegel(0x7d93c8, 0.16), erdeHalb: stumpf(0x7d93c8, 0.06),
  mondKern: kegel(0x7d93c8, 0.22), mondHalb: stumpf(0x7d93c8, 0.07),
};
const Y = new THREE.Vector3(0, 1, 0);

// Kegel ausrichten: Basis am Körper, Achse weg von der Sonne
function setzeKegel(mesh, basis, richtung, rBasis, laenge) {
  mesh.position.copy(basis);
  mesh.quaternion.setFromUnitVectors(Y, richtung);
  mesh.scale.set(rBasis, laenge, rBasis);
}
// Stumpf: Radius r0 am Körper, r1 nach der Länge laenge. CylinderGeometry hat oben radiusTop, unten radiusBottom.
function setzeStumpf(mesh, basis, richtung, r0, r1, laenge) {
  const geo = mesh.geometry, pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) > 0.5 ? 1 : 0;
    const r = y ? r1 : r0;
    const w = Math.atan2(pos.getZ(i), pos.getX(i));
    pos.setXYZ(i, r * Math.cos(w), y * laenge, r * Math.sin(w));
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  mesh.position.copy(basis);
  mesh.quaternion.setFromUnitVectors(Y, richtung);
}

// ─── Beschriftungen ───
const labelEbene = document.getElementById("labels");
function label(text, klasse = "") {
  const el = document.createElement("span");
  el.className = `label ${klasse}`;
  el.textContent = text;
  labelEbene.appendChild(el);
  return el;
}
const labels = {
  erde: { el: label("Erde"), pos: new THREE.Vector3(), r: 1 },
  mond: { el: label("Mond"), pos: new THREE.Vector3(), r: R_MOND },
  sonne: { el: label("Sonne (nicht maßstäblich)"), pos: new THREE.Vector3(), r: 28 },
  zurSonne: { el: label("Richtung Sonne", "knoten sonnenrichtung"), pos: new THREE.Vector3(), r: 0 },
  auf: { el: label("☊ aufsteigender Knoten", "knoten"), pos: new THREE.Vector3(), r: 0 },
  ab: { el: label("☋ absteigender Knoten", "knoten"), pos: new THREE.Vector3(), r: 0 },
};
labels.erde.el.style.setProperty("--farbe", "#6fa8ff");
labels.mond.el.style.setProperty("--farbe", "#d8d6d0");
labels.sonne.el.style.setProperty("--farbe", "#ffd36b");

// ─── Zeit ───
const TEMPI = [
  { text: "1 Min./s", tage: 1 / 1440 },
  { text: "10 Min./s", tage: 10 / 1440 },
  { text: "1 Std./s", tage: 1 / 24 },
  { text: "6 Std./s", tage: 0.25 },
  { text: "1 Tag/s", tage: 1 },
  { text: "1 Woche/s", tage: 7 },
  { text: "1 Monat/s", tage: 30.4375 },
];
let jd = jdAusMs(Date.now());
let laeuft = true, richtung = 1, tempo = 4;

const $ = id => document.getElementById(id);
const ui = {
  play: $("btn-play"), zurueck: $("btn-zurueck"), vor: $("btn-vor"), tempo: $("tempo"), datum: $("datum"),
  kalender: $("kalender"),
  eingabe: $("datum-eingabe"), springen: $("btn-springen"), heute: $("btn-heute"),
  finZurueck: $("btn-fin-zurueck"), finVor: $("btn-fin-vor"), neumond: $("btn-neumond"), vollmond: $("btn-vollmond"),
  sonnefest: $("btn-sonnefest"), schatten: $("btn-schatten"), namen: $("btn-namen"),
  werte: $("werte"), liste: $("liste"),
  blickSonne: $("blick-sonne"), blickSchatten: $("blick-schatten"),
};

function zeigeSteuerung() {
  ui.play.textContent = laeuft ? "⏸" : "▶";
  ui.play.setAttribute("aria-label", laeuft ? "Anhalten" : "Abspielen");
  ui.play.classList.toggle("aktiv", laeuft);
  ui.zurueck.classList.toggle("aktiv", laeuft && richtung < 0);
  ui.vor.classList.toggle("aktiv", laeuft && richtung > 0);
  ui.tempo.textContent = (richtung < 0 ? "− " : "") + TEMPI[tempo].text;
}
function spule(r) {
  if (laeuft && richtung === r) tempo = Math.min(tempo + 1, TEMPI.length - 1);
  richtung = r;
  laeuft = true;
  zeigeSteuerung();
}
function setzeJd(neu, anhalten = false) {
  jd = Math.min(JD_MAX, Math.max(JD_MIN, neu));
  if (anhalten) { laeuft = false; zeigeSteuerung(); }
  synchronisiereEingabe();
  aktualisiereListe();
}

ui.play.addEventListener("click", () => { laeuft = !laeuft; zeigeSteuerung(); synchronisiereEingabe(); });
ui.zurueck.addEventListener("click", () => spule(-1));
ui.vor.addEventListener("click", () => spule(1));
ui.tempo.addEventListener("click", () => { tempo = (tempo + 1) % TEMPI.length; zeigeSteuerung(); });
ui.heute.addEventListener("click", () => setzeJd(jdAusMs(Date.now())));

// Sprünge halten an, damit man den Moment in Ruhe ansehen kann
function springeZuFinsternis(f) {
  if (!f) return;
  setzeJd(f.zeit, true);
  tempo = 2; // 1 Std./s, damit man den Verlauf sieht, wenn man wieder startet
  zeigeSteuerung();
  if (f.art === "mond") waehleAnsicht("mond");
  else waehleAnsicht("erde");
}
ui.finVor.addEventListener("click", () => springeZuFinsternis(naechsteFinsternis(jd, 1)));
ui.finZurueck.addEventListener("click", () => springeZuFinsternis(naechsteFinsternis(jd, -1)));
ui.neumond.addEventListener("click", () => setzeJd(naechstePhase(jd, 0), true));
ui.vollmond.addEventListener("click", () => setzeJd(naechstePhase(jd, 0.5), true));

const zwei = n => String(n).padStart(2, "0");
function zerlege(jdWert) {
  const d = new Date(msAusJd(jdWert));
  return { j: d.getUTCFullYear(), m: d.getUTCMonth() + 1, t: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
function datumText(jdWert, mitZeit = true) {
  const { j, m, t, h, min } = zerlege(jdWert);
  return `${zwei(t)}.${zwei(m)}.${j}` + (mitZeit ? ` · ${zwei(h)}:${zwei(min)} UT` : "");
}
function synchronisiereEingabe() {
  if (document.activeElement === ui.eingabe) return;
  const { j, m, t } = zerlege(jd);
  ui.eingabe.value = `${String(j).padStart(4, "0")}-${zwei(m)}-${zwei(t)}`;
}
function springe() {
  const treffer = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(ui.eingabe.value);
  if (!treffer) { ui.eingabe.focus(); return; }
  const d = new Date(0);
  d.setUTCFullYear(+treffer[1], +treffer[2] - 1, +treffer[3]);
  d.setUTCHours(12, 0, 0, 0);
  ui.eingabe.blur();
  setzeJd(jdAusMs(d.getTime()));
}
ui.springen.addEventListener("click", springe);
ui.eingabe.addEventListener("keydown", e => { if (e.key === "Enter") springe(); });

// Ansicht
let sonneFest = true, namenAn = true;
const umschalten = (knopf, wenn) => knopf.addEventListener("click", () => wenn(knopf.classList.toggle("aktiv")));
umschalten(ui.sonnefest, an => { sonneFest = an; });
umschalten(ui.schatten, an => { Object.values(schatten).forEach(m => { m.visible = an; }); });
umschalten(ui.namen, an => { namenAn = an; labelEbene.hidden = !an; });

document.addEventListener("keydown", e => {
  if (e.target === ui.eingabe || e.target.tagName === "SUMMARY") return;
  if (e.key === " ") { e.preventDefault(); ui.play.click(); }
  else if (e.key === "ArrowLeft") spule(-1);
  else if (e.key === "ArrowRight") spule(1);
});

// ─── Kamera ───
// Ansichten werden relativ zur Sonnenrichtung festgelegt. „mond“ und „erde“ führen die Kamera mit.
let fokus = null, flug = null;
const zustand = { sonneDir: new THREE.Vector3(1, 0, 0), mondPos: new THREE.Vector3(60, 0, 0) };

function ansichtZiel(name) {
  const s = zustand.sonneDir, seite = new THREE.Vector3().crossVectors(Y, s).normalize(); // senkrecht zur Sonne in der Ekliptik
  switch (name) {
    case "oben": return { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(0, 175, 0).addScaledVector(s, -0.01), fokus: null };
    case "hinten": return { ziel: new THREE.Vector3(), kamera: s.clone().multiplyScalar(-150).add(new THREE.Vector3(0, 22, 0)), fokus: null };
    case "erde": return { ziel: new THREE.Vector3(), kamera: s.clone().multiplyScalar(6).addScaledVector(seite, 1.5).add(new THREE.Vector3(0, 1.2, 0)), fokus: "erde" };
    case "mond": {
      const m = zustand.mondPos, zurErde = m.clone().negate().normalize();
      return { ziel: m.clone(), kamera: m.clone().addScaledVector(zurErde, 3.2).addScaledVector(seite, 0.8).add(new THREE.Vector3(0, 0.5, 0)), fokus: "mond" };
    }
    default: return { ziel: new THREE.Vector3(), kamera: seite.multiplyScalar(135).add(new THREE.Vector3(0, 1.5, 0)), fokus: null };
  }
}
function waehleAnsicht(name) {
  const a = ansichtZiel(name);
  fokus = a.fokus;
  flug = { t: 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone(), name };
  document.querySelectorAll(".ansicht").forEach(b => b.classList.toggle("aktiv", b.id === `ansicht-${name}`));
}
for (const name of ["seite", "oben", "hinten", "erde", "mond"]) {
  $(`ansicht-${name}`).addEventListener("click", () => waehleAnsicht(name));
}
controls.addEventListener("start", () => {
  document.querySelectorAll(".ansicht").forEach(b => b.classList.remove("aktiv"));
});

// ─── Anzeige: Werte, Himmelsausschnitte, Liste ───
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const winkel = x => ((x % 360) + 540) % 360 - 180; // auf −180…180

function phasenName(elong) {
  const e = ((elong % 360) + 360) % 360;
  if (e < 6 || e > 354) return "Neumond";
  if (e < 84) return "zunehmende Sichel";
  if (e < 96) return "erstes Viertel";
  if (e < 174) return "zunehmender Mond";
  if (e < 186) return "Vollmond";
  if (e < 264) return "abnehmender Mond";
  if (e < 276) return "letztes Viertel";
  return "abnehmende Sichel";
}

const ART = {
  sonne: { total: "Totale Sonnenfinsternis", "ringförmig": "Ringförmige Sonnenfinsternis", hybrid: "Hybride Sonnenfinsternis", partiell: "Partielle Sonnenfinsternis" },
  mond: { total: "Totale Mondfinsternis", partiell: "Partielle Mondfinsternis", halbschatten: "Halbschatten-Mondfinsternis" },
};
const finsternisName = f => ART[f.art][f.typ] + (f.zentral === false && f.typ !== "partiell" ? " (nicht zentral)" : "");
const tageText = t => {
  const a = Math.abs(t);
  const txt = a < 1 ? `${zahl(a * 24, 0)} Std.` : `${zahl(a, 0)} ${Math.round(a) === 1 ? "Tag" : "Tagen"}`;
  return t >= 0 ? `in ${txt}` : `vor ${txt}`;
};

let naechste = null, vorige = null, listeJd = -Infinity;
function aktualisiereListe() {
  naechste = naechsteFinsternis(jd, 1);
  vorige = naechsteFinsternis(jd, -1);
  listeJd = jd;
  const liste = finsternisseZwischen(jd - 0.5, jd + 6 * 365.25).slice(0, 12);
  ui.liste.replaceChildren(...liste.map(f => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<span></span><span></span>`;
    b.children[0].textContent = finsternisName(f);
    b.children[1].textContent = datumText(f.zeit, false);
    b.addEventListener("click", () => springeZuFinsternis(f));
    li.appendChild(b);
    return li;
  }));
}

let letzteWerte = 0;
function aktualisiereWerte(d) {
  const zeilen = [];
  const elong = winkel(d.mond.lambda - d.sonne.lambda);
  const beleuchtet = (1 - Math.cos(Math.abs(elong) * DEG)) / 2;
  zeilen.push(["Mondphase", `${phasenName(elong + 360)}, ${zahl(beleuchtet * 100, 0)} % beleuchtet`]);
  const b = d.mond.beta;
  zeilen.push(["Mond über/unter der Ekliptik", `${b >= 0 ? "+" : "−"}${zahl(Math.abs(b), 2)}° ${b >= 0 ? "nördlich" : "südlich"}`]);
  zeilen.push(["Abstand Erde–Mond", `${zahl(d.mond.km, 0)} km`]);
  // Winkelabstand der Sonne von der Knotenlinie (beide Knoten zählen)
  const zumKnoten = Math.abs(winkel(d.sonne.lambda - d.knoten));
  const abstand = Math.min(zumKnoten, 180 - zumKnoten);
  const saison = abstand < 18.5;
  zeilen.push(["Sonne von der Knotenlinie", `${zahl(abstand, 1)}°` + (saison ? " · Finsternis-Saison" : ""), saison]);
  if (naechste) zeilen.push(["Nächste Finsternis", `${finsternisName(naechste)}, ${datumText(naechste.zeit)} (${tageText(naechste.zeit - jd)})`]);
  // Läuft gerade eine Finsternis? (innerhalb der halben Dauer um das Maximum)
  for (const f of [vorige, naechste]) {
    if (!f) continue;
    const halb = f.art === "mond" ? f.dauer.halbschatten / 2 / 1440 : 2 / 24;
    if (Math.abs(jd - f.zeit) < halb) zeilen.unshift(["Gerade", `${finsternisName(f)}, Maximum ${datumText(f.zeit)}`, true]);
  }
  ui.werte.replaceChildren(...zeilen.flatMap(([k, v, hervor]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    if (hervor) dd.className = "saison";
    return [dt, dd];
  }));
}

// Himmelsausschnitte 5° × 5° um die Sonne bzw. um den Erdschatten, vom Erdmittelpunkt aus
const FELD = 5; // Grad über die Breite
function zeichneBlick(cv, mitteLambda, mitteBeta, scheiben, mond) {
  const ctx = cv.getContext("2d"), w = cv.width, h = cv.height, pro = w / FELD;
  ctx.clearRect(0, 0, w, h);
  // Ekliptik als waagrechte Linie
  ctx.strokeStyle = "rgba(245,196,107,0.35)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(0, h / 2 + mitteBeta * pro); ctx.lineTo(w, h / 2 + mitteBeta * pro); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(245,196,107,0.6)";
  ctx.font = "10px system-ui, sans-serif";
  ctx.fillText("Ekliptik", 4, h / 2 + mitteBeta * pro - 4);
  // Osten links, wie am Himmel mit Blick nach Süden
  const xy = (dl, b) => [w / 2 - dl * pro, h / 2 - (b - mitteBeta) * pro];
  for (const sch of scheiben) {
    const [x, y] = xy(0, mitteBeta);
    ctx.beginPath(); ctx.arc(x, y, sch.r * pro, 0, 2 * Math.PI);
    ctx.fillStyle = sch.fuellung; ctx.fill();
    if (sch.rand) { ctx.strokeStyle = sch.rand; ctx.stroke(); }
  }
  const dl = winkel(mond.lambda - mitteLambda) * Math.cos(mond.beta * DEG);
  const [mx, my] = xy(dl, mond.beta);
  const rm = mond.r * pro;
  if (mx < -rm || mx > w + rm || my < -rm || my > h + rm) {
    // Mond außerhalb: Pfeil am Rand mit Abstand
    const ang = Math.atan2(my - h / 2, mx - w / 2);
    const ex = w / 2 + Math.cos(ang) * (w / 2 - 14), ey = h / 2 + Math.sin(ang) * (h / 2 - 14);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.fillStyle = "#c9cdd6";
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.fill();
    ctx.restore();
    const abst = Math.hypot(dl, mond.beta - mitteBeta);
    ctx.fillStyle = "#c9cdd6"; ctx.textAlign = "center";
    // Text auf der dem Pfeil gegenüberliegenden Seite
    ctx.fillText(`Mond ${zahl(abst, 0)}° entfernt`, w / 2, Math.sin(ang) > 0 ? 14 : h - 8);
    ctx.textAlign = "left";
    return;
  }
  mond.zeichne(ctx, mx, my, rm, pro, xy);
}

function zeichneHimmel(d) {
  const sonneR = Math.asin(SONNENRADIUS_KM / d.sonne.km) / DEG;
  const mondR = Math.asin(MONDRADIUS_KM / d.mond.km) / DEG;
  const piM = Math.asin(ERDRADIUS_KM / d.mond.km) / DEG, piS = Math.asin(ERDRADIUS_KM / d.sonne.km) / DEG;
  // Erdschatten am Ort des Mondes, um 2 % vergrößert wegen der Erdatmosphäre (Danjon)
  const kern = 1.02 * (piM + piS - sonneR), halb = 1.02 * (piM + piS + sonneR);

  zeichneBlick(ui.blickSonne, d.sonne.lambda, 0, [{ r: sonneR, fuellung: "#ffd75e" }], {
    lambda: d.mond.lambda, beta: d.mond.beta, r: mondR,
    zeichne(ctx, x, y, r) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = "#11131a"; ctx.fill();
      ctx.strokeStyle = "rgba(200,205,215,0.6)"; ctx.stroke();
    },
  });
  const schattenL = d.sonne.lambda + 180;
  zeichneBlick(ui.blickSchatten, schattenL, 0, [
    { r: halb, fuellung: "rgba(125,147,200,0.10)", rand: "rgba(125,147,200,0.45)" },
    { r: kern, fuellung: "rgba(125,147,200,0.22)", rand: "rgba(125,147,200,0.7)" },
  ], {
    lambda: d.mond.lambda, beta: d.mond.beta, r: mondR,
    zeichne(ctx, x, y, r, pro, xy) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.clip();
      ctx.fillStyle = "#d9d6cf"; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      const [sx, sy] = xy(0, 0);
      ctx.beginPath(); ctx.arc(sx, sy, halb * pro, 0, 2 * Math.PI);
      ctx.fillStyle = "rgba(20,24,40,0.45)"; ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, kern * pro, 0, 2 * Math.PI);
      ctx.fillStyle = "rgba(90,25,12,0.85)"; ctx.fill();
      ctx.restore();
    },
  });
}

// ─── Aktualisierung ───
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let letzteSonnenLaenge = null;

function berechne() {
  const s = sonne(jd), m = mond(jd), om = knoten(jd);
  return { sonne: s, mond: m, knoten: om };
}

function aktualisiereSzene(d) {
  // Sonne: echte Position für die Schattenrechnung, dargestellte Position für das Bild
  const sonneDir = vek(kartesisch(d.sonne.lambda, 0, 1)).normalize();
  zustand.sonneDir.copy(sonneDir);
  const sonneEcht = sonneDir.clone().multiplyScalar(d.sonne.km / ERDRADIUS_KM);
  sonneKoerper.mesh.position.copy(sonneDir).multiplyScalar(SONNE_BILD);

  const mondPos = vek(kartesisch(d.mond.lambda, d.mond.beta, d.mond.km / ERDRADIUS_KM));
  zustand.mondPos.copy(mondPos);
  const lp = mondLot.geometry.attributes.position;
  lp.setXYZ(0, mondPos.x, mondPos.y, mondPos.z); lp.setXYZ(1, mondPos.x, 0, mondPos.z);
  lp.needsUpdate = true;
  mondLot.geometry.computeBoundingSphere();
  mondKoerper.mesh.position.copy(mondPos);
  mondKoerper.mesh.lookAt(0, 0, 0); // gebundene Rotation: immer dieselbe Seite zur Erde

  // Erddrehung nach Sternzeit (nur der Anschauung halber, die Kontinente sind nicht echt)
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545);
  erde.mesh.rotation.y = (gmst % 360) * DEG;

  const eu = erde.mesh.material.uniforms, mu = mondKoerper.mesh.material.uniforms;
  eu.sonnePos.value.copy(sonneEcht); eu.verdeckerPos.value.copy(mondPos);
  mu.sonnePos.value.copy(sonneEcht); mu.verdeckerPos.value.set(0, 0, 0);

  // Mondbahn mit der momentanen Entfernung, damit der Mond auf ihr sitzt
  const r = d.mond.km / ERDRADIUS_KM, i = NEIGUNG_MONDBAHN;
  const pos = bahn.linie.geometry.attributes.position, col = bahn.linie.geometry.attributes.color;
  const lote = bahn.lote.geometry.attributes.position;
  for (let k = 0; k <= bahn.n; k++) {
    const u = k / bahn.n * 360;
    const beta = Math.asin(Math.sin(i * DEG) * Math.sin(u * DEG)) / DEG;
    const lambda = d.knoten + Math.atan2(Math.cos(i * DEG) * Math.sin(u * DEG), Math.cos(u * DEG)) / DEG;
    vek(kartesisch(lambda, beta, r), tmp);
    pos.setXYZ(k, tmp.x, tmp.y, tmp.z);
    // über der Ekliptik hell, darunter gedämpft
    const hell = beta >= 0 ? 1 : 0.45;
    col.setXYZ(k, 0.62 * hell, 0.7 * hell, 1.0 * hell);
    if (k % 10 === 0 && k < bahn.n) {
      const j = k / 10;
      lote.setXYZ(j * 2, tmp.x, tmp.y, tmp.z);
      lote.setXYZ(j * 2 + 1, tmp.x, 0, tmp.z);
    }
  }
  pos.needsUpdate = col.needsUpdate = lote.needsUpdate = true;
  bahn.linie.geometry.computeBoundingSphere();
  bahn.lote.geometry.computeBoundingSphere();

  // Knotenlinie und Knotenbeschriftung
  const kn = vek(kartesisch(d.knoten, 0, 1));
  const kp = knotenLinie.geometry.attributes.position;
  kp.setXYZ(0, kn.x * -78, 0, kn.z * -78); kp.setXYZ(1, kn.x * 78, 0, kn.z * 78);
  kp.needsUpdate = true;
  knotenLinie.computeLineDistances();
  labels.auf.pos.copy(kn).multiplyScalar(80);
  labels.ab.pos.copy(kn).multiplyScalar(-80);

  const sp = sonnenLinie.geometry.attributes.position;
  sp.setXYZ(0, 0, 0, 0); sp.setXYZ(1, sonneDir.x * 100, sonneDir.y * 100, sonneDir.z * 100);
  sp.needsUpdate = true;
  sonnenLinie.computeLineDistances();
  labels.zurSonne.pos.copy(sonneDir).multiplyScalar(62);

  // Schattenkegel aus den echten Größen
  const anti = sonneDir.clone().negate();
  const dS = d.sonne.km / ERDRADIUS_KM;
  const lKernErde = dS / (R_SONNE - 1); // Länge des Erdkernschattens
  setzeKegel(schatten.erdeKern, new THREE.Vector3(), anti, 1, lKernErde);
  setzeStumpf(schatten.erdeHalb, new THREE.Vector3(), anti, 1, 1 + 120 * (R_SONNE + 1) / dS, 120);
  const dSM = sonneEcht.distanceTo(mondPos);
  const antiM = mondPos.clone().sub(sonneEcht).normalize();
  const lKernMond = dSM * R_MOND / (R_SONNE - R_MOND);
  setzeKegel(schatten.mondKern, mondPos, antiM, R_MOND, lKernMond);
  setzeStumpf(schatten.mondHalb, mondPos, antiM, R_MOND, R_MOND + 70 * (R_SONNE + R_MOND) / dSM, 70);

  labels.erde.pos.set(0, 0, 0);
  labels.mond.pos.copy(mondPos);
  labels.sonne.pos.copy(sonneKoerper.mesh.position);

  // „Sonne fest“: Kamera um die Ekliptikachse mitdrehen
  if (letzteSonnenLaenge !== null && sonneFest) {
    const dl = winkel(d.sonne.lambda - letzteSonnenLaenge) * DEG;
    // Länge wächst gegen den Uhrzeigersinn um +z der Ekliptik = +y in three.js
    camera.position.applyAxisAngle(Y, dl);
    controls.target.applyAxisAngle(Y, dl);
    if (flug) { flug.vonKamera.applyAxisAngle(Y, dl); flug.vonZiel.applyAxisAngle(Y, dl); }
  }
  letzteSonnenLaenge = d.sonne.lambda;
}

function setzeLabels() {
  if (!namenAn) return;
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const proPixel = h / 2 / Math.tan(camera.fov * DEG / 2);
  for (const l of Object.values(labels)) {
    const p = tmp.copy(l.pos).project(camera);
    const sichtbar = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
    l.el.hidden = !sichtbar;
    if (!sichtbar) continue;
    const rPx = l.r / camera.position.distanceTo(l.pos) * proPixel;
    l.el.style.transform = `translate(${(p.x + 1) / 2 * b}px, ${(1 - p.y) / 2 * h + Math.max(rPx, 2) + 4}px) translateX(-50%)`;
  }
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
let letzteZeit = performance.now(), letztesDatum = "";
const letzterFokus = new THREE.Vector3();

function bild(jetzt) {
  const dt = Math.min(Math.max((jetzt - letzteZeit) / 1000, 0), 0.1);
  letzteZeit = jetzt;
  if (laeuft) {
    jd += richtung * TEMPI[tempo].tage * dt;
    if (jd <= JD_MIN || jd >= JD_MAX) {
      jd = Math.min(JD_MAX, Math.max(JD_MIN, jd));
      laeuft = false;
      zeigeSteuerung();
    }
  }

  const d = berechne();
  aktualisiereSzene(d);
  if ((naechste && jd > naechste.zeit) || (vorige && jd < vorige.zeit) || Math.abs(jd - listeJd) > 30) aktualisiereListe();

  // Kamera: Flug zur Ansicht, danach dem Fokus folgen
  const fokusPos = fokus === "mond" ? zustand.mondPos : tmp2.set(0, 0, 0);
  if (flug) {
    flug.t = Math.min(flug.t + dt / 1.3, 1);
    const a = ansichtZiel(flug.name), e = glaett(flug.t);
    controls.target.lerpVectors(flug.vonZiel, a.ziel, e);
    camera.position.lerpVectors(flug.vonKamera, a.kamera, e);
    if (flug.t >= 1) flug = null;
  } else if (fokus === "mond") {
    const delta = tmp.copy(fokusPos).sub(letzterFokus);
    camera.position.add(delta);
    controls.target.add(delta);
  }
  letzterFokus.copy(fokusPos);
  controls.update();

  const text = datumText(jd);
  if (text !== letztesDatum) {
    ui.datum.textContent = text; letztesDatum = text;
    ui.kalender.textContent = kalenderHinweis(jd);
  }
  if (jetzt - letzteWerte > 200) {
    aktualisiereWerte(d);
    zeichneHimmel(d);
    letzteWerte = jetzt;
    if (!laeuft) synchronisiereEingabe();
  }

  renderer.render(scene, camera);
  setzeLabels();
  requestAnimationFrame(bild);
}

zeigeSteuerung();
synchronisiereEingabe();
aktualisiereListe();
aktualisiereSzene(berechne());
waehleAnsicht("seite");
flug.t = 1; // Startansicht ohne Flug
requestAnimationFrame(bild);
