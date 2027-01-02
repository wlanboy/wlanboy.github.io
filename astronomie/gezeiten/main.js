import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { gestein, scheinTextur } from "../sonnensystem/texturen.js";
import { sonne, mond, kartesisch, jdAusMs, msAusJd } from "../finsternisse/rechnung.js";
import {
  schiefe, deklination, sternzeit, tageslaenge, mittagshoehe, sonnenlaengeErreicht,
  mondFlut, sonnenFlut, modellHub, MODELL_SPRING, MODELL_NIPP,
  vorhersage, scheitel, kennwerte, mondphaseNach, grosseUndKleine, norm360, norm180,
} from "./rechnung.js";
import { diagramm } from "./diagramme.js";

const DEG = Math.PI / 180;
const JD_MIN = 2415020.5; // 1. Januar 1900
const JD_MAX = 2488069.5; // 31. Dezember 2099
const $ = id => document.getElementById(id);

async function ladeJson(datei) {
  const antwort = await fetch(new URL(datei, import.meta.url));
  if (!antwort.ok) throw new Error(`${datei}: HTTP ${antwort.status}`);
  return antwort.json();
}
const [kuesten, { pegel: PEGEL }] = await Promise.all([ladeJson("kuesten.json"), ladeJson("pegel.json")]);

// Szene: Sonne im Ursprung, Ekliptik des Datums, Einheit Erdradius. three.js: y = Ekliptikpol.
const R_BAHN = 16, R_MONDBAHN = 5, R_MOND = 0.27;
const WASSER_BASIS = 1.18, WASSER_PRO_M = 0.58; // Überhöhung: 0,58 Erdradien je Meter, etwa 3,7 Mio.
const Y = new THREE.Vector3(0, 1, 0);
const vek = ([x, y, z], out = new THREE.Vector3()) => out.set(x, z, -y);

// ─── Grundgerüst ───
const canvas = $("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 1000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false; // die Kamera folgt der Erde
controls.minDistance = 1.9;
controls.maxDistance = 120;

{
  const n = 2500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = Math.random() * 2 - 1, phi = Math.random() * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    pos.set([500 * r * Math.cos(phi), 500 * z, 500 * r * Math.sin(phi)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.2, sizeAttenuation: false, color: 0x8890a0 })));
}

// ─── Erdoberfläche aus den Küstenlinien ───
function erdTextur() {
  const cv = document.createElement("canvas");
  cv.width = 2048; cv.height = 1024;
  const ctx = cv.getContext("2d");
  const flaechen = liste => {
    ctx.beginPath();
    for (const ring of liste) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = (ring[i] + 180) / 360 * cv.width, y = (90 - ring[i + 1]) / 180 * cv.height;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
  };
  ctx.fillStyle = "#1f4f86";
  ctx.fillRect(0, 0, cv.width, cv.height);
  // Land nach Breite gefärbt: tropisch grün, Wüstengürtel, gemäßigt, Tundra, Eis. Nur zur Orientierung
  const land = ctx.createLinearGradient(0, 0, 0, cv.height);
  for (const [breite, farbe] of [[90, "#e8eef2"], [76, "#dfe6ea"], [68, "#8d9480"], [55, "#5f7d4c"], [40, "#7f8a52"], [25, "#b59f68"],
    [10, "#5e8446"], [-8, "#4d7c40"], [-25, "#a8935c"], [-40, "#75854f"], [-60, "#dfe6ea"], [-90, "#f2f5f7"]]) {
    land.addColorStop((90 - breite) / 180, farbe);
  }
  flaechen(kuesten.land);
  ctx.fillStyle = land;
  ctx.fill("evenodd");
  ctx.strokeStyle = "rgba(15,35,50,0.5)";
  ctx.stroke();
  flaechen(kuesten.seen);
  ctx.fillStyle = "#1f4f86";
  ctx.fill("evenodd");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const zurSonne = { value: new THREE.Vector3(1, 0, 0) };
const VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec2 vUv;
  void main() {
    vNormal = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
// nacht: Resthelligkeit der Nachtseite, damit die Kontinente erkennbar bleiben
const koerperMaterial = (map, nacht, richtung = zurSonne) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map }, nacht: { value: nacht }, sonnenDir: richtung },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform float nacht;
    uniform vec3 sonnenDir;
    varying vec3 vNormal;
    varying vec2 vUv;
    void main() {
      float l = dot(normalize(vNormal), sonnenDir);
      float licht = smoothstep(-0.02, 0.03, l) * (0.35 + 0.75 * max(l, 0.0));
      gl_FragColor = vec4(texture2D(map, vUv).rgb * mix(nacht, 1.0, licht), 1.0);
      #include <colorspace_fragment>
    }`,
});

const kugel = new THREE.SphereGeometry(1, 96, 48);
const texErde = erdTextur();

function breitenkreis(breite, farbe, deckkraft) {
  const punkte = [];
  for (let i = 0; i <= 180; i++) {
    const w = i * 2 * DEG;
    punkte.push(new THREE.Vector3(Math.cos(breite * DEG) * Math.cos(w), Math.sin(breite * DEG), Math.cos(breite * DEG) * Math.sin(w)).multiplyScalar(1.003));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(punkte),
    new THREE.LineBasicMaterial({ color: farbe, transparent: true, opacity: deckkraft }));
}
const achse = (laenge, deckkraft) => new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, laenge, 8),
  new THREE.MeshBasicMaterial({ color: 0xff8f8f, transparent: true, opacity: deckkraft }));
const richteAchse = (gruppe, jd) => gruppe.quaternion.setFromUnitVectors(Y, vek(kartesisch(90, 90 - schiefe(jd), 1)));

const erde = (() => {
  const gruppe = new THREE.Group();
  const mesh = new THREE.Mesh(kugel, koerperMaterial(texErde, 0.13));
  const kreise = new THREE.Group();
  for (const [b, farbe, d] of [[0, 0xffffff, 0.45], [23.44, 0xf5c46b, 0.45], [-23.44, 0xf5c46b, 0.45], [66.56, 0x9fb4ff, 0.55], [-66.56, 0x9fb4ff, 0.55]]) {
    kreise.add(breitenkreis(b, farbe, d));
  }
  // Gewählter Breitengrad: Tagbogen hell, Nachtbogen dunkel
  const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { sonnenDir: zurSonne },
    vertexShader: /* glsl */ `
      varying vec3 vRicht;
      void main() {
        vec4 p = vec4(position, 1.0);
        vRicht = mat3(modelMatrix) * position;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sonnenDir;
      varying vec3 vRicht;
      void main() {
        bool tag = dot(normalize(vRicht), sonnenDir) > -0.0145; // Sonne höher als −0,833°
        gl_FragColor = vec4(tag ? vec3(1.0, 0.45, 0.02) : vec3(0.06, 0.16, 0.5), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  gruppe.add(mesh, kreise, ring, achse(3.1, 0.9));
  const pegelPunkt = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  mesh.add(pegelPunkt);
  scene.add(gruppe);
  return { gruppe, mesh, ring, pegelPunkt };
})();

const zenitPunkt = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd75e }));
scene.add(zenitPunkt);

const mondMesh = new THREE.Mesh(kugel, koerperMaterial(gestein("#c4c2bc", "#77746e", 23, 220), 0.12));
mondMesh.scale.setScalar(R_MOND);
scene.add(mondMesh);

{
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.3, 48, 24), new THREE.MeshBasicMaterial({ color: 0xffdf8a }));
  const schein = new THREE.Sprite(new THREE.SpriteMaterial({
    map: scheinTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  schein.scale.setScalar(7);
  mesh.add(schein);
  scene.add(mesh);
}

// ─── Wasserhülle: Gleichgewichtsgezeit, stark überhöht ───
const wasser = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), new THREE.ShaderMaterial({
  uniforms: {
    sonnenDir: zurSonne, mondDir: { value: new THREE.Vector3(1, 0, 0) },
    hMond: { value: 0.36 }, hSonne: { value: 0.16 }, basis: { value: WASSER_BASIS }, proM: { value: WASSER_PRO_M },
  },
  vertexShader: /* glsl */ `
    uniform vec3 sonnenDir, mondDir;
    uniform float hMond, hSonne, basis, proM;
    varying vec3 vNormal, vBlick;
    varying float vHoehe;
    void main() {
      vec3 n = normalize(position);
      float cm = dot(n, mondDir), cs = dot(n, sonnenDir);
      vHoehe = hMond * (1.5 * cm * cm - 0.5) + hSonne * (1.5 * cs * cs - 0.5); // P2(cos z)
      float r = basis + proM * vHoehe;
      // Normale der verformten Fläche: Radius minus tangentialer Gradient
      vec3 g = 3.0 * proM * (hMond * cm * (mondDir - cm * n) + hSonne * cs * (sonnenDir - cs * n));
      vNormal = normalize(n - g / r);
      vec4 welt = modelMatrix * vec4(n * r, 1.0);
      vBlick = normalize(cameraPosition - welt.xyz);
      gl_Position = projectionMatrix * viewMatrix * welt;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal, vBlick;
    varying float vHoehe;
    void main() {
      float rand = 1.0 - abs(dot(normalize(vNormal), normalize(vBlick)));
      vec3 farbe = mix(vec3(0.05, 0.22, 0.55), vec3(0.25, 0.65, 1.0), smoothstep(-0.25, 0.5, vHoehe));
      gl_FragColor = vec4(farbe, 0.16 + 0.75 * pow(rand, 2.2));
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false,
}));
scene.add(wasser);

// ─── Erdbahn mit den vier Jahreszeitenpunkten ───
const kreisPunkte = r => Array.from({ length: 257 }, (_, i) => new THREE.Vector3(r * Math.cos(i / 128 * Math.PI), 0, r * Math.sin(i / 128 * Math.PI)));
const erdBahn = new THREE.Line(new THREE.BufferGeometry().setFromPoints(kreisPunkte(R_BAHN)),
  new THREE.LineBasicMaterial({ color: 0xf5c46b, transparent: true, opacity: 0.35 }));
scene.add(erdBahn);
const mondBahn = new THREE.Line(new THREE.BufferGeometry().setFromPoints(kreisPunkte(R_MONDBAHN)),
  new THREE.LineBasicMaterial({ color: 0xaab4c8, transparent: true, opacity: 0.35 }));
scene.add(mondBahn);

const jahresPunkte = [
  [0, "Tagundnachtgleiche März"], [90, "Sonnenwende Juni"], [180, "Tagundnachtgleiche September"], [270, "Sonnenwende Dezember"],
].map(([laenge, text]) => {
  const dir = vek(kartesisch(laenge, 0, 1));
  const gruppe = new THREE.Group();
  gruppe.add(new THREE.Mesh(kugel, koerperMaterial(texErde, 0.1, { value: dir })), achse(3.1, 0.6), breitenkreis(0, 0xffffff, 0.3));
  richteAchse(gruppe, 2461000);
  gruppe.position.copy(dir).multiplyScalar(-R_BAHN);
  scene.add(gruppe);
  return { gruppe, text };
});

const sonnenLinie = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]),
  new THREE.LineDashedMaterial({ color: 0xf5c46b, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.6 }));
scene.add(sonnenLinie);

// ─── Beschriftungen ───
const labelEbene = $("labels");
function label(text, farbe, klasse = "") {
  const el = document.createElement("span");
  el.className = `label ${klasse}`;
  el.textContent = text;
  el.style.setProperty("--farbe", farbe);
  labelEbene.appendChild(el);
  return { el, pos: new THREE.Vector3(), r: 0, an: true };
}
const labels = {
  sonne: label("Sonne", "#ffd36b"),
  mond: label("Mond", "#d8d6d0"),
  nord: label("N", "#ffb0b0"),
  sued: label("S", "#ffb0b0"),
  zenit: label("Sonne im Zenit", "#ffd75e", "fein"),
  pegel: label("", "#ffffff"),
  richtung: label("zur Sonne", "#f5c46b", "fein"),
};
labels.sonne.r = 1.3;
labels.mond.r = R_MOND;
for (const p of jahresPunkte) {
  p.label = label(p.text, "#e6d3a8", "fein");
  p.label.pos.copy(p.gruppe.position);
  p.label.r = 1.5;
}

// ─── Zustand und Zeit ───
const TEMPI = [
  { text: "10 Min./s", tage: 10 / 1440 },
  { text: "1 Std./s", tage: 1 / 24 },
  { text: "6 Std./s", tage: 0.25 },
  { text: "1 Tag/s", tage: 1 },
  { text: "1 Woche/s", tage: 7 },
  { text: "1 Monat/s", tage: 30.4375 },
];
let jd = jdAusMs(Date.now());
let laeuft = true, richtung = 1, tempo = 4;
let modus = "jahr", breite = 52.5, pegel = PEGEL[0];
let kurve = null, kurveJd = 0; // Vorhersagefunktion des Pegels und ihr Bezugszeitpunkt

const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const zwei = n => String(n).padStart(2, "0");
const mitVorzeichen = (v, stellen = 0) => `${v >= 0 ? "+" : "−"}${zahl(Math.abs(v), stellen)}`;
const meter = cm => `${mitVorzeichen(cm / 100, 2)} m`;
const stunden = h => {
  const min = Math.round(h * 60);
  return `${Math.floor(min / 60)} Std. ${zwei(min % 60)} Min.`;
};
const breiteText = b => (Math.abs(b) < 0.05 ? "0° (Äquator)" : `${zahl(Math.abs(b), b % 1 ? 1 : 0)}° ${b > 0 ? "N" : "S"}`);
const datumText = (t, mitZeit = true) => {
  const d = new Date(msAusJd(t));
  return `${zwei(d.getUTCDate())}.${zwei(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`
    + (mitZeit ? ` · ${zwei(d.getUTCHours())}:${zwei(d.getUTCMinutes())} UT` : "");
};
const formate = new Map();
function ortszeit(t, optionen) {
  const schluessel = pegel.zone + JSON.stringify(optionen);
  if (!formate.has(schluessel)) formate.set(schluessel, new Intl.DateTimeFormat("de-DE", { timeZone: pegel.zone, ...optionen }));
  return formate.get(schluessel).format(new Date(msAusJd(t)));
}
const UHR = { hour: "2-digit", minute: "2-digit" };
const DATUM_UHR = { day: "2-digit", month: "2-digit", ...UHR };
const TAG_UHR = { weekday: "short", day: "2-digit", month: "2-digit", ...UHR };

function zeigeSteuerung() {
  $("btn-play").textContent = laeuft ? "⏸" : "▶";
  $("btn-play").setAttribute("aria-label", laeuft ? "Anhalten" : "Abspielen");
  $("btn-play").classList.toggle("aktiv", laeuft);
  $("btn-zurueck").classList.toggle("aktiv", laeuft && richtung < 0);
  $("btn-vor").classList.toggle("aktiv", laeuft && richtung > 0);
  $("tempo").textContent = (richtung < 0 ? "− " : "") + TEMPI[tempo].text;
}
function spule(r) {
  if (laeuft && richtung === r) tempo = Math.min(tempo + 1, TEMPI.length - 1);
  richtung = r;
  laeuft = true;
  zeigeSteuerung();
}
function synchronisiereEingabe() {
  if (document.activeElement === $("datum-eingabe")) return;
  $("datum-eingabe").value = new Date(msAusJd(jd)).toISOString().slice(0, 10);
}
function setzeJd(neu, anhalten = false) {
  jd = Math.min(JD_MAX, Math.max(JD_MIN, neu));
  if (anhalten) { laeuft = false; zeigeSteuerung(); }
  synchronisiereEingabe();
  letzteAnzeige = 0;
}
$("btn-play").addEventListener("click", () => { laeuft = !laeuft; zeigeSteuerung(); synchronisiereEingabe(); });
$("btn-zurueck").addEventListener("click", () => spule(-1));
$("btn-vor").addEventListener("click", () => spule(1));
$("tempo").addEventListener("click", () => { tempo = (tempo + 1) % TEMPI.length; zeigeSteuerung(); });
$("btn-heute").addEventListener("click", () => setzeJd(jdAusMs(Date.now())));
document.querySelectorAll("[data-laenge]").forEach(b => b.addEventListener("click", () => setzeJd(sonnenlaengeErreicht(jd, +b.dataset.laenge), true)));
document.querySelectorAll("[data-phase]").forEach(b => b.addEventListener("click", () => setzeJd(mondphaseNach(jd + 0.5, +b.dataset.phase), true)));
const springeZuTide = gross => {
  const treffer = grosseUndKleine(pegel.tiden, jd + 1, jd + 35).find(x => x.gross === gross);
  if (treffer) setzeJd(treffer.jd, true);
};
$("btn-spring").addEventListener("click", () => springeZuTide(true));
$("btn-nipp").addEventListener("click", () => springeZuTide(false));
function springe() {
  const ms = Date.parse(`${$("datum-eingabe").value}T12:00:00Z`);
  if (Number.isNaN(ms)) { $("datum-eingabe").focus(); return; }
  $("datum-eingabe").blur();
  setzeJd(jdAusMs(ms));
}
$("btn-springen").addEventListener("click", springe);
$("datum-eingabe").addEventListener("keydown", e => { if (e.key === "Enter") springe(); });

let sonneFest = true, namenAn = true;
$("btn-sonnefest").addEventListener("click", e => { sonneFest = e.currentTarget.classList.toggle("aktiv"); });
$("btn-namen").addEventListener("click", e => { namenAn = e.currentTarget.classList.toggle("aktiv"); labelEbene.hidden = !namenAn; });
$("btn-diagramme").addEventListener("click", e => {
  e.currentTarget.setAttribute("aria-expanded", document.body.classList.toggle("diagramme-offen"));
});
document.addEventListener("keydown", e => {
  if (["INPUT", "SELECT", "SUMMARY", "BUTTON", "A"].includes(e.target.tagName)) return;
  if (e.key === " ") { e.preventDefault(); $("btn-play").click(); }
  else if (e.key === "ArrowLeft") spule(-1);
  else if (e.key === "ArrowRight") spule(1);
});

// ─── Kamera ───
// Ansichten als Abstand vom Fokus (Erde oder Sonne), festgelegt relativ zur Sonnenrichtung
let fokus = "erde", flug = null, ansicht = "seite";
const erdePos = new THREE.Vector3(), nullPunkt = new THREE.Vector3();
const fokusPos = () => (fokus === "sonne" ? nullPunkt : erdePos);

function ansichtVersatz(name) {
  const zs = zurSonne.value, quer = new THREE.Vector3().crossVectors(zs, Y).normalize(); // Sonne steht rechts
  switch (name) {
    case "umlauf": return new THREE.Vector3(50, 33, 0);
    case "sonne": return zs.clone().multiplyScalar(5.2);
    case "nordpol": return new THREE.Vector3(0, 1, 0).applyQuaternion(erde.gruppe.quaternion).multiplyScalar(5.2);
    case "oben": return new THREE.Vector3(0, 17, 0).addScaledVector(quer, 0.02);
    case "schraeg": return quer.multiplyScalar(13).add(new THREE.Vector3(0, 8, 0));
    case "nah": return quer.multiplyScalar(5).add(new THREE.Vector3(0, 2.6, 0));
    default: return quer.multiplyScalar(5.2).add(new THREE.Vector3(0, 0.5, 0));
  }
}
// Auf schmalen Anzeigen weiter weg, damit das Motiv in die Breite passt
const abstandsFaktor = () => Math.max(1, 1.25 / camera.aspect);

function waehleAnsicht(name) {
  ansicht = name;
  fokus = name === "umlauf" ? "sonne" : "erde";
  flug = { t: 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone() };
  document.querySelectorAll(".ansicht").forEach(b => b.classList.toggle("aktiv", b.dataset.ansicht === name));
}
document.querySelectorAll(".ansicht").forEach(b => b.addEventListener("click", () => waehleAnsicht(b.dataset.ansicht)));
controls.addEventListener("start", () => {
  flug = null;
  document.querySelectorAll(".ansicht").forEach(b => b.classList.remove("aktiv"));
});

function waehleModus(neu, mitHash = true) {
  modus = neu;
  document.body.classList.toggle("modus-jahr", neu === "jahr");
  document.body.classList.toggle("modus-tide", neu === "tide");
  for (const m of ["jahr", "tide"]) {
    $(`modus-${m}`).classList.toggle("aktiv", m === neu);
    $(`modus-${m}`).setAttribute("aria-pressed", m === neu);
  }
  tempo = neu === "jahr" ? 4 : 2;
  zeigeSteuerung();
  waehleAnsicht(neu === "jahr" ? "seite" : "schraeg");
  letzteAnzeige = 0;
  if (mitHash) history.replaceState(null, "", neu === "jahr" ? "#jahreszeiten" : "#gezeiten");
}
$("modus-jahr").addEventListener("click", () => waehleModus("jahr"));
$("modus-tide").addEventListener("click", () => waehleModus("tide"));
window.addEventListener("hashchange", () => waehleModus(location.hash === "#gezeiten" ? "tide" : "jahr", false));

// ─── Diagramme: Jahreszeiten ───
const MONATE = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const STUNDEN = [0, 6, 12, 18, 24].map(h => [h, String(h)]);
let jahrDaten = { jahr: null, start: 0, tage: 365 };

const diaJahr = diagramm($("dia-jahr"), {
  schritt: 1,
  lies: x => {
    const t = jahrDaten.start + Math.round(x) + 0.5;
    return `${datumText(Math.min(t, jahrDaten.start + jahrDaten.tage - 0.5), false)}: ${stunden(tageslaenge(breite, deklination(t)))}`;
  },
});
const diaBreite = diagramm($("dia-breite"), {
  schritt: 1,
  lies: x => `${breiteText(Math.round(x))}: ${stunden(tageslaenge(Math.round(x), deklination(jd)))}`,
});

const jahresAnfang = jahr => jdAusMs(Date.UTC(jahr, 0, 1));
function zeichneJahr() {
  const jahr = new Date(msAusJd(jd)).getUTCFullYear(), start = jahresAnfang(jahr), tage = jahresAnfang(jahr + 1) - start;
  jahrDaten = { jahr, start, tage };
  const dek = Array.from({ length: Math.ceil(tage / 2) + 1 }, (_, i) => [Math.min(2 * i, tage), deklination(start + Math.min(2 * i, tage))]);
  const linie = b => dek.map(([x, d]) => [x, tageslaenge(b, d)]);
  const halbkugel = breite < 0 ? -1 : 1;
  diaJahr.zeichne({
    x0: 0, x1: tage, y0: 0, y1: 24, yMarken: STUNDEN, einheit: "Std.",
    xMarken: MONATE.map((m, i) => [jdAusMs(Date.UTC(jahr, i, 15)) - start, m]),
    linien: [
      ...[0, 30, 50, 65, 80].filter(b => Math.abs(b - Math.abs(breite)) >= 4)
        .map(b => ({ punkte: linie(b * halbkugel), klasse: "linie-vergleich", name: b ? `${b}° ${halbkugel > 0 ? "N" : "S"}` : "0°" })),
      { punkte: linie(breite), klasse: "linie-licht" },
    ],
  });
  $("jahr-breite").textContent = breiteText(breite);
  $("tabelle-jahr").tBodies[0].replaceChildren(...MONATE.map((_, i) => {
    const t = jdAusMs(Date.UTC(jahr, i, 21, 12)), d = deklination(t);
    return zeile([datumText(t, false), stunden(tageslaenge(breite, d)), `${mitVorzeichen(mittagshoehe(breite, d), 1)}°`]);
  }));
}
function zeile(werte) {
  const tr = document.createElement("tr");
  tr.append(...werte.map(w => { const td = document.createElement("td"); td.textContent = w; return td; }));
  return tr;
}

let letzteDek = null;
function aktualisiereJahr() {
  const d = deklination(jd);
  if (jd < jahrDaten.start || jd >= jahrDaten.start + jahrDaten.tage || jahrDaten.breite !== breite) {
    zeichneJahr();
    jahrDaten.breite = breite;
  }
  const x = jd - jahrDaten.start, y = tageslaenge(breite, d);
  diaJahr.marken({ jetzt: x, punkt: [x, y] });
  if (letzteDek === null || Math.abs(d - letzteDek) > 0.02) {
    letzteDek = d;
    diaBreite.zeichne({
      x0: -90, x1: 90, y0: 0, y1: 24, yMarken: STUNDEN, einheit: "Std.",
      xMarken: [[-90, "90° S"], [-45, "45° S"], [0, "0°"], [45, "45° N"], [90, "90° N"]],
      linien: [{ punkte: Array.from({ length: 361 }, (_, i) => [i / 2 - 90, tageslaenge(i / 2 - 90, d)]), klasse: "linie-licht" }],
    });
  }
  diaBreite.marken({ jetzt: breite, punkt: [breite, y] });
  $("breite-datum").textContent = `am ${datumText(jd, false)}`;
}

function setzeBreite(neu) {
  breite = neu;
  $("breite").value = neu;
  $("breite-text").textContent = breiteText(neu);
  const geo = new THREE.TorusGeometry(Math.max(Math.cos(neu * DEG) * 1.004, 0.02), 0.014, 8, 256);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, Math.sin(neu * DEG) * 1.004, 0);
  erde.ring.geometry.dispose();
  erde.ring.geometry = geo;
  letzteAnzeige = 0;
}
$("breite").addEventListener("input", e => setzeBreite(+e.target.value));
for (const [name, b] of [["Nordpol", 90], ["Nordkap", 71], ["Berlin", 52.5], ["Kairo", 30], ["Äquator", 0], ["Kapstadt", -34], ["Südpol", -90]]) {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.className = "knopf";
  knopf.textContent = name;
  knopf.addEventListener("click", () => setzeBreite(b));
  $("breiten-orte").append(knopf);
}

// ─── Diagramme: Gezeiten ───
const PEGEL_TEXTE = {
  "Cuxhaven": "An der Elbmündung folgt die Springflut knapp drei Tage nach Neu- oder Vollmond.",
  "Hamburg-St. Pauli": "Die Flutwelle braucht von Cuxhaven die Elbe hinauf knapp dreieinhalb Stunden.",
  "Warnemünde": "In die Ostsee dringt kaum Gezeitenwelle ein. Die wenigen Zentimeter gehen im Wind unter.",
  "Saint-Malo": "Im Ärmelkanal staut sich die Flutwelle vor der Halbinsel Cotentin zu über zehn Metern Springtidenhub.",
  "Avonmouth": "Die trichterförmige Mündung des Severn erzeugt einen der größten Tidenhübe der Welt.",
  "Triest": "Im Mittelmeer ist der Tidenhub meist klein. Triest am Ende der Adria hat dort einen der größten.",
  "Saint John": "An der Bay of Fundy. Ganz hinten in der Bucht ist der Tidenhub noch etwa doppelt so groß.",
  "Pensacola": "Im Golf von Mexiko gibt es meist nur ein Hochwasser am Tag.",
  "San Francisco": "Die beiden Hochwasser eines Tages sind hier meist verschieden hoch.",
  "Anchorage": "Das Ende des Cook Inlet hat den größten Tidenhub der USA.",
  "Papeete": "Die Mondflut ist hier winzig, die Sonnenflut etwa gleich stark. Hochwasser ist deshalb fast immer gegen Mittag und Mitternacht.",
  "Karumba": "Am Golf von Carpentaria gibt es nur ein Hochwasser am Tag, obwohl der Hub mehrere Meter erreicht.",
};
for (const [i, p] of PEGEL.entries()) $("pegel").add(new Option(`${p.name}${p.land === p.name ? "" : `, ${p.land}`}`, i));
$("pegel").addEventListener("change", e => setzePegel(PEGEL[+e.target.value]));

function setzePegel(neu) {
  pegel = neu;
  kurve = null;
  monat = null;
  tagTabelleAb = null;
  $("pegel-text").textContent = PEGEL_TEXTE[neu.name] ?? "";
  $("pegel-text").hidden = !PEGEL_TEXTE[neu.name];
  labels.pegel.el.textContent = neu.name;
  const b = neu.breite * DEG, l = neu.laenge * DEG;
  erde.pegelPunkt.position.set(Math.cos(b) * Math.cos(l), Math.sin(b), -Math.cos(b) * Math.sin(l)).multiplyScalar(1.005);
  letzteAnzeige = 0;
}
// Die Knotenkorrektur gilt für einige Monate um kurveJd, danach wird neu angesetzt
function aktuelleKurve() {
  if (!kurve || Math.abs(jd - kurveJd) > 60) { kurve = vorhersage(pegel.tiden, jd); kurveJd = jd; }
  return kurve;
}

let monat = null, tagTabelleAb = null, tagSkala = 1;
const abtasten = (h, von, bis, schritt, bezug) => {
  const punkte = [];
  for (let t = von; t <= bis + 1e-9; t += schritt) punkte.push([t - bezug, h(t)]);
  return punkte;
};
// Runde Achsenteilung: höchstens vier Striche je Seite
function teilung(max) {
  const schritt = [5, 10, 20, 50, 100, 200, 300, 500].find(x => max / x <= 2.5) ?? 500;
  const grenze = max * 1.25, marken = []; // unten bleibt Platz für die Beschriftung
  const aussen = Math.floor(grenze / schritt) * schritt;
  for (let y = -aussen; y <= aussen; y += schritt) marken.push([y, y ? mitVorzeichen(y / 100, schritt < 10 ? 2 : schritt < 100 ? 1 : 0) : "0"]);
  return { grenze, marken };
}
const diaMonat = diagramm($("dia-monat"), {
  schritt: 1 / 24,
  lies: x => monat && `${ortszeit(monat.von + x, TAG_UHR)}: ${meter(aktuelleKurve()(monat.von + x))}`,
});
const diaTag = diagramm($("dia-tag"), {
  schritt: 1 / 48,
  lies: x => `${ortszeit(jd + x, TAG_UHR)}: ${meter(aktuelleKurve()(jd + x))}`,
});

function zeichneMonat(h) {
  const von = mondphaseNach(jd - 29.6, 0) > jd ? mondphaseNach(jd - 31, 0) : mondphaseNach(jd - 29.6, 0);
  const bis = mondphaseNach(von + 20, 0);
  const punkte = abtasten(h, von, bis, 1 / 96, von);
  const { grenze, marken } = teilung(Math.max(...punkte.map(p => Math.abs(p[1]))));
  tagSkala = { grenze, marken };
  const phasen = [[von, -1], [mondphaseNach(von + 2, 90), 0], [mondphaseNach(von + 9, 180), 1], [mondphaseNach(von + 16, 270), 2], [bis, -1]];
  const extreme = grosseUndKleine(pegel.tiden, von + 0.5, bis - 0.5);
  monat = { von, bis, phasen, extreme };
  diaMonat.zeichne({
    x0: 0, x1: bis - von, y0: -grenze, y1: grenze, yMarken: marken, einheit: "m",
    xMarken: phasen.map(([t]) => [t - von, ortszeit(t, { day: "numeric", month: "numeric" })]),
    linien: [{ punkte, klasse: "linie-wasser dicht" }],
  });
}

function aktualisiereTide() {
  const h = aktuelleKurve();
  if (!monat || jd < monat.von || jd > monat.bis) zeichneMonat(h);
  diaMonat.marken({
    jetzt: jd - monat.von, punkt: [jd - monat.von, h(jd)],
    monde: monat.phasen.map(([t, hell]) => ({ x: t - monat.von, hell })),
    texte: monat.extreme.map(x => ({ x: x.jd - monat.von, y: -tagSkala.grenze, text: kennwerte(pegel.tiden).eintaegig ? (x.gross ? "groß" : "klein") : x.gross ? "Spring" : "Nipp" })),
  });
  const punkte = abtasten(h, jd - 1, jd + 1, 1 / 144, jd);
  diaTag.zeichne({
    x0: -1, x1: 1, y0: -tagSkala.grenze, y1: tagSkala.grenze, yMarken: tagSkala.marken, einheit: "m",
    xMarken: [[-1, "−24 Std."], [-0.5, "−12"], [0, "jetzt"], [0.5, "+12"], [1, "+24 Std."]],
    linien: [{ punkte, klasse: "linie-wasser" }],
  });
  const extreme = scheitel(h, jd - 1, jd + 5);
  diaTag.marken({
    jetzt: 0, punkt: [0, h(jd)],
    texte: extreme.filter(x => Math.abs(x.jd - jd) < 0.93).map(x => ({ x: x.jd - jd, y: x.cm, unten: !x.hoch, text: ortszeit(x.jd, UHR) })),
  });
  const kommende = extreme.filter(x => x.jd > jd);
  if (kommende.length && tagTabelleAb !== Math.round(kommende[0].jd * 200)) {
    tagTabelleAb = Math.round(kommende[0].jd * 200);
    $("tabelle-tide").tBodies[0].replaceChildren(...kommende.slice(0, 10)
      .map(x => zeile([x.hoch ? "Hochwasser" : "Niedrigwasser", ortszeit(x.jd, TAG_UHR), meter(x.cm)])));
  }
  return { h, kommende };
}

// ─── Werte ───
function phasenName(elong) {
  const e = norm360(elong);
  if (e < 6 || e > 354) return "Neumond";
  if (e < 84) return "zunehmende Sichel";
  if (e < 96) return "erstes Viertel";
  if (e < 174) return "zunehmender Mond";
  if (e < 186) return "Vollmond";
  if (e < 264) return "abnehmender Mond";
  if (e < 276) return "letztes Viertel";
  return "abnehmende Sichel";
}
function werteJahr(d) {
  const dek = deklination(jd), tl = tageslaenge(breite, dek), hoehe = mittagshoehe(breite, dek);
  const abschnitt = Math.floor(d.sonne.lambda / 90);
  const nord = ["Frühling", "Sommer", "Herbst", "Winter"], naechste = (abschnitt + 1) % 4;
  return [
    ["Tageslänge", tl === 24 ? "24 Std. (Polartag)" : tl === 0 ? "0 Std. (Polarnacht)" : stunden(tl)],
    ["Sonnenhöhe am Mittag", hoehe > 0 ? `${zahl(hoehe, 1)}°` : `${mitVorzeichen(hoehe, 1)}° (unter dem Horizont)`],
    ["Sonne im Zenit über", breiteText(Math.round(dek * 10) / 10)],
    ["Jahreszeit im Norden", nord[abschnitt]],
    ["Jahreszeit im Süden", nord[(abschnitt + 2) % 4]],
    [`${["Frühlings", "Sommer", "Herbst", "Winter"][naechste]}anfang im Norden`, datumText(sonnenlaengeErreicht(jd, naechste * 90), false)],
    ["Abstand zur Sonne", `${zahl(d.sonne.km / 1e6, 1)} Mio. km`],
  ];
}
function werteTide(d, { kommende }) {
  const k = kennwerte(pegel.tiden), elong = d.mond.lambda - d.sonne.lambda;
  const hoch = kommende.find(x => x.hoch), tief = kommende.find(x => !x.hoch);
  const hub = modellHub(jd), anteil = (hub - MODELL_NIPP) / (MODELL_SPRING - MODELL_NIPP);
  const m = cm => (cm < 100 ? `${zahl(cm, 0)} cm` : `${zahl(cm / 100, 1)} m`);
  return [
    ["Mondphase", `${phasenName(elong)}, ${zahl((1 - Math.cos(elong * DEG)) * 50, 0)} % beleuchtet`],
    hoch && ["Hochwasser (Ortszeit)", `${ortszeit(hoch.jd, DATUM_UHR)} · ${meter(hoch.cm)}`],
    tief && ["Niedrigwasser (Ortszeit)", `${ortszeit(tief.jd, DATUM_UHR)} · ${meter(tief.cm)}`],
    ["Gezeitenform", k.art],
    k.eintaegig ? ["Großer Tidenhub", `etwa ${m(k.gross)}`] : ["Spring- / Nipptidenhub", `${m(k.gross)} / ${m(k.klein)}`],
    // Ein Verzug lässt sich nur angeben, wo die Mondphase den Hub bestimmt und die Gezeit messbar ist
    k.eintaegig ? ["Hub wechselt mit", "Deklination des Mondes"]
      : k.gross > 20 && ["Springverspätung", Math.abs(k.verzug) < 0.5 ? "unter einem halben Tag" : `${zahl(k.verzug, 1)} Tage`],
    ["Flutberg Mond / Sonne (Modell)", `${zahl(mondFlut(d.mond.km) * 100, 0)} / ${zahl(sonnenFlut(d.sonne.km) * 100, 0)} cm`],
    ["Tidenhub im Modell", `${zahl(hub * 100, 0)} cm, ${anteil > 0.75 ? "Springzeit" : anteil < 0.25 ? "Nippzeit" : "Mittzeit"}`],
  ].filter(Boolean);
}
function zeigeWerte(zeilen) {
  $("werte").replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = k;
    dd.textContent = v;
    return [dt, dd];
  }));
}

// ─── Aktualisierung der Szene ───
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let letzteSonnenLaenge = null;
const letzterFokus = new THREE.Vector3();

function aktualisiereSzene() {
  const d = { sonne: sonne(jd), mond: mond(jd) };
  vek(kartesisch(d.sonne.lambda, 0, 1), zurSonne.value).normalize();
  erdePos.copy(zurSonne.value).multiplyScalar(-R_BAHN);
  richteAchse(erde.gruppe, jd);
  erde.gruppe.position.copy(erdePos);
  // Ab 1 Tag/s immer den Stand von 12 Uhr UT zeigen. Je Tag bleibt dann nur die Drehung von 0,9856°
  const schnell = laeuft && TEMPI[tempo].tage >= 1;
  erde.mesh.rotation.y = (schnell ? 280.46061837 + 0.98564736629 * (jd - 2451545) : sternzeit(jd)) % 360 * DEG;
  zenitPunkt.position.copy(erdePos).addScaledVector(zurSonne.value, 1.005);

  const tide = modus === "tide";
  const mondDir = wasser.material.uniforms.mondDir.value;
  vek(kartesisch(d.mond.lambda, d.mond.beta, 1), mondDir).normalize();
  mondMesh.position.copy(erdePos).addScaledVector(mondDir, R_MONDBAHN);
  mondMesh.lookAt(erdePos);
  wasser.material.uniforms.hMond.value = mondFlut(d.mond.km);
  wasser.material.uniforms.hSonne.value = sonnenFlut(d.sonne.km);
  wasser.position.copy(erdePos);
  mondBahn.position.copy(erdePos);
  sonnenLinie.position.copy(erdePos);
  const lp = sonnenLinie.geometry.attributes.position;
  lp.setXYZ(0, zurSonne.value.x * 1.6, 0, zurSonne.value.z * 1.6);
  lp.setXYZ(1, zurSonne.value.x * 14, 0, zurSonne.value.z * 14);
  lp.needsUpdate = true;
  sonnenLinie.computeLineDistances();

  for (const o of [wasser, mondMesh, mondBahn, sonnenLinie, erde.pegelPunkt]) o.visible = tide;
  erde.ring.visible = zenitPunkt.visible = erdBahn.visible = !tide;
  for (const p of jahresPunkte) {
    p.label.an = !tide && fokus === "sonne";
    p.gruppe.visible = p.label.an && p.gruppe.position.distanceTo(erdePos) > 2.2;
  }

  labels.sonne.an = true;
  labels.mond.pos.copy(mondMesh.position);
  labels.mond.an = labels.richtung.an = tide;
  labels.richtung.pos.copy(erdePos).addScaledVector(zurSonne.value, 3.4);
  tmp.set(0, 1.62, 0).applyQuaternion(erde.gruppe.quaternion);
  labels.nord.pos.copy(erdePos).add(tmp);
  labels.sued.pos.copy(erdePos).sub(tmp);
  labels.zenit.pos.copy(zenitPunkt.position);
  labels.zenit.an = !tide && fokus === "erde" && vorn(zenitPunkt.position);
  erde.gruppe.updateMatrixWorld(true);
  erde.pegelPunkt.getWorldPosition(labels.pegel.pos);
  labels.pegel.an = tide && vorn(labels.pegel.pos);

  // Kamera mit der Erde mitführen, bei „Sonne fest“ auch mitdrehen
  const ziel = fokusPos();
  if (letzteSonnenLaenge !== null && fokus === "erde") {
    const w = sonneFest ? norm180(d.sonne.lambda - letzteSonnenLaenge) * DEG : 0;
    const versatz = tmp.copy(camera.position).sub(letzterFokus).applyAxisAngle(Y, w);
    if (!flug) {
      camera.position.copy(ziel).add(versatz);
      controls.target.copy(ziel);
    }
  }
  letzteSonnenLaenge = d.sonne.lambda;
  letzterFokus.copy(ziel);
  return d;
}
// Liegt ein Punkt der Erdoberfläche auf der sichtbaren Seite?
function vorn(p) {
  return tmp.copy(p).sub(erdePos).dot(tmp2.copy(camera.position).sub(p)) > 0;
}

function setzeLabels() {
  if (!namenAn) return;
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const proPixel = h / 2 / Math.tan(camera.fov * DEG / 2);
  for (const l of [...Object.values(labels), ...jahresPunkte.map(p => p.label)]) {
    const p = tmp.copy(l.pos).project(camera);
    const sichtbar = l.an && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    l.el.hidden = !sichtbar;
    if (!sichtbar) continue;
    const rPx = l.r / camera.position.distanceTo(l.pos) * proPixel;
    l.el.style.transform = `translate(${(p.x + 1) / 2 * b}px, ${(1 - p.y) / 2 * h + rPx + 5}px) translateX(-50%)`;
  }
}

// Bildmitte in die freie Fläche neben den Diagrammen und über der Steuerung legen
function groesse() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  const [dx, dy] = b <= 700 ? [0, -h * 0.05] : b <= 1100 ? [0, 0] : [-150, h * 0.08];
  camera.setViewOffset(b, h, dx, dy, b, h);
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", groesse);

const glaett = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let letzteZeit = performance.now(), letzteAnzeige = 0, letztesDatum = "";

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
  const d = aktualisiereSzene();
  if (flug) {
    flug.t = Math.min(flug.t + dt / 1.3, 1);
    const e = glaett(flug.t), ziel = fokusPos();
    controls.target.lerpVectors(flug.vonZiel, ziel, e);
    camera.position.lerpVectors(flug.vonKamera, ansichtVersatz(ansicht).multiplyScalar(abstandsFaktor()).add(ziel), e);
    if (flug.t >= 1) flug = null;
  }
  controls.update();

  const text = datumText(jd);
  if (text !== letztesDatum) { $("datum").textContent = text; letztesDatum = text; }
  if (!letzteAnzeige || jetzt - letzteAnzeige > 200) {
    if (modus === "jahr") { aktualisiereJahr(); zeigeWerte(werteJahr(d)); }
    else zeigeWerte(werteTide(d, aktualisiereTide()));
    letzteAnzeige = jetzt;
  }
  renderer.render(scene, camera);
  setzeLabels();
  requestAnimationFrame(bild);
}

groesse();
setzeBreite(breite);
setzePegel(pegel);
synchronisiereEingabe();
waehleModus(location.hash === "#gezeiten" ? "tide" : "jahr", false);
aktualisiereSzene();
flug.t = 1; // Startansicht ohne Flug
requestAnimationFrame(bild);
