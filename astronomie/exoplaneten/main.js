import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { elementeZu, jdAusMs, msAusJd } from "../sonnensystem/bahnen.js";
import { SYSTEME } from "./systeme.js";
import { SYSTEM_DATEN } from "./systeme-daten.js";
import {
  bereitePlanet, bahnZustand, bahnPunkte, habitableZone, lageZurHz, sternFarbe, TYP_NAME,
  AE_KM, ERDRADIUS_KM, SONNENRADIUS_KM, LJ_PRO_PC,
} from "./physik.js";
import { sternTextur, scheinTextur, planetTextur } from "./texturen.js";

const DEG = Math.PI / 180;

// Zeitraum für die Datumssteuerung. Die Bahnen werden aus Umlaufzeit und Bahnzeitpunkt fortgeschrieben,
// weit weg von den Messungen summieren sich die Fehler der Umlaufzeit auf.
const JD_MIN = 2415020.5;  // 1. Januar 1900
const JD_MAX = 2488433.5;  // 31. Dezember 2100

// ─── Maßstab ───
// Der äußerste Abstand im System (ref, in AE) landet immer bei SZENE Einheiten. gestaucht: √r, echt: r.
const SZENE = 40;
let mix = 0, mixZiel = 0, ref = 1, refZiel = 1;
const abstand = r => SZENE * ((1 - mix) * Math.sqrt(r / ref) + mix * r / ref);

// Polarkoordinaten der Bahnebene → three.js. θ = 90° zeigt nach +z, dort steht die Erde.
// Die Planeten laufen von oben gesehen gegen den Uhrzeigersinn.
function polar(r, theta, out) {
  const d = abstand(r);
  return out.set(-d * Math.cos(theta), 0, d * Math.sin(theta));
}

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.005, 20000);
const UEBERSICHT = new THREE.Vector3(0, 0.5, 0.86).normalize().multiplyScalar(SZENE * 1.6);
// Blickpunkt der Übersicht etwas vor dem Stern, damit das System über der Steuerleiste steht
const UEBERSICHT_ZIEL = new THREE.Vector3(0, 0, SZENE * 0.18);
camera.position.copy(UEBERSICHT).add(UEBERSICHT_ZIEL);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.05;
controls.maxDistance = 1500;
controls.target.copy(UEBERSICHT_ZIEL);

scene.add(new THREE.AmbientLight(0xffffff, 0.14));
const sternLicht = new THREE.PointLight(0xffffff, 3, 0, 0);
scene.add(sternLicht);

// Hintergrundsterne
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

const kugel = new THREE.SphereGeometry(1, 64, 32);
const tmp = new THREE.Vector3();

function linie(punkte, farbe, deckkraft) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(punkte * 3), 3));
  return new THREE.Line(g, new THREE.LineBasicMaterial({ color: farbe, transparent: true, opacity: deckkraft }));
}

function zeichneBahn(line, punkte) {
  const attr = line.geometry.attributes.position;
  punkte.forEach(([r, th], i) => { polar(r, th, tmp); attr.setXYZ(i, tmp.x, tmp.y, tmp.z); });
  attr.needsUpdate = true;
  line.geometry.computeBoundingSphere();
}

// Ring in der Bahnebene zwischen zwei Abständen (habitable Zone). Die Ecken werden bei jedem Maßstab neu gesetzt,
// weil die gestauchte Darstellung nicht linear ist.
const RING_N = 128;
function ring(farbe, deckkraft) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((RING_N + 1) * 2 * 3), 3));
  const index = [];
  for (let i = 0; i < RING_N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    index.push(a, c, b, b, c, d);
  }
  g.setIndex(index);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    color: farbe, transparent: true, opacity: deckkraft, side: THREE.DoubleSide, depthWrite: false,
  }));
}

function setzeRing(mesh, innen, aussen) {
  const attr = mesh.geometry.attributes.position;
  for (let i = 0; i <= RING_N; i++) {
    const th = (i / RING_N) * 2 * Math.PI;
    polar(innen, th, tmp); attr.setXYZ(i * 2, tmp.x, -0.002, tmp.z);
    polar(aussen, th, tmp); attr.setXYZ(i * 2 + 1, tmp.x, -0.002, tmp.z);
  }
  attr.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
}

// ─── Dauerhafte Hilfslinien: Merkurbahn und Blickrichtung zur Erde ───
const merkur = { linie: linie(257, 0xb5ada5, 0.55), punkte: null, jd: -Infinity, aphel: [0.467, 0] };
merkur.linie.visible = false;
scene.add(merkur.linie);

const erdRichtung = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, SZENE * 1.15)]),
  new THREE.LineDashedMaterial({ color: 0x7dd3fc, dashSize: 0.8, gapSize: 0.8, transparent: true, opacity: 0.45 }),
);
erdRichtung.computeLineDistances();
scene.add(erdRichtung);

function aktualisiereMerkur(erzwingen) {
  if (!erzwingen && Math.abs(jd - merkur.jd) < 365) return;
  const el = elementeZu("merkur", jd);
  const peri = el.w + el.O; // Länge des Perihels; die Lage zur fremden Bahnebene ist ohnehin willkürlich
  merkur.punkte = bahnPunkte(el.a, el.e, peri);
  merkur.aphel = [el.a * (1 + el.e), peri + Math.PI];
  merkur.jd = jd;
  merkur.neu = true;
}

// ─── System aufbauen ───
let sys = null;          // aktuelles System
const welt = new THREE.Group();
scene.add(welt);
const labelEbene = document.getElementById("labels");

function entsorge(obj) {
  obj.traverse(o => {
    if (o.geometry && o.geometry !== kugel) o.geometry.dispose();
    if (o.material) {
      for (const key of ["map", "emissiveMap"]) o.material[key]?.dispose();
      o.material.dispose();
    }
  });
}

function neuesLabel(text, farbe, klasse, beiKlick) {
  const el = document.createElement("button");
  el.className = "label" + (klasse ? " " + klasse : "");
  el.type = "button";
  el.textContent = text;
  el.style.setProperty("--farbe", farbe);
  if (beiKlick) el.addEventListener("click", beiKlick);
  else el.tabIndex = -1;
  labelEbene.appendChild(el);
  return el;
}

const farbeCss = rgb => `rgb(${rgb.map(Math.round).join(",")})`;

function ladeSystem(meta) {
  if (sys) {
    entsorge(welt);
    welt.clear();
  }
  labelEbene.replaceChildren();
  const daten = SYSTEM_DATEN[meta.host];
  const stern = daten.stern;
  const rgb = sternFarbe(stern.teff);
  const hz = habitableZone(stern.teff, stern.logL);

  // Stern
  const sternMesh = new THREE.Mesh(kugel, new THREE.MeshBasicMaterial({ map: sternTextur(rgb) }));
  const schein = new THREE.Sprite(new THREE.SpriteMaterial({
    map: scheinTextur(rgb), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  const sternGruppe = new THREE.Group();
  sternGruppe.add(sternMesh, schein);
  welt.add(sternGruppe);
  sternLicht.color.setRGB(...rgb.map(v => (v / 255) * 0.5 + 0.5));
  const sternK = {
    stern: true, gruppe: sternGruppe, mesh: sternMesh, schein,
    daten: { name: meta.name, farbe: farbeCss(rgb) },
  };
  sternMesh.userData.koerper = sternK;

  // Habitable Zone: optimistisch blass, konservativ kräftiger darüber
  const hzOpt = ring(0x4ade80, 0.07), hzKons = ring(0x4ade80, 0.12);
  hzOpt.renderOrder = -2; hzKons.renderOrder = -1;
  welt.add(hzOpt, hzKons);

  // Planeten
  const planeten = daten.planeten.map((roh, i) => {
    const p = bereitePlanet(roh, stern);
    const tex = planetTextur(p.typ, 11 + i * 17 + meta.host.length * 5);
    const material = new THREE.MeshLambertMaterial({ map: tex.map });
    if (tex.emissiveMap) {
      material.emissiveMap = tex.emissiveMap;
      material.emissive = new THREE.Color(0xffffff);
      material.emissiveIntensity = 0.9;
    }
    const mesh = new THREE.Mesh(kugel, material);
    const gruppe = new THREE.Group();
    gruppe.add(mesh);
    welt.add(gruppe);
    const bahn = linie(257, tex.farbe, 0.4);
    welt.add(bahn);
    const k = {
      p, mesh, gruppe, bahn, punkte: bahnPunkte(p.a, p.e, p.w),
      basisRadius: 0.5 * Math.pow(p.radius, 0.45), au: 0,
      daten: { name: `${meta.name} ${p.buchstabe}`, farbe: tex.farbe },
    };
    mesh.userData.koerper = k;
    return k;
  });

  sys = { meta, stern, hz, sternK, planeten, hzOpt, hzKons, koerper: [sternK, ...planeten] };
  for (const k of sys.koerper) k.label = neuesLabel(k.daten.name, k.daten.farbe, k.stern ? "" : "klein", () => waehle(k));
  merkur.label = neuesLabel("Merkurbahn", "#b5ada5", "markierung");
  erdRichtung.label = neuesLabel("Richtung Erde", "#7dd3fc", "markierung");

  ref = refZiel = berechneRef();
  letzterMassstab = "";

  // Tempo so wählen, dass der innerste Planet mindestens 5 Sekunden für einen Umlauf braucht
  const kuerzeste = Math.min(...planeten.map(k => k.p.periode));
  tempo = 0;
  TEMPI.forEach((t, i) => { if (kuerzeste / t.tage >= 5) tempo = i; });
  zeigeSteuerung();

  ui.wahl.value = meta.id;
  document.title = `${meta.name} · Exoplanetensysteme 3D`;
  history.replaceState(null, "", "#" + meta.id);
  fokus = null;
  zeigeInfo();
  flug = { t: 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone(), offset: UEBERSICHT.clone() };
  aktualisiereMerkur(true);
}

// Bezugsabstand: äußerstes Aphel, äußerer Rand der habitablen Zone und, falls eingeblendet, Merkurs Aphel
function berechneRef() {
  let r = Math.max(...sys.planeten.map(k => k.p.a * (1 + k.p.e)), sys.hz.optAussen);
  if (merkur.linie.visible) r = Math.max(r, merkur.aphel[0]);
  return r * 1.05;
}

// ─── Zeitsteuerung ───
const TEMPI = [
  { text: "1 Std./s", tage: 1 / 24 },
  { text: "6 Std./s", tage: 0.25 },
  { text: "1 Tag/s", tage: 1 },
  { text: "1 Woche/s", tage: 7 },
  { text: "1 Monat/s", tage: 30.4375 },
  { text: "1 Jahr/s", tage: 365.25 },
];
let jd = jdAusMs(Date.now());
let laeuft = true, richtung = 1, tempo = 1;

const $ = id => document.getElementById(id);
const ui = {
  play: $("btn-play"), zurueck: $("btn-zurueck"), vor: $("btn-vor"), heute: $("btn-heute"),
  tempo: $("tempo"), datum: $("datum"), eingabe: $("datum-eingabe"), springen: $("btn-springen"),
  massstab: $("btn-massstab"), bahnen: $("btn-bahnen"), namen: $("btn-namen"), hinweis: $("hinweis"),
  hz: $("btn-hz"), merkur: $("btn-merkur"), wahl: $("system-wahl"),
  info: $("info"), infoTitel: $("info-titel"), infoText: $("info-text"), infoWerte: $("info-werte"),
  infoZu: $("info-zu"), infoArt: $("info-art"),
};

for (const s of SYSTEME) ui.wahl.add(new Option(s.name, s.id));
ui.wahl.addEventListener("change", () => ladeSystem(SYSTEME.find(s => s.id === ui.wahl.value)));
window.addEventListener("hashchange", () => {
  const s = SYSTEME.find(x => x.id === location.hash.slice(1));
  if (s && s !== sys?.meta) ladeSystem(s);
});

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
  aktualisiereMerkur(true);
  synchronisiereEingabe();
}

function zerlege(jdWert) {
  const d = new Date(msAusJd(jdWert));
  return { j: d.getUTCFullYear(), m: d.getUTCMonth() + 1, t: d.getUTCDate(), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
const zwei = n => String(n).padStart(2, "0");

function datumText(jdWert) {
  const { j, m, t, h, min } = zerlege(jdWert);
  return `${zwei(t)}.${zwei(m)}.${j} · ${zwei(h)}:${zwei(min)} UTC`;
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

// ─── Ansicht ───
let bahnenSichtbar = true, namenSichtbar = true, hzSichtbar = true;
ui.massstab.addEventListener("click", () => {
  mixZiel = mixZiel ? 0 : 1;
  ui.massstab.textContent = mixZiel ? "Echte Abstände" : "Gestaucht";
  ui.massstab.classList.toggle("aktiv", mixZiel === 1);
  ui.hinweis.textContent = mixZiel
    ? "Abstände maßstabsgetreu, Größen vergrößert"
    : "Abstände gestaucht (Wurzel), Größen vergrößert";
});
ui.bahnen.addEventListener("click", () => {
  bahnenSichtbar = !bahnenSichtbar;
  ui.bahnen.classList.toggle("aktiv", bahnenSichtbar);
});
ui.hz.addEventListener("click", () => {
  hzSichtbar = !hzSichtbar;
  ui.hz.classList.toggle("aktiv", hzSichtbar);
});
ui.merkur.addEventListener("click", () => {
  merkur.linie.visible = !merkur.linie.visible;
  ui.merkur.classList.toggle("aktiv", merkur.linie.visible);
  refZiel = berechneRef();
});
ui.namen.addEventListener("click", () => {
  namenSichtbar = !namenSichtbar;
  labelEbene.hidden = !namenSichtbar;
  ui.namen.classList.toggle("aktiv", namenSichtbar);
});

document.addEventListener("keydown", e => {
  if (e.target === ui.eingabe || e.target === ui.wahl) return;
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
  const ziel = k ? k.gruppe.position : UEBERSICHT_ZIEL;
  let offset;
  if (k) {
    const r = k.mesh.scale.x;
    offset = camera.position.clone().sub(ziel).normalize();
    offset.y += 0.45;
    offset.normalize().multiplyScalar(Math.max(r * (k.stern ? 6 : 9), 0.4));
  } else {
    offset = UEBERSICHT.clone();
  }
  flug = { t: 0, vonZiel: controls.target.clone(), vonKamera: camera.position.clone(), offset };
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
  const treffer = raycaster.intersectObjects(sys.koerper.map(k => k.mesh), false)[0];
  if (treffer) waehle(treffer.object.userData.koerper);
});
ui.infoZu.addEventListener("click", () => waehle(null));

// ─── Infobox ───
const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const signifikant = (v, n = 3) => v.toLocaleString("de-DE", { maximumSignificantDigits: n });
const METHODE = { "Transit": "Transit", "Radial Velocity": "Radialgeschwindigkeit" };

function umlaufText(tage) {
  if (tage < 2) return `${zahl(tage * 24, 1)} Stunden`;
  return tage < 730 ? `${zahl(tage, 1)} Tage` : `${zahl(tage / 365.25, 1)} Jahre`;
}

function zeigeInfo() {
  ui.info.hidden = !fokus;
  if (!fokus) return;
  ui.infoTitel.textContent = fokus.daten.name;
  ui.infoTitel.style.setProperty("--farbe", fokus.daten.farbe);
  if (fokus.stern) {
    const s = sys.stern;
    ui.infoArt.textContent = ["Stern", s.spektraltyp && `Spektraltyp ${s.spektraltyp}`, `Sternbild ${sys.meta.sternbild}`]
      .filter(Boolean).join(" · ");
    ui.infoText.textContent = sys.meta.text;
  } else {
    const p = fokus.p;
    ui.infoArt.textContent = `${TYP_NAME[p.typ.groesse]} · ${lageZurHz(p.a, sys.hz)}`;
    const hinweise = [...p.hinweise];
    if (p.masseArt === "Msini") {
      hinweise.push("Die Masse ist eine Mindestmasse, weil die Radialgeschwindigkeit nicht verrät, wie stark die Bahn gegen die Sichtlinie geneigt ist.");
    }
    if (!p.transitiert) {
      hinweise.push("Der Planet zieht von der Erde aus nicht sichtbar vor seinem Stern vorüber, sein Radius ist aus der Masse geschätzt.");
    }
    ui.infoText.textContent = hinweise.join(" ");
  }
  aktualisiereInfoWerte();
}

function aktualisiereInfoWerte() {
  if (!fokus) return;
  const zeilen = [];
  if (fokus.stern) {
    const s = sys.stern, hz = sys.hz;
    if (s.entfernung) zeilen.push(["Entfernung", `${zahl(s.entfernung * LJ_PRO_PC, s.entfernung < 5 ? 2 : 0)} Lichtjahre`]);
    zeilen.push(["Temperatur", `${zahl(s.teff)} K (Sonne ${zahl(5772)} K)`]);
    if (s.radius) zeilen.push(["Radius", `${signifikant(s.radius)} Sonnenradien · ${zahl(s.radius * SONNENRADIUS_KM)} km`]);
    if (s.masse) zeilen.push(["Masse", `${signifikant(s.masse)} Sonnenmassen`]);
    zeilen.push(["Leuchtkraft", `${signifikant(10 ** s.logL)} × Sonne`]);
    if (s.alter) zeilen.push(["Alter", `${signifikant(s.alter, 2)} Mrd. Jahre`]);
    zeilen.push(["Habitable Zone", `${signifikant(hz.konsInnen)} bis ${signifikant(hz.konsAussen)} AE`]);
    zeilen.push(["erweitert", `${signifikant(hz.optInnen)} bis ${signifikant(hz.optAussen)} AE`]);
    if (hz.geklemmt) zeilen.push(["", "HZ-Formel am Rand ihres Gültigkeitsbereichs"]);
    zeilen.push(["Bekannte Planeten", String(sys.planeten.length)]);
  } else {
    const p = fokus.p;
    const r = fokus.au;
    zeilen.push(["Abstand zum Stern", `${signifikant(r)} AE · ${zahl(r * AE_KM / 1e6, r < 0.1 ? 2 : 1)} Mio. km`]);
    zeilen.push(["Große Halbachse", `${signifikant(p.a)} AE${p.aBerechnet ? " (berechnet)" : ""}`]);
    zeilen.push(["Umlaufzeit", umlaufText(p.periode)]);
    zeilen.push(["Exzentrizität", p.eAngenommen ? "unbekannt (0 angenommen)" : zahl(p.e, 3)]);
    const geschaetzt = p.radiusBerechnet || !p.transitiert;
    zeilen.push(["Radius", `${signifikant(p.radius)} × Erde · ${zahl(p.radius * ERDRADIUS_KM)} km${geschaetzt ? " (geschätzt)" : ""}`]);
    if (p.masse != null) zeilen.push([p.masseArt === "Msini" ? "Mindestmasse" : "Masse", `${p.masseGrenze ? "unter " : ""}${signifikant(p.masse)} × Erde`]);
    if (p.teq != null) zeilen.push(["Gleichgewichtstemperatur", `${zahl(p.teq)} K · ${zahl(p.teq - 273.15)} °C`]);
    zeilen.push(["Einstrahlung", `${signifikant(p.einstrahlung)} × Erde${p.einstrahlungBerechnet ? " (berechnet)" : ""}`]);
    zeilen.push(["Entdeckt", `${p.entdeckt} · ${METHODE[p.methode] ?? p.methode}`]);
  }
  ui.infoWerte.replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    return [dt, dd];
  }));
}

// ─── Aktualisierung ───
let letzterMassstab = "";

function aktualisiereSzene() {
  const massstab = `${mix}|${ref}`;
  const neu = massstab !== letzterMassstab;
  letzterMassstab = massstab;

  // Größen: Der Stern bleibt innerhalb der innersten Bahn, ein Planet schrumpft, wenn die Nachbarbahnen
  // auf dem Bildschirm eng an seiner liegen
  if (neu) {
    const innen = Math.min(...sys.planeten.map(k => abstand(k.p.a * (1 - k.p.e))));
    const rs = Math.max(0.03, Math.min(1.6 * Math.pow(sys.stern.radius ?? 1, 0.4), 0.6 * innen, 2.4));
    sys.sternK.mesh.scale.setScalar(rs);
    sys.sternK.schein.scale.setScalar(rs * 5);
    const d = sys.planeten.map(k => abstand(k.p.a));
    sys.planeten.forEach((k, i) => {
      const luecke = Math.min(d[i] - (i > 0 ? d[i - 1] : rs), i < d.length - 1 ? d[i + 1] - d[i] : Infinity);
      k.mesh.scale.setScalar(Math.max(k.basisRadius * 0.2, Math.min(k.basisRadius, 0.4 * luecke)));
    });
    for (const k of sys.planeten) zeichneBahn(k.bahn, k.punkte);
    setzeRing(sys.hzOpt, sys.hz.optInnen, sys.hz.optAussen);
    setzeRing(sys.hzKons, sys.hz.konsInnen, sys.hz.konsAussen);
  }
  if (neu || merkur.neu) {
    zeichneBahn(merkur.linie, merkur.punkte);
    merkur.neu = false;
  }

  for (const k of sys.planeten) {
    const { r, theta } = bahnZustand(k.p, jd);
    k.au = r;
    polar(r, theta, k.gruppe.position);
    k.mesh.rotation.y = theta - Math.PI; // gebundene Rotation: immer dieselbe Seite zum Stern
    k.bahn.visible = bahnenSichtbar;
  }
  sys.hzOpt.visible = sys.hzKons.visible = hzSichtbar;
  erdRichtung.visible = bahnenSichtbar;
}

function setzeLabels() {
  if (!namenSichtbar) return;
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const proPixel = h / 2 / Math.tan(camera.fov * DEG / 2);
  const projiziere = pos => {
    const p = tmp.copy(pos).project(camera);
    return { x: (p.x + 1) / 2 * b, y: (1 - p.y) / 2 * h, vorne: p.z < 1 && p.z > -1 };
  };
  const schirm = sys.koerper.map(k => {
    const s = projiziere(k.gruppe.position);
    s.dist = camera.position.distanceTo(k.gruppe.position);
    s.r = k.mesh.scale.x / s.dist * proPixel;
    return s;
  });
  sys.koerper.forEach((k, i) => {
    const s = schirm[i];
    // Name ausblenden, wenn ein näherer Körper davor steht
    const sichtbar = s.vorne
      && !schirm.some((o, j) => j !== i && o.vorne && o.dist < s.dist && Math.hypot(o.x - s.x, o.y - s.y) < o.r);
    k.label.hidden = !sichtbar;
    if (sichtbar) k.label.style.transform = `translate(${s.x}px, ${s.y + Math.max(s.r, 3) + 4}px) translateX(-50%)`;
  });

  const markiere = (el, sichtbar, pos) => {
    const s = sichtbar && projiziere(pos);
    el.hidden = !(s && s.vorne);
    if (!el.hidden) el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -120%)`;
  };
  markiere(merkur.label, merkur.linie.visible, polar(merkur.aphel[0], merkur.aphel[1], new THREE.Vector3()));
  markiere(erdRichtung.label, erdRichtung.visible, new THREE.Vector3(0, 0, SZENE * 0.72));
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

  if (laeuft) {
    jd += richtung * TEMPI[tempo].tage * dt;
    if (jd <= JD_MIN || jd >= JD_MAX) {
      jd = Math.min(JD_MAX, Math.max(JD_MIN, jd));
      laeuft = false;
      zeigeSteuerung();
      synchronisiereEingabe();
    }
  }

  // Maßstab und Bezugsabstand weich überblenden
  if (mix !== mixZiel) mix += Math.sign(mixZiel - mix) * Math.min(Math.abs(mixZiel - mix), dt * 1.2);
  if (ref !== refZiel) {
    const q = Math.log(refZiel / ref);
    ref = Math.abs(q) < 1e-3 ? refZiel : ref * Math.exp(q * Math.min(1, dt * 3));
  }

  aktualisiereMerkur(false);
  aktualisiereSzene();

  // Kamera: erst Flug zum Ziel, danach mitführen
  const zielPos = fokus ? fokus.gruppe.position : UEBERSICHT_ZIEL;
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
  if (text !== letztesDatum) { ui.datum.textContent = text; letztesDatum = text; }
  if (jetzt - letzteInfo > 250) { aktualisiereInfoWerte(); letzteInfo = jetzt; }

  renderer.render(scene, camera);
  setzeLabels();
  requestAnimationFrame(bild);
}

ladeSystem(SYSTEME.find(s => s.id === location.hash.slice(1)) ?? SYSTEME[0]);
synchronisiereEingabe();
requestAnimationFrame(bild);
