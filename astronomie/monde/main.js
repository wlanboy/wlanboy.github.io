import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { ringTextur, scheinTextur, RING_INNEN, RING_AUSSEN } from "../sonnensystem/texturen.js";
import { jdAusMs, msAusJd } from "../finsternisse/rechnung.js";
import { OBERFLAECHEN } from "./texturen.js";
import {
  SYSTEME, SONNENRADIUS_KM, JD_MIN, JD_MAX, geometrie, mondOrt, mondStatus, umlaufTage, ereignisse,
  naechsterSchatten, naechsterMehrfachschatten, naechstesTreffen, treffpunkt, laplaceWinkel,
} from "./rechnung.js";

const DEG = Math.PI / 180;
// Szene: Mittelpunkt des Planeten, Einheit Äquatorradius. three.js: y = Nordpol des Planeten.
const vek = ([x, y, z], out = new THREE.Vector3()) => out.set(x, z, -y);
const Y = new THREE.Vector3(0, 1, 0);
const MAX_MONDE = 7;
// Ebene 0 sehen beide Kameras, Ebene 1 (Bahnen, Linien, Sterne, Kegel) nur die Hauptkamera
const nurSzene = obj => { obj.traverse(o => o.layers.set(1)); return obj; };

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 8000);
camera.layers.enable(1);
camera.position.set(0, 30, 50);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.6;
controls.maxDistance = 400;
// Fernrohr: Die Erde ist so weit weg, dass eine Parallelprojektion genügt
const fernKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);

// Hintergrundsterne
{
  const n = 3000, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = Math.random() * 2 - 1, phi = Math.random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    pos.set([6000 * r * Math.cos(phi), 6000 * z, 6000 * r * Math.sin(phi)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(nurSzene(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.2, sizeAttenuation: false, color: 0x8890a0 }))));
}

const sonnenBild = new THREE.Sprite(new THREE.SpriteMaterial({
  map: scheinTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
}));
sonnenBild.scale.setScalar(260);
scene.add(nurSzene(sonnenBild));

// ─── Körper mit echter Schattenrechnung ───
// Für jeden Bildpunkt wird berechnet, welcher Teil der Sonnenscheibe verdeckt ist. Kern- und Halbschatten ergeben
// sich daraus von selbst. Der abgeplattete Planet wird zur Kugel, wenn man die Polachse um `streckung` dehnt.
const LICHT_GLSL = /* glsl */ `
  uniform vec3 sonneDir;    // Richtung zur Sonne, Länge 1
  uniform float sonneWinkel; // scheinbarer Radius der Sonne (rad)
  uniform float streckung;
  // Anteil der Scheibe r1, der von Scheibe r2 im Winkelabstand d verdeckt wird
  float bedeckt(float r1, float r2, float d) {
    if (d >= r1 + r2) return 0.0;
    if (d <= abs(r2 - r1)) return r2 >= r1 ? 1.0 : (r2 * r2) / (r1 * r1);
    float a = acos(clamp((d * d + r1 * r1 - r2 * r2) / (2.0 * d * r1), -1.0, 1.0));
    float b = acos(clamp((d * d + r2 * r2 - r1 * r1) / (2.0 * d * r2), -1.0, 1.0));
    float flaeche = r1 * r1 * (a - 0.5 * sin(2.0 * a)) + r2 * r2 * (b - 0.5 * sin(2.0 * b));
    return flaeche / (3.14159265 * r1 * r1);
  }
  float lichtHinter(vec3 zumVerdecker, float radius, vec3 zurSonne) {
    float d = length(zumVerdecker);
    vec3 b = zumVerdecker / d;
    if (dot(zurSonne, b) <= 0.0 || radius <= 0.0) return 1.0;
    float abstand = atan(length(cross(zurSonne, b)), dot(zurSonne, b));
    return 1.0 - bedeckt(sonneWinkel, asin(min(radius / d, 1.0)), abstand);
  }
  float lichtHinterPlanet(vec3 p) {
    vec3 dehnung = vec3(1.0, streckung, 1.0);
    return lichtHinter(-p * dehnung, 1.0, normalize(sonneDir * dehnung));
  }
`;
const VERTEX = /* glsl */ `
  varying vec3 vNormal, vPos;
  varying vec2 vUv;
  void main() {
    vec4 welt = modelMatrix * vec4(position, 1.0);
    vPos = welt.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * welt;
  }`;

// Diese Werte teilen sich alle Materialien
const gemeinsam = {
  sonneDir: { value: new THREE.Vector3(1, 0, 0) }, sonneWinkel: { value: 0.0009 }, streckung: { value: 1 },
};
const ringMap = ringTextur();
const mondSchatten = { value: Array.from({ length: MAX_MONDE }, () => new THREE.Vector4(0, 0, 0, 0)) };

function planetMaterial(map, mitRing) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gemeinsam, map: { value: map }, monde: mondSchatten, ring: { value: ringMap }, mitRing: { value: mitRing ? 1 : 0 } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D map, ring;
      uniform float mitRing;
      uniform vec4 monde[${MAX_MONDE}];
      varying vec3 vNormal, vPos;
      varying vec2 vUv;
      ${LICHT_GLSL}
      void main() {
        float lambert = max(dot(normalize(vNormal), sonneDir), 0.0);
        float licht = 1.0;
        for (int i = 0; i < ${MAX_MONDE}; i++) licht *= lichtHinter(monde[i].xyz - vPos, monde[i].w, sonneDir);
        if (mitRing > 0.5) {
          // Ringschatten: Wo trifft der Strahl zur Sonne die Ringebene?
          float t = -vPos.y / sonneDir.y;
          float r = length((vPos + t * sonneDir).xz);
          if (t > 0.0 && r > ${RING_INNEN.toFixed(3)} && r < ${RING_AUSSEN.toFixed(3)})
            licht *= 1.0 - 0.85 * texture2D(ring, vec2((r - ${RING_INNEN.toFixed(3)}) / ${(RING_AUSSEN - RING_INNEN).toFixed(3)}, 0.5)).a;
        }
        gl_FragColor = vec4(texture2D(map, vUv).rgb * (pow(lambert, 0.8) * licht + 0.012), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
function mondMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gemeinsam, map: { value: map } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec3 vNormal, vPos;
      varying vec2 vUv;
      ${LICHT_GLSL}
      void main() {
        float lambert = max(dot(normalize(vNormal), sonneDir), 0.0);
        gl_FragColor = vec4(texture2D(map, vUv).rgb * (lambert * lichtHinterPlanet(vPos) + 0.03), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
function ringMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...gemeinsam, map: { value: ringMap }, gegenlicht: { value: 0 } },
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float gegenlicht; // 1: Die Kamera sieht die unbeleuchtete Seite
      varying vec3 vNormal, vPos;
      varying vec2 vUv;
      ${LICHT_GLSL}
      void main() {
        vec4 c = texture2D(map, vUv);
        gl_FragColor = vec4(c.rgb * (0.9 * lichtHinterPlanet(vPos) * mix(1.0, 0.3, gegenlicht) + 0.02), c.a);
        #include <colorspace_fragment>
      }`,
  });
}

// ─── Systeme aufbauen ───
const labelEbene = document.getElementById("labels");
function label(text, farbe, klasse = "") {
  const el = document.createElement("span");
  el.className = `label ${klasse}`;
  el.textContent = text;
  el.style.setProperty("--farbe", farbe);
  labelEbene.appendChild(el);
  return { el, pos: new THREE.Vector3(), r: 0 };
}
const gestrichelt = (farbe, deckkraft, strich) => new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineDashedMaterial({ color: farbe, dashSize: strich, gapSize: strich * 0.7, transparent: true, opacity: deckkraft }));
function setzeLinie(linie, a, b) {
  const p = linie.geometry.attributes.position;
  p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z);
  p.needsUpdate = true;
  linie.computeLineDistances();
  linie.geometry.computeBoundingSphere();
}

const BAHN_PUNKTE = 240;
const mondKugel = new THREE.SphereGeometry(1, 48, 24);
const kegelGeo = new THREE.CylinderGeometry(0, 1, 1, 48, 1, true).translate(0, 0.5, 0);
const kegelMaterial = deckkraft => new THREE.MeshBasicMaterial({
  color: 0x7d93c8, transparent: true, opacity: deckkraft, side: THREE.DoubleSide, depthWrite: false,
});

function baueSystem(id) {
  const s = SYSTEME[id];
  const gruppe = new THREE.Group();
  const f = 1 - s.abplattung;
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64).scale(1, f, 1), planetMaterial(OBERFLAECHEN[id](), id === "saturn"));
  gruppe.add(planet);
  const namen = [Object.assign(label(s.name, "#f2e6d0"), { r: f })];

  let ring = null;
  if (id === "saturn") {
    const g = new THREE.RingGeometry(RING_INNEN, RING_AUSSEN, 192, 1);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - RING_INNEN) / (RING_AUSSEN - RING_INNEN), 0.5);
    ring = new THREE.Mesh(g, ringMaterial());
    ring.rotation.x = -Math.PI / 2;
    gruppe.add(ring);
  }

  // Der Kernschatten des Planeten ist viel länger als das System, gezeigt wird nur der Anfang
  const kegel = nurSzene(new THREE.Group());
  const planetKegel = nurSzene(new THREE.Mesh(
    new THREE.CylinderGeometry(0.975, 1, 1, 64, 1, true).translate(0, 0.5, 0), kegelMaterial(0.1)));
  kegel.add(planetKegel);
  gruppe.add(kegel);

  const monde = s.monde.map(m => {
    const radius = m.radius / s.radius;
    const mesh = new THREE.Mesh(mondKugel, mondMaterial(OBERFLAECHEN[m.id]()));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((BAHN_PUNKTE + 1) * 3), 3));
    const bahn = nurSzene(new THREE.Line(g, new THREE.LineBasicMaterial({ color: m.farbe, transparent: true, opacity: 0.45 })));
    const schatten = nurSzene(new THREE.Mesh(kegelGeo, kegelMaterial(0.18)));
    kegel.add(schatten);
    gruppe.add(mesh, bahn);
    const name = label(m.name, m.farbe);
    namen.push(name);
    return { ...m, radius, mesh, bahn, schatten, label: name, ort: [0, 0, 0], pos: name.pos, status: {} };
  });
  const nachId = Object.fromEntries(monde.map(m => [m.id, m]));

  const treffen = s.paare.map((paar, i) => {
    const farbe = ["#f5c46b", "#9fb4ff"][i];
    const linie = nurSzene(gestrichelt(farbe, 0.85, 0.5));
    gruppe.add(linie);
    const text = `Treffpunkt ${nachId[paar[0]].name}–${nachId[paar[1]].name}`;
    const l = label(text, farbe, "treffpunkt");
    namen.push(l);
    return { paar, linie, label: l };
  });

  scene.add(gruppe);
  return {
    id, ...s, f, gruppe, planet, ring, kegel, planetKegel, monde, nachId, treffen, namen, bahnJd: -Infinity,
    // Darstellung: Halbmesser des Gesichtsfelds (ganz, nah), Kamera-Abstand, Spanne des Zeitbilds in Tagen
    feld: id === "jupiter" ? [29, 1.35] : [62, 2.6], feldStart: id === "jupiter" ? 29 : 23,
    weit: id === "jupiter" ? 62 : 52, spanne: id === "jupiter" ? 8 : 16, skala: id === "jupiter" ? 28 : 22,
    listeTage: id === "jupiter" ? 4 : 2,
  };
}
const systeme = {};
let sys = null;

// ─── Zeit ───
const TEMPI = [
  { text: "1 Min./s", tage: 1 / 1440 },
  { text: "10 Min./s", tage: 10 / 1440 },
  { text: "1 Std./s", tage: 1 / 24 },
  { text: "3 Std./s", tage: 1 / 8 },
  { text: "12 Std./s", tage: 0.5 },
  { text: "2 Tage/s", tage: 2 },
  { text: "10 Tage/s", tage: 10 },
];
const begrenze = (w, a, b) => Math.min(b, Math.max(a, w));
let jd = begrenze(jdAusMs(Date.now()), JD_MIN, JD_MAX);
let laeuft = true, richtung = 1, tempo = 3;

const $ = id => document.getElementById(id);
const ui = {
  play: $("btn-play"), zurueck: $("btn-zurueck"), vor: $("btn-vor"), tempo: $("tempo"), datum: $("datum"),
  eingabe: $("datum-eingabe"), springen: $("btn-springen"), heute: $("btn-heute"),
  schattenZurueck: $("btn-schatten-zurueck"), schattenVor: $("btn-schatten-vor"), doppel: $("btn-doppel"),
  dreifach: $("btn-dreifach"), treffen: $("btn-treffen"),
  resonanz: $("btn-resonanz"), kegel: $("btn-kegel"), namen: $("btn-namen"),
  werte: $("werte"), liste: $("liste"), zeitbild: $("zeitbild"), zeitbildText: $("zeitbild-text"),
  fernrohr: $("fernrohr"), gesichtsfeld: $("gesichtsfeld"), zoom: $("zoom"), bildlage: $("bildlage"),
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
  jd = begrenze(neu, JD_MIN, JD_MAX);
  if (anhalten) { laeuft = false; zeigeSteuerung(); }
  synchronisiereEingabe();
  listeBis = -Infinity;
}
ui.play.addEventListener("click", () => { laeuft = !laeuft; zeigeSteuerung(); synchronisiereEingabe(); });
ui.zurueck.addEventListener("click", () => spule(-1));
ui.vor.addEventListener("click", () => spule(1));
ui.tempo.addEventListener("click", () => { tempo = (tempo + 1) % TEMPI.length; zeigeSteuerung(); });
ui.heute.addEventListener("click", () => setzeJd(jdAusMs(Date.now())));

const zwei = n => String(n).padStart(2, "0");
function datumText(jdWert, mitZeit = true) {
  const d = new Date(msAusJd(jdWert));
  return `${zwei(d.getUTCDate())}.${zwei(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`
    + (mitZeit ? ` · ${zwei(d.getUTCHours())}:${zwei(d.getUTCMinutes())} UT` : "");
}
const uhr = jdWert => datumText(jdWert).slice(13, 18);
function synchronisiereEingabe() {
  if (document.activeElement === ui.eingabe) return;
  ui.eingabe.value = new Date(msAusJd(jd)).toISOString().slice(0, 10);
}
function springe() {
  const ms = Date.parse(`${ui.eingabe.value}T12:00:00Z`);
  if (Number.isNaN(ms)) { ui.eingabe.focus(); return; }
  ui.eingabe.blur();
  setzeJd(jdAusMs(ms));
}
ui.springen.addEventListener("click", springe);
ui.eingabe.addEventListener("keydown", e => { if (e.key === "Enter") springe(); });

// Sprünge halten an, damit man den Moment in Ruhe ansehen kann. Findet sich nichts, steht das kurz im Knopf.
function springeZu(knopf, zeit, ansicht) {
  if (!zeit || zeit < JD_MIN || zeit > JD_MAX) {
    const text = knopf.dataset.text ??= knopf.textContent;
    knopf.textContent = "nichts bis 2100";
    if (richtungVon(knopf) < 0) knopf.textContent = "nichts ab 1900";
    clearTimeout(knopf.uhr);
    knopf.uhr = setTimeout(() => { knopf.textContent = text; }, 2000);
    return;
  }
  setzeJd(zeit, true);
  tempo = 1; // 10 Min./s, damit man den Verlauf sieht, wenn man wieder startet
  zeigeSteuerung();
  if (ansicht === "nah") setzeFeld(sys.feld[1] * 1.15);
  waehleAnsicht(ansicht);
}
const richtungVon = knopf => (knopf === ui.schattenZurueck ? -1 : 1);
const mitteVon = e => e && (e.mitte ?? (e.start + e.ende) / 2);
function springeSchatten(knopf) {
  const r = richtungVon(knopf);
  let e = naechsterSchatten(sys.id, jd, r);
  // Steht die Uhr schon in der Mitte eines Schattens, geht es zum nächsten weiter
  for (let i = 0; i < 4 && e && (e.mitte - jd) * r < 1e-3; i++) e = naechsterSchatten(sys.id, r > 0 ? e.ende + 1e-3 : e.start - 1e-3, r);
  springeZu(knopf, mitteVon(e), "nah");
}
function springeMehrfach(knopf, anzahl) {
  let m = naechsterMehrfachschatten(sys.id, jd, anzahl, JD_MAX - jd);
  if (m && mitteVon(m) < jd + 1e-3) m = naechsterMehrfachschatten(sys.id, m.ende + 1e-3, anzahl, JD_MAX - jd);
  springeZu(knopf, mitteVon(m), "nah");
}
ui.schattenVor.addEventListener("click", () => springeSchatten(ui.schattenVor));
ui.schattenZurueck.addEventListener("click", () => springeSchatten(ui.schattenZurueck));
ui.doppel.addEventListener("click", () => springeMehrfach(ui.doppel, 2));
ui.dreifach.addEventListener("click", () => springeMehrfach(ui.dreifach, 3));
ui.treffen.addEventListener("click", () => springeZu(ui.treffen, naechstesTreffen(sys.id, jd)?.zeit, "oben"));

// ─── Umschalter ───
let resonanzAn = true, kegelAn = true, namenAn = true;
const umschalten = (knopf, wenn) => knopf.addEventListener("click", () => wenn(knopf.classList.toggle("aktiv")));
umschalten(ui.resonanz, an => { resonanzAn = an; zeigeEbenen(); });
umschalten(ui.kegel, an => { kegelAn = an; zeigeEbenen(); });
umschalten(ui.namen, an => { namenAn = an; labelEbene.hidden = !an; });
function zeigeEbenen() {
  sys.kegel.visible = kegelAn;
  for (const t of sys.treffen) t.linie.visible = resonanzAn;
}

document.addEventListener("keydown", e => {
  if (["INPUT", "SELECT", "SUMMARY"].includes(e.target.tagName)) return;
  if (e.key === " ") { e.preventDefault(); e.target.blur?.(); ui.play.click(); }
  else if (e.key === "ArrowLeft") spule(-1);
  else if (e.key === "ArrowRight") spule(1);
});

// Fernrohr: Der Regler läuft logarithmisch vom ganzen System bis zur Planetenscheibe
let feld = 29; // halbes Gesichtsfeld in Planetenradien
function setzeFeld(neu) {
  const [weit, nah] = sys.feld;
  feld = begrenze(neu, nah, weit);
  ui.zoom.value = Math.log(weit / feld) / Math.log(weit / nah);
}
ui.zoom.addEventListener("input", () => {
  const [weit, nah] = sys.feld;
  feld = weit * Math.pow(nah / weit, +ui.zoom.value);
});

// ─── Kamera ───
let flug = null;
const zustand = { sonneDir: new THREE.Vector3(1, 0, 0), erdeDir: new THREE.Vector3(1, 0, 0) };
function ansichtKamera(name) {
  const w = sys.weit * Math.max(1, 1.25 / camera.aspect);
  const e = zustand.erdeDir, flach = new THREE.Vector3(e.x, 0, e.z).normalize();
  switch (name) {
    case "oben": return new THREE.Vector3(0, w * 1.15, 0).addScaledVector(flach, 0.01);
    case "erde": return e.clone().multiplyScalar(w * 1.1);
    case "nah": return e.clone().multiplyScalar(sys.id === "saturn" ? 7.5 : 4.6);
    default: return flach.clone().applyAxisAngle(Y, -0.5).multiplyScalar(w * 0.9).add(new THREE.Vector3(0, w * 0.42, 0));
  }
}
function waehleAnsicht(name, sofort = false) {
  flug = { t: sofort ? 1 : 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone(), name };
  document.querySelectorAll(".ansicht").forEach(b => b.classList.toggle("aktiv", b.id === `ansicht-${name}`));
}
for (const name of ["schraeg", "oben", "erde", "nah"]) $(`ansicht-${name}`).addEventListener("click", () => waehleAnsicht(name));
controls.addEventListener("start", () => {
  flug = null;
  document.querySelectorAll(".ansicht").forEach(b => b.classList.remove("aktiv"));
});

function waehlePlanet(id) {
  if (sys?.id === id) return;
  systeme[id] ??= baueSystem(id);
  sys = systeme[id];
  for (const s of Object.values(systeme)) {
    s.gruppe.visible = s === sys;
    for (const n of s.namen) n.el.hidden = true;
  }
  document.querySelectorAll(".planet").forEach(b => b.classList.toggle("aktiv", b.id === `planet-${id}`));
  ui.dreifach.hidden = id !== "jupiter";
  for (const p of Object.keys(SYSTEME)) $(`erklaerung-${p}`).hidden = p !== id;
  gemeinsam.streckung.value = 1 / sys.f;
  mondSchatten.value.forEach(v => v.set(0, 0, 0, 0));
  setzeFeld(sys.feldStart);
  listeBis = -Infinity;
  zeigeEbenen();
  aktualisiereSzene(geometrie(sys.id, jd));
  waehleAnsicht("schraeg", true);
}
for (const id of Object.keys(SYSTEME)) $(`planet-${id}`).addEventListener("click", () => waehlePlanet(id));

// ─── Anzeige: Werte und Liste ───
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
function statusText(m) {
  const s = m.status, p = sys.name, teile = [];
  if (s.bedeckung) teile.push(`hinter ${p}`);
  else if (s.verfinsterung) teile.push(`in ${sys.genitiv} Schatten`);
  if (s.durchgang) teile.push(`vor ${p}`);
  if (s.schatten) teile.push(`Schatten auf ${p}`);
  return teile.join(", ");
}
function aktualisiereWerte(g) {
  const zeilen = [["Entfernung von der Erde", `${zahl(g.abstandKm / 1e6, 0)} Mio. km`], ["Lichtlaufzeit", `${zahl(g.lichtzeit * 1440, 0)} Min.`]];
  if (sys.id === "jupiter") zeilen.push(["Laplace-Winkel", `${zahl(laplaceWinkel(g.planetZeit), 1)}°`]);
  else {
    const neigung = Math.asin(begrenze(g.erde[2] / Math.hypot(...g.erde), -1, 1)) / DEG;
    zeilen.push(["Ringöffnung von der Erde aus", `${zahl(Math.abs(neigung), 1)}°`]);
  }
  for (const m of sys.monde) {
    const text = statusText(m);
    zeilen.push([m.name, text || `Umlauf ${zahl(umlaufTage(m.id), 2)} Tage`, Boolean(text)]);
  }
  ui.werte.replaceChildren(...zeilen.flatMap(([k, v, hervor]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    if (hervor) dd.className = "saison";
    return [dt, dd];
  }));
}

const ART_TEXT = {
  schatten: m => `Schatten von ${m}`, durchgang: m => `${m} vor ${sys.name}`,
  verfinsterung: m => `${m} im Schatten`, bedeckung: m => `${m} hinter ${sys.name}`,
};
let listeVon = 0, listeBis = -Infinity, listeZeit = 0;
function aktualisiereListe(jetzt) {
  // Neu rechnen, wenn das erste Ereignis vorbei ist oder die Uhr zurückgelaufen ist, höchstens zweimal je Sekunde
  if ((jd >= listeVon && jd < listeBis) || (listeBis > -Infinity && jetzt - listeZeit < 500)) return;
  const liste = ereignisse(sys.id, jd, Math.min(jd + sys.listeTage, JD_MAX)).slice(0, 14);
  listeVon = jd;
  listeBis = liste.length ? Math.min(...liste.map(e => e.ende)) : jd + sys.listeTage / 2;
  listeZeit = jetzt;
  ui.liste.replaceChildren(...liste.map(e => {
    const li = document.createElement("li"), b = document.createElement("button");
    b.type = "button";
    const was = document.createElement("span"), wann = document.createElement("span");
    was.textContent = ART_TEXT[e.art](sys.nachId[e.mond].name);
    wann.textContent = `${datumText(e.start, false).slice(0, 6)} ${uhr(e.start)}–${uhr(e.ende)}`;
    b.append(was, wann);
    b.addEventListener("click", () => springeZu(b, e.mitte, e.art === "verfinsterung" ? "schraeg" : "nah"));
    li.appendChild(b);
    return li;
  }));
}

// ─── Zeitbild: seitlicher Abstand der Monde, wie man ihn im Fernrohr sieht ───
// Westen oben. Die Monde der Resonanz zeigen dabei ihre Wellen im Takt 4 : 2 : 1.
function zeichneZeitbild() {
  const cv = ui.zeitbild, ctx = cv.getContext("2d"), b = cv.width, h = cv.height;
  const pro = h / 2 / sys.skala, n = 160;
  ctx.clearRect(0, 0, b, h);
  ctx.fillStyle = "rgba(242,230,208,0.22)";
  ctx.fillRect(0, h / 2 - pro, b, 2 * pro);
  // Tagesgrenzen (0 Uhr UT)
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  const von = jd - sys.spanne / 2;
  for (let t = Math.ceil(von - 0.5) + 0.5; t < von + sys.spanne; t++) {
    const x = (t - von) / sys.spanne * b;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  // Querachse in der Äquatorebene, senkrecht zur Blickrichtung, positiv nach Westen
  const g = geometrie(sys.id, jd);
  const e = Math.hypot(g.erde[0], g.erde[1]);
  let quer = [-g.erde[1] / e, g.erde[0] / e];
  const west = westVektor(g);
  if (west[0] * quer[0] + west[1] * quer[1] < 0) quer = quer.map(w => -w);
  ctx.lineWidth = 2.5;
  for (const m of sys.monde) {
    ctx.strokeStyle = m.farbe;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const o = mondOrt(sys.id, m.id, g.planetZeit + (i / n - 0.5) * sys.spanne);
      const y = h / 2 - (o[0] * quer[0] + o[1] * quer[1]) * pro;
      if (i) ctx.lineTo(i / n * b, y); else ctx.moveTo(0, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(245,158,11,0.9)";
  ctx.beginPath(); ctx.moveTo(b / 2, 0); ctx.lineTo(b / 2, h); ctx.stroke();
  ctx.fillStyle = "rgba(200,205,215,0.75)";
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText("West", 8, 22); ctx.fillText("Ost", 8, h - 8);
}

// ─── Fernrohr ───
// Rechts im aufrechten Bild ist am Himmel Westen: Blickrichtung × Norden
function westVektor(g) {
  const [a, b, c] = g.erde, [x, y, z] = g.nord;
  return [-(b * z - c * y), -(c * x - a * z), -(a * y - b * x)];
}
const MONDE_KLEIN = 2.1; // kleinster Radius eines Mondpunkts im Fernrohr, in CSS-Pixeln
function zeichneFernrohr(g) {
  const cv = ui.fernrohr;
  const dpr = renderer.getPixelRatio();
  const kante = Math.min(300, canvas.clientWidth, canvas.clientHeight);
  fernKamera.left = fernKamera.bottom = -feld;
  fernKamera.right = fernKamera.top = feld;
  fernKamera.up.copy(vek(g.nord));
  fernKamera.position.copy(zustand.erdeDir).multiplyScalar(200);
  fernKamera.lookAt(0, 0, 0);
  fernKamera.updateProjectionMatrix();
  fernKamera.updateMatrixWorld();
  for (const m of sys.monde) m.mesh.scale.setScalar(m.radius);
  setzeGegenlicht(zustand.erdeDir);
  renderer.setViewport(0, 0, kante, kante);
  renderer.setScissor(0, 0, kante, kante);
  renderer.setScissorTest(true);
  renderer.render(scene, fernKamera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, canvas.clientWidth, canvas.clientHeight);

  const ctx = cv.getContext("2d"), b = cv.width, px = kante * dpr;
  const [sx, sy] = ui.bildlage.value.split(",").map(Number);
  ctx.setTransform(sx, 0, 0, sy, sx < 0 ? b : 0, sy < 0 ? b : 0);
  ctx.drawImage(canvas, 0, canvas.height - px, px, px, 0, 0, b, b);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Monde, die kleiner als ein Bildpunkt wären, als Lichtpunkte nachzeichnen
  const css = b / (cv.clientWidth || 264), pro = b / 2 / feld;
  ctx.font = `${11 * css}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  const belegt = [];
  for (const m of sys.monde) {
    const p = tmp.copy(m.pos).project(fernKamera);
    const x = b / 2 * (1 + p.x * sx), y = b / 2 * (1 - p.y * sy);
    if (Math.hypot(x - b / 2, y - b / 2) > b / 2 - 4) continue;
    const sichtbar = !m.status.bedeckung && !m.status.verfinsterung;
    const r = m.radius * pro;
    if (sichtbar && r < MONDE_KLEIN * css) {
      ctx.beginPath(); ctx.arc(x, y, MONDE_KLEIN * css, 0, 2 * Math.PI);
      ctx.fillStyle = m.farbe; ctx.fill();
    }
    if (!namenAn || !sichtbar) continue;
    // Namen unter oder über den Punkt, je nachdem, wo Platz ist. Im Gedränge entfällt der Name.
    const breite = ctx.measureText(m.name).width / 2;
    const rand = Math.max(r, MONDE_KLEIN * css);
    const ty = [rand + 12 * css, -rand - 5 * css, rand + 23 * css, -rand - 16 * css].map(v => y + v)
      .find(v => !belegt.some(o => Math.abs(o.x - x) < o.breite + breite && Math.abs(o.y - v) < 11 * css));
    if (ty === undefined) continue;
    belegt.push({ x, y: ty, breite });
    ctx.fillStyle = m.farbe;
    ctx.strokeStyle = "rgba(0,0,0,0.7)"; ctx.lineWidth = 3 * css;
    ctx.strokeText(m.name, x, ty); ctx.fillText(m.name, x, ty);
  }
  // Himmelsrichtungen am Rand
  ctx.fillStyle = "rgba(200,205,215,0.7)";
  ctx.textBaseline = "middle";
  const aussen = b / 2 - 10 * css;
  ctx.fillText("N", b / 2, b / 2 - sy * aussen);
  ctx.fillText("O", b / 2 - sx * aussen, b / 2);
  ctx.textBaseline = "alphabetic";

  const minuten = 2 * feld * SYSTEME[sys.id].radius / g.abstandKm / DEG * 60;
  const scheibe = 2 * SYSTEME[sys.id].radius / g.abstandKm / DEG * 3600;
  ui.gesichtsfeld.textContent = `Gesichtsfeld ${zahl(minuten, minuten < 10 ? 1 : 0)}′ · ${sys.name} ${zahl(scheibe, 0)}″`;
}
function setzeGegenlicht(blickVon) {
  if (sys.ring) sys.ring.material.uniforms.gegenlicht.value = blickVon.y * zustand.sonneDir.y < 0 ? 1 : 0;
}

// ─── Aktualisierung ───
const tmp = new THREE.Vector3(), basisX = new THREE.Vector3(), basisZ = new THREE.Vector3(), matrix = new THREE.Matrix4();

function aktualisiereBahnen(g) {
  for (const m of sys.monde) {
    const p = m.bahn.geometry.attributes.position, umlauf = umlaufTage(m.id);
    for (let i = 0; i <= BAHN_PUNKTE; i++) {
      vek(mondOrt(sys.id, m.id, g.planetZeit + (i / BAHN_PUNKTE - 0.5) * umlauf), tmp);
      p.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    p.needsUpdate = true;
    m.bahn.geometry.computeBoundingSphere();
  }
  sys.bahnJd = jd;
}

function aktualisiereSzene(g) {
  const { sonneDir, erdeDir } = zustand;
  const sonneAbstand = vek(g.sonne, sonneDir).length();
  sonneDir.normalize();
  vek(g.erde, erdeDir).normalize();
  gemeinsam.sonneDir.value.copy(sonneDir);
  const sonneR = SONNENRADIUS_KM / sys.radius;
  gemeinsam.sonneWinkel.value = Math.asin(sonneR / sonneAbstand);
  sonnenBild.position.copy(sonneDir).multiplyScalar(2500);

  sys.planet.rotation.y = (sys.drehung * g.planetZeit % 360) * DEG;

  // Schattenkegel: y-Achse der Kegel zeigt von der Sonne weg, z zum Nordpol hin (Abplattung)
  const anti = tmp.copy(sonneDir).negate();
  basisX.crossVectors(anti, Y).normalize();
  basisZ.crossVectors(basisX, anti).normalize();
  matrix.makeBasis(basisX, anti, basisZ);
  sys.planetKegel.quaternion.setFromRotationMatrix(matrix);
  sys.planetKegel.scale.set(1, sys.weit * 0.55, sys.f);

  sys.monde.forEach((m, i) => {
    m.ort = mondOrt(sys.id, m.id, g.planetZeit);
    vek(m.ort, m.pos);
    m.status = mondStatus(sys.id, m.ort, g);
    m.mesh.position.copy(m.pos);
    m.mesh.lookAt(0, 0, 0); // gebundene Rotation: immer dieselbe Seite zum Planeten
    mondSchatten.value[i].set(m.pos.x, m.pos.y, m.pos.z, m.radius);
    m.label.r = m.radius;
    // Kernschatten in voller Länge, höchstens bis kurz hinter den Planeten
    const voll = sonneAbstand * m.radius / (sonneR - m.radius);
    m.schatten.position.copy(m.pos);
    m.schatten.quaternion.copy(sys.planetKegel.quaternion);
    m.schatten.scale.set(m.radius, voll, m.radius);
  });
  if (Math.abs(jd - sys.bahnJd) > 0.25) aktualisiereBahnen(g);

  for (const t of sys.treffen) {
    const w = treffpunkt(t.paar, g.planetZeit) * DEG;
    const aussen = Math.hypot(...sys.nachId[t.paar[1]].ort) * 1.12;
    vek([Math.cos(w) * aussen, Math.sin(w) * aussen, 0], t.label.pos);
    setzeLinie(t.linie, tmp.copy(t.label.pos).multiplyScalar(1 / aussen), t.label.pos);
  }
}

// Verdeckt der Planet (als Kugel gerechnet) den Punkt aus Sicht der Hauptkamera?
const strahl = new THREE.Vector3();
function hinterPlanet(pos) {
  strahl.copy(pos).sub(camera.position);
  const t = -camera.position.dot(strahl) / strahl.lengthSq(); // Stelle mit dem kleinsten Abstand zum Mittelpunkt
  return t > 0 && t < 1 && strahl.multiplyScalar(t).add(camera.position).lengthSq() < 0.95;
}

function setzeLabels() {
  if (!namenAn) return;
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const proPixel = h / 2 / Math.tan(camera.fov * DEG / 2);
  const treffLabels = new Set(sys.treffen.map(t => t.label));
  for (const l of sys.namen) {
    const p = tmp.copy(l.pos).project(camera);
    let sichtbar = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
    if (treffLabels.has(l) && !resonanzAn) sichtbar = false;
    if (l.pos.lengthSq() > 0 && hinterPlanet(l.pos)) sichtbar = false;
    l.el.hidden = !sichtbar;
    if (!sichtbar) continue;
    const rPx = l.r / camera.position.distanceTo(l.pos) * proPixel;
    l.el.style.transform = `translate(${(p.x + 1) / 2 * b}px, ${(1 - p.y) / 2 * h + Math.max(rPx, 3) + 4}px) translateX(-50%)`;
  }
}
// Ferne Monde auf mindestens 2,5 Pixel Radius vergrößern. Die Schatten rechnen immer mit der echten Größe.
function vergroessereMonde() {
  const proPixel = canvas.clientHeight / 2 / Math.tan(camera.fov * DEG / 2);
  for (const m of sys.monde) m.mesh.scale.setScalar(Math.max(m.radius, 2.5 / proPixel * camera.position.distanceTo(m.pos)));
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
let letzteZeit = performance.now(), letzteWerte = 0, letztesDatum = "";

function bild(jetzt) {
  const dt = Math.min(Math.max((jetzt - letzteZeit) / 1000, 0), 0.1);
  letzteZeit = jetzt;
  if (laeuft) {
    jd += richtung * TEMPI[tempo].tage * dt;
    if (jd <= JD_MIN || jd >= JD_MAX) {
      jd = begrenze(jd, JD_MIN, JD_MAX);
      laeuft = false;
      zeigeSteuerung();
    }
  }
  const g = geometrie(sys.id, jd);
  aktualisiereSzene(g);

  if (flug) {
    flug.t = Math.min(flug.t + dt / 1.3, 1);
    const e = glaett(flug.t);
    controls.target.lerpVectors(flug.vonZiel, tmp.set(0, 0, 0), e);
    // Richtung und Abstand getrennt überblenden, sonst führt der Flug durch den Planeten
    const ziel = ansichtKamera(flug.name), l0 = flug.vonKamera.length(), l1 = ziel.length();
    camera.position.copy(flug.vonKamera).divideScalar(l0).lerp(ziel.divideScalar(l1), e);
    if (camera.position.lengthSq() < 1e-4) camera.position.copy(Y);
    camera.position.normalize().multiplyScalar(l0 + (l1 - l0) * e);
    if (flug.t >= 1) flug = null;
  }
  controls.update();

  const text = datumText(jd);
  if (text !== letztesDatum) { ui.datum.textContent = text; letztesDatum = text; }
  aktualisiereListe(jetzt);
  if (jetzt - letzteWerte > 200) {
    aktualisiereWerte(g);
    zeichneZeitbild();
    letzteWerte = jetzt;
    if (!laeuft) synchronisiereEingabe();
  }

  zeichneFernrohr(g);
  vergroessereMonde();
  setzeGegenlicht(camera.position);
  renderer.render(scene, camera);
  setzeLabels();
  requestAnimationFrame(bild);
}

ui.zeitbildText.textContent = "Seitlicher Abstand vom Planeten, wie im Fernrohr. Die orange Linie ist der eingestellte Zeitpunkt, die feinen Linien sind Mitternacht UT.";
zeigeSteuerung();
synchronisiereEingabe();
waehlePlanet("jupiter");
requestAnimationFrame(bild);
