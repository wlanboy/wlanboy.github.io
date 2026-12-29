import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { R0, Z_SONNE, V_SONNE, LJ_PRO_KPC, ARME, armRadius, armBreite, ausPolar, BALKEN, TEXTE } from "./modell.js";

const DEG = Math.PI / 180;
// galaktozentrisch (x zum Zentrum, y Rotation, z Nordpol) → three.js (y oben)
const vek = (x, y, z, out = new THREE.Vector3()) => out.set(x, z, -y);

// ─── Teilchenzahl ───
// Auf Geräten mit Touch-Bedienung (meist schwächere Grafik) wird weniger erzeugt. Die Teilchen werden in
// zufälliger Reihenfolge erzeugt, deshalb ist jeder Anfangsabschnitt ein verkleinertes Abbild des Ganzen.
const MOBIL = matchMedia("(pointer: coarse)").matches || window.innerWidth < 700;
// Start mit 10.000 Teilchen, mit + und − in Stufen bis zum Maximum
const STUFEN = MOBIL ? [10000, 20000, 40000, 80000, 120000] : [10000, 20000, 40000, 80000, 150000, 280000];
let stufe = 0;
const N = STUFEN.at(-1);
const N_STAUB = MOBIL ? 12000 : 30000;

// Reproduzierbarer Zufall (mulberry32), damit die Galaxis bei jedem Laden gleich aussieht
let saat = 20261229;
const rnd = () => {
  saat = (saat + 0x6d2b79f5) | 0;
  let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const sech2 = h => h * Math.atanh(Math.min(Math.max(2 * rnd() - 1, -0.999999), 0.999999)); // vertikales Profil der Scheibe

// ─── Armgeometrie ───
const GEWICHT = { dreikpc: 0.35, norma: 0.8, sctcen: 1.5, sgrcar: 1.1, lokal: 0.7, perseus: 1.5, aussen: 0.9 };
const armSumme = ARME.reduce((s, a) => s + GEWICHT[a.id], 0);
function waehleArm() {
  let x = rnd() * armSumme;
  for (const a of ARME) { x -= GEWICHT[a.id]; if (x <= 0) return a; }
  return ARME.at(-1);
}
// Punkt auf einem Arm. Jenseits der gemessenen Azimute wird der Arm fortgesetzt, aber mit abnehmender Dichte.
function armPunkt(breiteFaktor = 1) {
  for (;;) {
    const a = waehleArm();
    const [g0, g1] = a.gemessen, [v0, v1] = a.verlaengern;
    const beta = g0 - v0 + rnd() * (g1 - g0 + v0 + v1);
    const ausserhalb = beta < g0 ? g0 - beta : beta > g1 ? beta - g1 : 0;
    if (ausserhalb && rnd() > Math.exp(-ausserhalb / 90)) continue;
    let r = armRadius(a, beta);
    if (r < 2.2 || r > 17.5) continue;
    r += gauss() * armBreite(a, r) * breiteFaktor;
    return { a, r, beta };
  }
}

// ─── Teilchen erzeugen ───
const FARBEN = {
  scheibe: [1.0, 0.82, 0.6], arm: [0.78, 0.86, 1.0], jung: [0.55, 0.7, 1.0], hii: [1.0, 0.42, 0.62],
  balken: [1.0, 0.74, 0.45], halo: [0.95, 0.82, 0.62],
};
// Sternentstehungsgebiete: Zentren entlang der Arme, um die sich junge Sterne gruppieren
const KNOTEN = Array.from({ length: MOBIL ? 400 : 900 }, () => {
  const p = armPunkt(0.5);
  const [x, y] = ausPolar(p.r, p.beta);
  return [x, y, sech2(0.03)];
});

const pos = new Float32Array(N * 3), farbe = new Float32Array(N * 3), groesse = new Float32Array(N);
{
  const balkenW = BALKEN.winkel * DEG;
  const setze = (i, x, y, z, f, hell, g) => {
    pos[i * 3] = x; pos[i * 3 + 1] = z; pos[i * 3 + 2] = -y;
    farbe[i * 3] = f[0] * hell; farbe[i * 3 + 1] = f[1] * hell; farbe[i * 3 + 2] = f[2] * hell;
    groesse[i] = g;
  };
  for (let i = 0; i < N; i++) {
    const k = rnd();
    if (k < 0.36) { // alte Scheibe, exponentiell mit 2,6 kpc Skalenlänge, nach außen dicker
      let r;
      do { r = -2.6 * Math.log((1 - rnd()) * (1 - rnd())); } while (r < 0.4 || r > 17);
      const w = rnd() * 2 * Math.PI;
      setze(i, r * Math.cos(w), r * Math.sin(w), sech2(0.22 * (1 + r / 14)), FARBEN.scheibe, 0.28 + 0.1 * rnd(), 0.09);
    } else if (k < 0.66) { // Sterne in den Armen
      const p = armPunkt();
      const [x, y] = ausPolar(p.r, p.beta);
      setze(i, x, y, sech2(0.1), FARBEN.arm, 0.24 + 0.12 * rnd(), 0.085);
    } else if (k < 0.72) { // junge, blaue Sterne in Haufen
      const kn = KNOTEN[Math.floor(rnd() * KNOTEN.length)];
      setze(i, kn[0] + gauss() * 0.07, kn[1] + gauss() * 0.07, kn[2] + gauss() * 0.02, FARBEN.jung, 0.5 + 0.3 * rnd(), 0.11);
    } else if (k < 0.735) { // HII-Gebiete, rosa leuchtendes Gas um junge Haufen
      const kn = KNOTEN[Math.floor(rnd() * KNOTEN.length * 0.5)];
      setze(i, kn[0] + gauss() * 0.05, kn[1] + gauss() * 0.05, kn[2] + gauss() * 0.015, FARBEN.hii, 0.6 + 0.3 * rnd(), 0.14);
    } else if (k < 0.955) { // Balken und Bulge
      let x, y, z;
      if (rnd() < 0.7) { // Balken: länglich, um 28° gedreht
        const l = gauss() * BALKEN.halblaenge * 0.42, b = gauss() * BALKEN.breite * 0.45;
        x = -l * Math.cos(balkenW) - b * Math.sin(balkenW);
        y = l * Math.sin(balkenW) - b * Math.cos(balkenW);
        z = gauss() * BALKEN.hoehe * (1 - Math.min(Math.abs(l) / BALKEN.halblaenge, 0.8));
      } else { // zentrale Verdickung
        x = gauss() * 0.75; y = gauss() * 0.75; z = gauss() * 0.5;
      }
      setze(i, x, y, z, FARBEN.balken, 0.045 + 0.025 * rnd(), 0.08);
    } else { // Halo: Dichte ∝ r^−3,5, abgeplattet
      const a = 1 ** -0.5, b = 60 ** -0.5;
      const r = (a + rnd() * (b - a)) ** -2;
      const cz = 2 * rnd() - 1, w = rnd() * 2 * Math.PI, s = Math.sqrt(1 - cz * cz);
      setze(i, r * s * Math.cos(w), r * s * Math.sin(w), r * cz * 0.7, FARBEN.halo, 0.22 + 0.1 * rnd(), 0.12);
    }
  }
}

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOBIL ? 1.5 : 1.75));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 4000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.3;
controls.maxDistance = 900;
controls.autoRotateSpeed = 0.35;

// Teilchen-Shader: Größe in kpc, perspektivisch skaliert. Wird ein Teilchen kleiner als 1,5 Pixel,
// wird es dunkler statt kleiner, damit es nicht flimmert.
function teilchenMaterial(blending, maxPx) {
  return new THREE.ShaderMaterial({
    uniforms: { skala: { value: 1 }, maxPx: { value: maxPx }, hell: { value: 1 }, faktor: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 farbe;
      attribute float groesse;
      uniform float skala, maxPx, hell, faktor;
      varying vec3 vFarbe;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float px = groesse * faktor * skala / max(-mv.z, 0.001);
        float a = 1.0;
        if (px < 1.5) { a = px / 1.5; px = 1.5; }
        gl_PointSize = min(px, maxPx * faktor);
        vFarbe = farbe * a * hell;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vFarbe;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d) * 4.0;
        if (r2 > 1.0) discard;
        gl_FragColor = vec4(vFarbe, exp(-r2 * 4.0));
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending,
  });
}

const sterne = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("farbe", new THREE.BufferAttribute(farbe, 3));
  g.setAttribute("groesse", new THREE.BufferAttribute(groesse, 1));
  g.setDrawRange(0, STUFEN[stufe]);
  const p = new THREE.Points(g, teilchenMaterial(THREE.AdditiveBlending, 5));
  p.frustumCulled = false;
  scene.add(p);
  return p;
})();

// Staub: dunkle Teilchen an den Innenkanten der Arme, normal überblendet, damit sie abdunkeln
const staub = (() => {
  const p3 = new Float32Array(N_STAUB * 3), f = new Float32Array(N_STAUB * 3), g = new Float32Array(N_STAUB);
  for (let i = 0; i < N_STAUB; i++) {
    let x, y;
    if (rnd() < 0.75) {
      const p = armPunkt(0.45);
      [x, y] = ausPolar(p.r - armBreite(p.a, p.r) * 0.9, p.beta);
    } else {
      let r;
      do { r = -3.2 * Math.log((1 - rnd()) * (1 - rnd())); } while (r < 1.5 || r > 15);
      const w = rnd() * 2 * Math.PI;
      x = r * Math.cos(w); y = r * Math.sin(w);
    }
    vek(x, y, sech2(0.045), new THREE.Vector3()).toArray(p3, i * 3);
    f.set([0.045, 0.032, 0.026], i * 3);
    g[i] = 0.32;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(p3, 3));
  geo.setAttribute("farbe", new THREE.BufferAttribute(f, 3));
  geo.setAttribute("groesse", new THREE.BufferAttribute(g, 1));
  const m = teilchenMaterial(THREE.NormalBlending, 22);
  // Bei normaler Überblendung bestimmt Alpha die Deckkraft: Staub nur leicht deckend
  m.fragmentShader = m.fragmentShader.replace("exp(-r2 * 4.0)", "exp(-r2 * 3.0) * 0.07");
  const p = new THREE.Points(geo, m);
  p.frustumCulled = false;
  p.renderOrder = 1;
  scene.add(p);
  return p;
})();

// ─── Kugelsternhaufen ───
const haufenDaten = await (await fetch("kugelsternhaufen.json")).json();
const haufen = haufenDaten.haufen.map(([id, name, l, b, rSonne, x, y, z, feh, mv, rh, kollaps]) => ({
  id, name: name || id, katalog: id, l, b, rSonne, feh, mv, rh, kollaps,
  pos: vek(x, y, z), rGc: Math.hypot(x, y, z), hoehe: z,
  beschriftet: /^M\d/.test(name) || name === "Omega Centauri" || name === "47 Tucanae",
}));
const haufenPunkte = (() => {
  const n = haufen.length, p3 = new Float32Array(n * 3), f = new Float32Array(n * 3), g = new Float32Array(n);
  haufen.forEach((h, i) => {
    h.pos.toArray(p3, i * 3);
    f.set([1.0, 0.86, 0.58], i * 3);
    g[i] = h.mv == null ? 3 : Math.min(Math.max(3 + (-h.mv - 6) * 1.1, 2.2), 8.5); // Pixel, unabhängig vom Abstand
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(p3, 3));
  geo.setAttribute("farbe", new THREE.BufferAttribute(f, 3));
  geo.setAttribute("groesse", new THREE.BufferAttribute(g, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { pixel: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 farbe;
      attribute float groesse;
      uniform float pixel;
      varying vec3 vFarbe;
      void main() {
        gl_PointSize = groesse * pixel;
        vFarbe = farbe;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vFarbe;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d) * 4.0;
        if (r2 > 1.0) discard;
        gl_FragColor = vec4(vFarbe, exp(-r2 * 2.5));
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(geo, m);
  p.frustumCulled = false;
  p.renderOrder = 2;
  scene.add(p);
  return p;
})();

// Schwerpunkt der Kugelsternhaufen (Shapley 1918)
const schwerpunkt = haufen.reduce((s, h) => s.add(h.pos), new THREE.Vector3()).divideScalar(haufen.length);

// ─── Orte: Sonne, Zentrum ───
const SONNE_POS = vek(-R0, 0, Z_SONNE);
const orte = (() => {
  const p3 = new Float32Array([...SONNE_POS.toArray(), 0, 0, 0]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(p3, 3));
  geo.setAttribute("farbe", new THREE.BufferAttribute(new Float32Array([1, 0.9, 0.4, 1, 1, 1]), 3));
  geo.setAttribute("groesse", new THREE.BufferAttribute(new Float32Array([7, 6]), 1));
  const p = new THREE.Points(geo, haufenPunkte.material);
  p.frustumCulled = false;
  p.renderOrder = 3;
  scene.add(p);
  return p;
})();

// ─── Raster: Ringe alle 10.000 Lichtjahre und die Sonnenbahn ───
const raster = new THREE.Group();
{
  const material = new THREE.LineBasicMaterial({ color: 0x8892a4, transparent: true, opacity: 0.22, depthWrite: false });
  for (let lj = 10000; lj <= 60000; lj += 10000) {
    const r = lj / LJ_PRO_KPC, pts = [];
    for (let i = 0; i <= 160; i++) pts.push(new THREE.Vector3(r * Math.cos(i / 80 * Math.PI), 0, r * Math.sin(i / 80 * Math.PI)));
    raster.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material));
  }
  const bahnPts = [];
  for (let i = 0; i <= 256; i++) bahnPts.push(new THREE.Vector3(R0 * Math.cos(i / 128 * Math.PI), Z_SONNE, R0 * Math.sin(i / 128 * Math.PI)));
  const bahn = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bahnPts),
    new THREE.LineDashedMaterial({ color: 0xffe27a, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.45 }));
  bahn.computeLineDistances();
  raster.add(bahn);
  scene.add(raster);
}

// ─── Beschriftungen ───
const labelEbene = document.getElementById("labels");
function knopf(text, klasse, beiKlick) {
  const el = document.createElement(beiKlick ? "button" : "span");
  if (beiKlick) { el.type = "button"; el.addEventListener("click", beiKlick); }
  el.className = `label ${klasse}`;
  el.textContent = text;
  labelEbene.appendChild(el);
  return el;
}
const feste = [];
feste.push({ el: knopf("Sonne", "ort", () => waehle({ art: "sonne" })), pos: SONNE_POS, versatz: 10, gruppe: "ort" });
feste.push({ el: knopf("Sagittarius A*", "ort", () => waehle({ art: "zentrum" })), pos: new THREE.Vector3(), versatz: 10, gruppe: "ort" });
feste.push({
  el: knopf("Balken", "arm", () => waehle({ art: "balken" })),
  pos: vek(...ausPolar(BALKEN.halblaenge * 0.75, BALKEN.winkel + 180), 0), versatz: 0, gruppe: "arm",
});
for (const a of ARME) {
  const el = knopf(a.name, "arm", () => waehle({ art: "arm", arm: a }));
  el.style.setProperty("--farbe", a.farbe);
  feste.push({ el, pos: vek(...ausPolar(armRadius(a, a.labelBeta), a.labelBeta), 0), versatz: 0, gruppe: "arm" });
}
for (let lj = 10000; lj <= 50000; lj += 10000) {
  const r = lj / LJ_PRO_KPC;
  feste.push({ el: knopf(`${(lj / 1000).toLocaleString("de-DE")}.000 Lj`, "ring"), pos: vek(...ausPolar(r, 215), 0), versatz: 0, gruppe: "ring" });
}
const shapleyLabel = { el: knopf("Schwerpunkt der Kugelsternhaufen", "shapley"), pos: schwerpunkt, versatz: 10, gruppe: "shapley" };
feste.push(shapleyLabel);
const MAX_HAUFEN_LABELS = 10;
const haufenLabels = Array.from({ length: MAX_HAUFEN_LABELS }, () => {
  const el = knopf("", "haufen", () => waehle({ art: "haufen", haufen: haufen[+el.dataset.i] }));
  el.hidden = true;
  return el;
});
const markierung = document.getElementById("markierung");

// ─── Bedienung ───
const $ = id => document.getElementById(id);
const ui = {
  info: $("info"), infoTitel: $("info-titel"), infoArt: $("info-art"), infoText: $("info-text"), infoWerte: $("info-werte"),
  infoZu: $("info-zu"), menge: $("menge"), weniger: $("btn-weniger"), mehr: $("btn-mehr"),
};
let neuZeichnen = true;
const zeichnen = () => { neuZeichnen = true; };
const an = { namen: true, raster: true, haufen: true, shapley: false };
function umschalter(id, wenn) {
  const k = $(id);
  k.addEventListener("click", () => { wenn(k.classList.toggle("aktiv")); zeichnen(); });
}
umschalter("btn-namen", v => { an.namen = v; labelEbene.hidden = !v; });
umschalter("btn-raster", v => { an.raster = v; raster.visible = v; });
umschalter("btn-haufen", v => { an.haufen = v; haufenPunkte.visible = v; if (!v && fokus?.art === "haufen") waehle(null); });
umschalter("btn-shapley", v => { an.shapley = v; });
umschalter("btn-staub", v => { staub.visible = v; });
umschalter("btn-drehen", v => { controls.autoRotate = v; });

// Bei weniger Teilchen werden sie größer und heller, damit die Arme zusammenhängend bleiben und die Galaxis
// nicht verblasst. Die Gesamthelligkeit (Zahl × Fläche × Helligkeit) bleibt ungefähr gleich, die Helligkeit
// je Teilchen ist begrenzt, damit einzelne nicht grell werden. Der Staub wird im gleichen Verhältnis verringert.
function zeigeMenge() {
  const n = STUFEN[stufe];
  ui.menge.textContent = `${n.toLocaleString("de-DE")} Teilchen`;
  ui.weniger.disabled = stufe === 0;
  ui.mehr.disabled = stufe === STUFEN.length - 1;
  sterne.geometry.setDrawRange(0, n);
  const verhaeltnis = 280000 / n, faktor = Math.pow(verhaeltnis, 0.3);
  sterne.material.uniforms.faktor.value = faktor;
  sterne.material.uniforms.hell.value = Math.min(verhaeltnis / (faktor * faktor), 3);
  staub.geometry.setDrawRange(0, Math.max(Math.round(N_STAUB * n / N), 2000));
  zeichnen();
}
ui.weniger.addEventListener("click", () => { stufe = Math.max(stufe - 1, 0); zeigeMenge(); });
ui.mehr.addEventListener("click", () => { stufe = Math.min(stufe + 1, STUFEN.length - 1); zeigeMenge(); });
zeigeMenge();

// ─── Ansichten ───
const ANSICHTEN = {
  schraeg: { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(-26, 27, 30) },
  oben: { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(-0.05, 52, 0) },
  seite: { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(0, 0.4, 46) },
  sonne: { ziel: SONNE_POS.clone(), kamera: SONNE_POS.clone().add(new THREE.Vector3(-3.2, 2.4, 2.8)) },
  zentrum: { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(-5.5, 4.2, 6) },
  halo: { ziel: new THREE.Vector3(), kamera: new THREE.Vector3(-62, 48, 72) },
};
let flug = null;
// Im Hochformat weiter weg, damit die Scheibe in die Breite passt
const hochformat = () => (camera.aspect < 1 ? Math.min(0.8 / camera.aspect, 2.2) : 1);
const kameraFuer = a => a.kamera.clone().sub(a.ziel).multiplyScalar(hochformat()).add(a.ziel);
function fliege(name) {
  const a = ANSICHTEN[name];
  flug = { t: 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone(), nachZiel: a.ziel, nachKamera: kameraFuer(a) };
  document.querySelectorAll(".ansicht").forEach(b => b.classList.toggle("aktiv", b.id === `ansicht-${name}`));
}
for (const name of Object.keys(ANSICHTEN)) $(`ansicht-${name}`).addEventListener("click", () => fliege(name));
controls.addEventListener("start", () => document.querySelectorAll(".ansicht").forEach(b => b.classList.remove("aktiv")));
camera.aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
camera.position.copy(kameraFuer(ANSICHTEN.schraeg));
controls.target.copy(ANSICHTEN.schraeg.ziel);

// ─── Auswahl und Infobox ───
let fokus = null;
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const lj = kpc => `${zahl(Math.round(kpc * LJ_PRO_KPC / 100) * 100)} Lj`;

function waehle(auswahl) {
  fokus = auswahl;
  ui.info.hidden = !auswahl;
  markierung.hidden = !auswahl || auswahl.art !== "haufen";
  zeichnen();
  if (!auswahl) return;
  const zeilen = [];
  let titel, art = "", text = "", farbeTitel = "#ffe27a";
  if (auswahl.art === "haufen") {
    const h = auswahl.haufen;
    titel = h.name; art = h.name !== h.katalog ? `Kugelsternhaufen ${h.katalog}` : "Kugelsternhaufen";
    farbeTitel = "#ffd9a0";
    text = { "Omega Centauri": "Der massereichste Kugelsternhaufen der Milchstraße mit rund 10 Millionen Sternen. Seine Sterne sind unterschiedlich alt und unterschiedlich zusammengesetzt. Vermutlich ist er der Kern einer Zwerggalaxie, die die Milchstraße verschluckt hat.",
      "47 Tucanae": "Nach Omega Centauri der hellste Kugelsternhaufen am Himmel, mit bloßem Auge neben der Kleinen Magellanschen Wolke zu sehen.",
      M13: "Der bekannteste Kugelsternhaufen des Nordhimmels, im Herkules. 1974 schickte das Arecibo-Teleskop eine Radiobotschaft in seine Richtung.",
      M54: "Liegt im Kern der Sagittarius-Zwerggalaxie, die gerade von der Milchstraße zerrissen wird. Er gehörte also ursprünglich nicht zur Milchstraße.",
      M4: "Einer der nächsten Kugelsternhaufen, gut 7.000 Lichtjahre entfernt, im Skorpion nahe Antares." }[h.name] ?? TEXTE.kugelsternhaufen.text;
    zeilen.push(["Entfernung zur Sonne", lj(h.rSonne)]);
    zeilen.push(["Abstand zum Zentrum", lj(h.rGc)]);
    zeilen.push([h.hoehe >= 0 ? "Über der Scheibe" : "Unter der Scheibe", lj(Math.abs(h.hoehe))]);
    if (h.mv != null) {
      zeilen.push(["Absolute Helligkeit", `${zahl(h.mv, 2)} mag`]);
      zeilen.push(["Leuchtkraft", `${zahl(Math.pow(10, -0.4 * (h.mv - 4.83)), 0)} × Sonne`]);
    }
    if (h.feh != null) zeilen.push(["Metallgehalt [Fe/H]", `${zahl(h.feh, 2)} (${zahl(Math.pow(10, h.feh) * 100, h.feh < -1 ? 1 : 0)} % der Sonne)`]);
    if (h.rh) zeilen.push(["Halblichtradius", `${zahl(h.rh * 3.26156, 0)} Lj`]);
    if (h.kollaps) zeilen.push(["Kern", h.kollaps === 2 ? "kollabiert" : "vermutlich kollabiert"]);
    zeilen.push(["Galaktische Länge, Breite", `${zahl(h.l, 1)}°, ${zahl(h.b, 1)}°`]);
  } else if (auswahl.art === "arm") {
    const a = auswahl.arm;
    titel = a.name; art = a.haupt ? "Hauptarm der Milchstraße" : "Spiralarm"; text = a.text; farbeTitel = a.farbe;
    zeilen.push(["Steigungswinkel", a.psiVor === a.psiNach ? `${zahl(a.psiVor, 1)}°` : `${zahl(a.psiVor, 1)}° / ${zahl(a.psiNach, 1)}° (Knick)`]);
    zeilen.push(["Abstand zum Zentrum am Knick", lj(a.rKnick)]);
    zeilen.push(["Breite (1σ)", lj(a.breite)]);
    zeilen.push(["Gemessen über", `${a.gemessen[1] - a.gemessen[0]}° Azimut`]);
  } else {
    const t = TEXTE[auswahl.art];
    titel = t.name; art = t.art; text = t.text;
    if (auswahl.art === "sonne") {
      zeilen.push(["Abstand zum Zentrum", `${lj(R0)} (${zahl(R0, 2)} kpc)`]);
      zeilen.push(["Höhe über der Ebene", `${zahl(Z_SONNE * LJ_PRO_KPC, 0)} Lj`]);
      zeilen.push(["Umlaufgeschwindigkeit", `${V_SONNE} km/s`]);
      zeilen.push(["Umlaufrichtung", "vom galaktischen Nordpol aus im Uhrzeigersinn"]);
      const umlauf = 2 * Math.PI * R0 * 3.0857e16 / V_SONNE / 3.15576e13; // Mio. Jahre
      zeilen.push(["Ein Umlauf", `etwa ${zahl(Math.round(umlauf / 10) * 10)} Mio. Jahre`]);
    } else if (auswahl.art === "zentrum") {
      zeilen.push(["Entfernung zur Sonne", lj(Math.hypot(R0, Z_SONNE))]);
      zeilen.push(["Masse", "rund 4 Mio. Sonnenmassen"]);
    } else if (auswahl.art === "balken") {
      zeilen.push(["Halblänge", lj(BALKEN.halblaenge)]);
      zeilen.push(["Winkel zur Linie Sonne–Zentrum", `${BALKEN.winkel}°`]);
    }
  }
  ui.infoTitel.textContent = titel;
  ui.infoTitel.style.setProperty("--farbe", farbeTitel);
  ui.infoArt.textContent = art;
  ui.infoText.textContent = text;
  ui.infoWerte.replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    return [dt, dd];
  }));
}
ui.infoZu.addEventListener("click", () => waehle(null));
document.addEventListener("keydown", e => { if (e.key === "Escape") waehle(null); });

// Klick: nächster Kugelsternhaufen auf dem Bildschirm
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let druck = null;
canvas.addEventListener("pointerdown", e => { druck = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", e => {
  if (!druck || Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 5 || !an.haufen) return;
  const r = canvas.getBoundingClientRect();
  let bester = null, besterAbstand = 14;
  for (const h of haufen) {
    const p = tmp.copy(h.pos).project(camera);
    if (p.z > 1) continue;
    const d = Math.hypot((p.x + 1) / 2 * r.width - (e.clientX - r.left), (1 - p.y) / 2 * r.height - (e.clientY - r.top));
    if (d < besterAbstand) { besterAbstand = d; bester = h; }
  }
  waehle(bester ? { art: "haufen", haufen: bester } : null);
});

// ─── Bild ───
function schirm(v, b, h) {
  const p = tmp.copy(v).project(camera);
  return p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 ? { x: (p.x + 1) / 2 * b, y: (1 - p.y) / 2 * h } : null;
}

function setzeLabels() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  if (fokus?.art === "haufen") {
    const p = schirm(fokus.haufen.pos, b, h);
    markierung.hidden = !p;
    if (p) markierung.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }
  if (!an.namen) return;
  const abstand = camera.position.length();
  const blick = tmp2.copy(camera.position).sub(controls.target).normalize();
  const ringe = [];
  for (const f of feste) {
    let sichtbar = true;
    if (f.gruppe === "ring") sichtbar = an.raster && abstand < 80;
    else if (f.gruppe === "arm") sichtbar = abstand < 75 && Math.abs(blick.y) > 0.18; // in Kantenansicht überlagern sie sich
    else if (f.gruppe === "shapley") sichtbar = an.shapley;
    let p = sichtbar ? schirm(f.pos, b, h) : null;
    // Ringbeschriftungen, die sich mit einer schon gesetzten überlappen, weglassen
    if (p && f.gruppe === "ring") {
      if (ringe.some(q => Math.abs(q.x - p.x) < 64 && Math.abs(q.y - p.y) < 14)) p = null;
      else ringe.push(p);
    }
    f.el.hidden = !p;
    if (p) f.el.style.transform = `translate(${p.x}px, ${p.y + f.versatz}px) translateX(-50%)`;
  }
  // Kugelsternhaufen: die von der Kamera aus hellsten benannten, ohne Überlappung
  let n = 0;
  if (an.haufen) {
    const kandidaten = haufen.filter(k => k.beschriftet && k.mv != null)
      .map(k => ({ k, m: k.mv + 5 * Math.log10(camera.position.distanceTo(k.pos)) }))
      .sort((x, y) => x.m - y.m);
    const belegt = feste.filter(f => !f.el.hidden).map(f => schirm(f.pos, b, h)).filter(Boolean);
    for (const { k } of kandidaten) {
      if (n >= MAX_HAUFEN_LABELS) break;
      const p = schirm(k.pos, b, h);
      if (!p || belegt.some(q => Math.abs(q.x - p.x) < 80 && Math.abs(q.y - p.y) < 16)) continue;
      belegt.push(p);
      const el = haufenLabels[n++];
      if (el.dataset.i !== String(haufen.indexOf(k))) { el.dataset.i = haufen.indexOf(k); el.textContent = k.name; }
      el.hidden = false;
      el.style.transform = `translate(${p.x}px, ${p.y + 6}px) translateX(-50%)`;
    }
  }
  for (; n < MAX_HAUFEN_LABELS; n++) haufenLabels[n].hidden = true;
}

function fenstergroesse() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
  const px = renderer.getPixelRatio();
  const skala = h * px / (2 * Math.tan(camera.fov * DEG / 2));
  sterne.material.uniforms.skala.value = skala;
  sterne.material.uniforms.maxPx.value = 5 * px;
  staub.material.uniforms.skala.value = skala;
  staub.material.uniforms.maxPx.value = 10 * px;
  haufenPunkte.material.uniforms.pixel.value = px;
  zeichnen();
}
window.addEventListener("resize", fenstergroesse);
fenstergroesse();

// Gezeichnet wird nur, wenn sich etwas ändert. Dauert ein Bild während einer Bewegung zu lange,
// wird die Teilchenzahl eine Stufe gesenkt.
const glaett = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let letzteZeit = performance.now(), langsam = 0, gemessen = 0;
function bild(jetzt) {
  requestAnimationFrame(bild);
  const dt = Math.min((jetzt - letzteZeit) / 1000, 0.1);
  letzteZeit = jetzt;
  if (flug) {
    flug.t = Math.min(flug.t + dt / 1.6, 1);
    const e = glaett(flug.t);
    controls.target.lerpVectors(flug.vonZiel, flug.nachZiel, e);
    camera.position.lerpVectors(flug.vonKamera, flug.nachKamera, e);
    if (flug.t >= 1) flug = null;
    neuZeichnen = true;
  }
  const bewegt = controls.update();
  if (!bewegt && !neuZeichnen) { gemessen = 0; return; }
  neuZeichnen = false;

  // Leistung nur bei fortlaufender Bewegung messen
  if (gemessen++ > 2) {
    langsam = dt > 0.045 ? langsam + 1 : Math.max(langsam - 1, 0);
    if (langsam > 25 && stufe > 0) { stufe--; zeigeMenge(); langsam = 0; }
  }
  renderer.render(scene, camera);
  setzeLabels();
}
requestAnimationFrame(bild);
