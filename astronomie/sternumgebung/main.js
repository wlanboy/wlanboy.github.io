import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { TEXTE } from "./texte.js";

const DEG = Math.PI / 180;
const LJ_PRO_PC = 3.261563777;
const ERDNAH = 0.01;     // Kameraabstand in Lj, wenn man „auf“ einem Stern steht
const AUSGEBLENDET = 0.02; // Sterne näher an der Kamera werden nicht gezeichnet: dort steht man gerade
const UEBERBLICK = 120;

// Spektralklassen: Farbe, Bezeichnung. Die Farben sind kräftiger als die echten Sternfarben,
// damit sich die Klassen unterscheiden lassen.
const KLASSEN = [
  { k: "O", farbe: "#7f9cff", text: "O" },
  { k: "B", farbe: "#9fbcff", text: "B" },
  { k: "A", farbe: "#dde6ff", text: "A" },
  { k: "F", farbe: "#fff6d8", text: "F" },
  { k: "G", farbe: "#ffe27a", text: "G" },
  { k: "K", farbe: "#ffad5a", text: "K" },
  { k: "M", farbe: "#ff6a4d", text: "M" },
  { k: "D", farbe: "#b8f0ff", text: "Weiße Zwerge" },
  { k: "", farbe: "#9aa0a8", text: "ohne Spektrum" },
];
const KLASSE = Object.fromEntries(KLASSEN.map(k => [k.k, k]));

// ─── Daten ───
const antwort = await fetch("sterne.json");
const daten = await antwort.json();
const sterne = daten.sterne.map((s, i) => {
  const [x, y, z, absmag, mag, klasse, spektrum, name, bezeichnung, sternbild, nah, kataloge, leuchtkraft] = s;
  return {
    i, absmag, mag, klasse: KLASSE[klasse] ? klasse : "", spektrum, sternbild, nah: nah === 1, kataloge, leuchtkraft,
    pos: new THREE.Vector3(x, z, -y), // äquatorial → three.js (y = Himmelsnordpol)
    dist: Math.hypot(x, y, z),
    name: name || (nah ? bezeichnung || kataloge.split(" · ").at(-1) : bezeichnung) || kataloge.split(" · ")[0],
    bezeichnung,
    beschriftet: Boolean(name || (nah && bezeichnung)), // bekommt ein Namensschild
  };
});
const SONNE = sterne[0];
const sternbildName = Object.fromEntries(daten.sternbilder.map(([k, n]) => [k, n]));

// ─── Grundgerüst ───
const canvas = document.getElementById("szene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.001, 50000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.005;
controls.maxDistance = 9000;
controls.zoomSpeed = 2.5;
controls.rotateSpeed = 0.5;

// Start: von der Erde aus Richtung Orion
const richtungAus = (ra, dec) => new THREE.Vector3(
  Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.sin(dec * DEG), -Math.cos(dec * DEG) * Math.sin(ra * DEG));
camera.position.copy(richtungAus(84, 2).multiplyScalar(-ERDNAH));

// ─── Sterne ───
const punkte = (() => {
  const n = sterne.length;
  const pos = new Float32Array(n * 3), farbe = new Float32Array(n * 3);
  const absmag = new Float32Array(n), nah = new Float32Array(n), an = new Float32Array(n).fill(1);
  const c = new THREE.Color();
  sterne.forEach((s, i) => {
    pos.set([s.pos.x, s.pos.y, s.pos.z], i * 3);
    c.set(KLASSE[s.klasse].farbe);
    farbe.set([c.r, c.g, c.b], i * 3);
    absmag[i] = s.absmag;
    nah[i] = s.nah ? 1 : 0;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("farbe", new THREE.BufferAttribute(farbe, 3));
  g.setAttribute("absmag", new THREE.BufferAttribute(absmag, 1));
  g.setAttribute("nah", new THREE.BufferAttribute(nah, 1));
  g.setAttribute("an", new THREE.BufferAttribute(an, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      pixel: { value: 1 },
      boden: { value: 1 },        // 1: nahe Sterne nie ganz unsichtbar
      fern: { value: 1 },         // 0: Sterne jenseits 50 Lj ausblenden
      ausgeblendet: { value: AUSGEBLENDET },
    },
    vertexShader: /* glsl */ `
      attribute vec3 farbe;
      attribute float absmag, nah, an;
      uniform float pixel, boden, fern, ausgeblendet;
      varying vec3 vFarbe;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = length(mv.xyz);
        // scheinbare Helligkeit von der Kameraposition aus
        float m = absmag + 5.0 * log(max(d / ${LJ_PRO_PC}, 1e-9)) / log(10.0) - 5.0;
        float s = 1.3 + 1.45 * (6.5 - m);
        float a = clamp((7.2 - m) / 2.6, 0.0, 1.0);
        if (nah > 0.5) { s = max(s, 2.6 * boden); a = max(a, 0.55 * boden); }
        else { a *= fern; }
        s = clamp(s, 0.0, 24.0);
        if (d < ausgeblendet || an < 0.5 || a <= 0.0) s = 0.0;
        gl_PointSize = s * pixel;
        vFarbe = farbe;
        vAlpha = a;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vFarbe;
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float kern = smoothstep(0.45, 0.0, r);
        float schein = exp(-r * r * 5.0);
        vec3 col = mix(vFarbe * schein, vec3(1.0), kern * 0.55);
        gl_FragColor = vec4(col, vAlpha * max(schein, kern));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, material);
  p.frustumCulled = false;
  scene.add(p);
  return p;
})();
const U = punkte.material.uniforms;

// Gleiche Rechnung wie im Shader, für Beschriftung und Klickauswahl
function scheinbar(s, d) { return s.absmag + 5 * Math.log10(Math.max(d / LJ_PRO_PC, 1e-9)) - 5; }
function punktGroesse(s, d) {
  if (d < AUSGEBLENDET || !klasseAn[s.klasse]) return 0;
  const m = scheinbar(s, d);
  let g = 1.3 + 1.45 * (6.5 - m), a = Math.min(Math.max((7.2 - m) / 2.6, 0), 1);
  if (s.nah) { g = Math.max(g, 2.6 * U.boden.value); a = Math.max(a, 0.55 * U.boden.value); }
  else a *= U.fern.value;
  return a > 0 ? Math.min(Math.max(g, 0), 24) : 0;
}

// ─── Sternbilder ───
const sternbilder = daten.sternbilder.map(([kuerzel, name, zuege]) => {
  const idx = new Set(zuege.flat());
  const mitte = new THREE.Vector3();
  idx.forEach(i => mitte.add(sterne[i].pos));
  mitte.divideScalar(Math.max(idx.size, 1));
  return { kuerzel, name, zuege, mitte, label: null };
});
const linien = (() => {
  const pos = [];
  for (const sb of sternbilder) {
    for (const zug of sb.zuege) {
      for (let j = 1; j < zug.length; j++) {
        const a = sterne[zug[j - 1]].pos, b = sterne[zug[j]].pos;
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
    color: 0x5b7cff, transparent: true, opacity: 0.38, depthWrite: false,
  }));
  l.frustumCulled = false;
  scene.add(l);
  return l;
})();

// ─── Raster: Ringe in der Äquatorebene und Lote der nahen Sterne ───
const raster = (() => {
  const gruppe = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: 0x8892a4, transparent: true, opacity: 0.25, depthWrite: false });
  for (let r = 10; r <= 50; r += 10) {
    const pts = [];
    for (let j = 0; j <= 128; j++) {
      const w = j / 128 * 2 * Math.PI;
      pts.push(new THREE.Vector3(r * Math.cos(w), 0, r * Math.sin(w)));
    }
    gruppe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material));
  }
  // Speichen alle 2 h Rektaszension
  const speichen = [];
  for (let h = 0; h < 24; h += 2) {
    const v = richtungAus(h * 15, 0);
    speichen.push(v.clone().multiplyScalar(10), v.clone().multiplyScalar(50));
  }
  gruppe.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(speichen), material));
  const lote = [];
  for (const s of sterne) {
    if (s.nah && s.beschriftet && s !== SONNE) lote.push(s.pos.clone(), new THREE.Vector3(s.pos.x, 0, s.pos.z));
  }
  const lotMaterial = new THREE.LineBasicMaterial({ color: 0x8892a4, transparent: true, opacity: 0.2, depthWrite: false });
  gruppe.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lote), lotMaterial));
  gruppe.userData.materialien = [material, lotMaterial];
  scene.add(gruppe);
  return gruppe;
})();

// ─── Beschriftungen ───
const labelEbene = document.getElementById("labels");
const MAX_LABELS = 32;
const labelPool = Array.from({ length: MAX_LABELS }, () => {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "label";
  el.hidden = true;
  el.addEventListener("click", () => waehle(sterne[+el.dataset.i]));
  labelEbene.appendChild(el);
  return el;
});
for (const sb of sternbilder) {
  const el = document.createElement("span");
  el.className = "label sternbild";
  el.textContent = sb.name;
  el.hidden = true;
  labelEbene.appendChild(el);
  sb.label = el;
}
const markierung = document.getElementById("markierung");

// ─── Bedienung ───
const $ = id => document.getElementById(id);
const ui = {
  erde: $("btn-erde"), ueberblick: $("btn-ueberblick"), sternbilder: $("btn-sternbilder"), namen: $("btn-namen"),
  raster: $("btn-raster"), hintergrund: $("btn-hintergrund"), alle: $("btn-alle"), legende: $("legende"),
  suche: $("suche"), sucheEingabe: $("suche-eingabe"), sucheListe: $("suche-liste"), standort: $("standort"),
  info: $("info"), infoTitel: $("info-titel"), infoArt: $("info-art"), infoText: $("info-text"),
  infoWerte: $("info-werte"), infoZu: $("info-zu"), hinfliegen: $("btn-hinfliegen"), anschauen: $("btn-anschauen"),
};

const umschalter = (knopf, start, wenn) => {
  let an = start;
  knopf.addEventListener("click", () => { an = !an; knopf.classList.toggle("aktiv", an); wenn(an); });
};
let namenAn = true, sternbilderAn = true, rasterAn = true, sternbildDeckkraft = 1;
umschalter(ui.sternbilder, true, an => { sternbilderAn = an; linien.visible = an; if (!an) sternbilder.forEach(sb => { sb.label.hidden = true; }); });
umschalter(ui.namen, true, an => { namenAn = an; labelEbene.hidden = !an; });
umschalter(ui.raster, true, an => { rasterAn = an; });
umschalter(ui.hintergrund, true, an => { U.fern.value = an ? 1 : 0; });
umschalter(ui.alle, true, an => { U.boden.value = an ? 1 : 0; });

// Legende: Spektralklassen der nahen Sterne mit Anzahl, per Klick ein- und ausblenden
const klasseAn = Object.fromEntries(KLASSEN.map(k => [k.k, true]));
for (const k of KLASSEN) {
  const anzahl = sterne.filter(s => s.nah && s.klasse === k.k).length;
  if (!anzahl) continue;
  const el = document.createElement("button");
  el.type = "button";
  el.className = "chip";
  el.style.setProperty("--farbe", k.farbe);
  el.title = `Spektralklasse ${k.text}: ${anzahl} Sterne bis 50 Lichtjahre`;
  el.innerHTML = `${k.text} <small>${anzahl}</small>`;
  el.addEventListener("click", () => {
    klasseAn[k.k] = !klasseAn[k.k];
    el.classList.toggle("aus", !klasseAn[k.k]);
    const an = punkte.geometry.attributes.an;
    sterne.forEach((s, i) => { an.array[i] = klasseAn[s.klasse] ? 1 : 0; });
    an.needsUpdate = true;
    if (fokus && !klasseAn[fokus.klasse]) waehle(null);
  });
  ui.legende.appendChild(el);
}

// Suche: alle beschrifteten Sterne und alle Sternbilder
{
  const namen = new Set();
  const opts = [];
  for (const s of sterne) {
    if (s.beschriftet && !namen.has(s.name)) { namen.add(s.name); opts.push(new Option(s.name)); }
  }
  for (const sb of sternbilder) opts.push(new Option(sb.name, `Sternbild ${sb.name}`));
  ui.sucheListe.replaceChildren(...opts);
}
const normal = t => t.toLocaleLowerCase("de").replace(/[^\p{L}\p{N}]+/gu, "");
ui.suche.addEventListener("submit", e => {
  e.preventDefault();
  const roh = ui.sucheEingabe.value.trim();
  if (!roh) return;
  const q = normal(roh.replace(/^Sternbild\s+/i, ""));
  const sb = sternbilder.find(b => normal(b.name) === q || normal(b.kuerzel) === q);
  const stern = sterne.find(s => normal(s.name) === q || (s.bezeichnung && normal(s.bezeichnung) === q))
    ?? sterne.find(s => s.beschriftet && normal(s.name).startsWith(q));
  if (sb && (!stern || /^Sternbild/i.test(roh))) {
    waehle(null);
    schaueVonErde(sb.mitte);
  } else if (stern) {
    waehle(stern);
    if (istAufErde()) schaueVonErde(stern.pos);
  } else {
    ui.sucheEingabe.select();
    return;
  }
  ui.sucheEingabe.value = "";
  ui.sucheEingabe.blur();
});

ui.erde.addEventListener("click", () => fliege(SONNE.pos, aktuelleRichtung(), ERDNAH));
ui.ueberblick.addEventListener("click", () => fliege(new THREE.Vector3(), new THREE.Vector3(0.45, 0.55, 0.7), UEBERBLICK));
ui.hinfliegen.addEventListener("click", () => { if (fokus) fliege(fokus.pos, aktuelleRichtung(), ERDNAH); });
ui.anschauen.addEventListener("click", () => { if (fokus) schaueVonErde(fokus.pos); });
ui.infoZu.addEventListener("click", () => waehle(null));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && e.target !== ui.sucheEingabe) waehle(null);
});

// ─── Kameraflüge ───
// Ein Flug führt das Ziel der Kamera von A nach B und überblendet dabei Richtung und Abstand der Kamera
// zum Ziel. Der Abstand wird logarithmisch überblendet, damit der Wechsel zwischen 0,01 und 120 Lj gleichmäßig wirkt.
let flug = null;
const aktuelleRichtung = () => camera.position.clone().sub(controls.target).normalize();
const istAufErde = () => controls.target.lengthSq() < 1e-6 && camera.position.length() < AUSGEBLENDET;

function fliege(ziel, richtung, abstand, dauer) {
  const vonAbstand = camera.position.distanceTo(controls.target);
  const strecke = controls.target.distanceTo(ziel);
  flug = {
    t: 0,
    dauer: dauer ?? Math.min(1.2 + 0.5 * Math.log10(1 + strecke) + 0.25 * Math.abs(Math.log10(abstand / vonAbstand)), 4),
    vonZiel: controls.target.clone(), nachZiel: ziel.clone(),
    vonRichtung: aktuelleRichtung(), nachRichtung: richtung.clone().normalize(),
    vonAbstand, nachAbstand: abstand,
    // Bei weiten Flügen zwischendurch herauszoomen, damit man sieht, wohin es geht
    bogen: Math.max(0, Math.log(Math.max(strecke * 0.6, abstand, vonAbstand) / Math.max(abstand, vonAbstand))),
  };
}

// Von der Sonne aus in eine Richtung schauen
function schaueVonErde(punkt) {
  const blick = punkt.clone().sub(SONNE.pos).normalize();
  fliege(SONNE.pos, blick.negate(), ERDNAH, istAufErde() ? 1.2 : undefined);
}

const glaett = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const quat = new THREE.Quaternion(), einheit = new THREE.Quaternion();

function fliegeSchritt(dt) {
  flug.t = Math.min(flug.t + dt / flug.dauer, 1);
  const e = glaett(flug.t);
  controls.target.lerpVectors(flug.vonZiel, flug.nachZiel, e);
  // Richtung auf dem Großkreis drehen
  quat.setFromUnitVectors(flug.vonRichtung, flug.nachRichtung);
  const richtung = flug.vonRichtung.clone().applyQuaternion(einheit.identity().slerp(quat, e));
  const logA = Math.log(flug.vonAbstand) * (1 - e) + Math.log(flug.nachAbstand) * e + flug.bogen * Math.sin(Math.PI * e);
  camera.position.copy(controls.target).addScaledVector(richtung, Math.exp(logA));
  if (flug.t >= 1) flug = null;
}

// ─── Auswahl ───
let fokus = null;

function waehle(s) {
  fokus = s;
  ui.info.hidden = !s;
  markierung.hidden = !s;
  if (!s) return;
  ui.infoTitel.textContent = s.name;
  ui.infoTitel.style.setProperty("--farbe", KLASSE[s.klasse].farbe);
  ui.infoArt.textContent = artText(s);
  ui.infoText.textContent = TEXTE[s.name] ?? "";
  ui.infoText.hidden = !TEXTE[s.name];
  ui.anschauen.hidden = s === SONNE;
  aktualisiereInfoWerte();
}

// Leuchtkraftklasse aus dem Spektrum, zum Beispiel B2III → Riese. null, wenn keine angegeben ist.
function leuchtkraftArt(spektrum) {
  if (/IV\s*[-/]\s*V/.test(spektrum)) return "V"; // Übergang zur Hauptreihe
  const k = /I[ab]|III|II|IV|I|V/.exec(spektrum)?.[0];
  return { III: "Riese", II: "Heller Riese", IV: "Unterriese", V: "V" }[k] ?? (k ? "Überriese" : null);
}

function artText(s) {
  const sp = s.spektrum ? `Spektrum ${s.spektrum}` : "Spektrum unbekannt";
  let art;
  const lk = leuchtkraftArt(s.spektrum);
  if (s.klasse === "D") art = "Weißer Zwerg";
  else if (lk && lk !== "V") art = lk;
  else if (!lk && s.absmag < -3) art = "Überriese";
  else if (!lk && (s.klasse === "K" || s.klasse === "M") && s.absmag < 2.5) art = "Riese";
  else if (!lk && s.klasse === "G" && s.absmag < 2) art = "Riese";
  else art = {
    O: "Blauer Hauptreihenstern", B: "Blauer Hauptreihenstern", A: "Weißer Hauptreihenstern",
    F: "Gelblich-weißer Hauptreihenstern", G: "Gelber Zwerg", K: "Oranger Zwerg", M: "Roter Zwerg",
  }[s.klasse] ?? "Stern";
  const sb = sternbildName[s.sternbild];
  return [art, sp, sb && s !== SONNE ? `im Sternbild ${sb}` : ""].filter(Boolean).join(" · ");
}

const zahl = (v, stellen = 0) => v.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
const ljText = lj => lj < 0.1 ? `${zahl(lj * 63241, 0)} AE` : lj < 100 ? `${zahl(lj, 2)} Lj` : `${zahl(lj, 0)} Lj`;
const magText = m => `${zahl(m, 2)} mag`;
function sichtbarkeit(m) {
  if (m < 1) return "sehr hell";
  if (m < 4) return "mit bloßem Auge gut sichtbar";
  if (m < 6) return "mit bloßem Auge an dunklem Himmel";
  if (m < 9) return "im Fernglas";
  return "nur im Fernrohr";
}

function aktualisiereInfoWerte() {
  if (!fokus) return;
  const s = fokus, zeilen = [];
  const vonKamera = camera.position.distanceTo(s.pos);
  ui.hinfliegen.hidden = s === SONNE || vonKamera < AUSGEBLENDET;
  if (s !== SONNE) {
    zeilen.push(["Entfernung zur Sonne", `${ljText(s.dist)} · ${zahl(s.dist / LJ_PRO_PC, 2)} pc`]);
    zeilen.push(["Von der Erde gesehen", `${magText(s.mag)}, ${sichtbarkeit(s.mag)}`]);
  }
  if (!istAufErde() && vonKamera >= AUSGEBLENDET) {
    zeilen.push(["Abstand zur Kamera", ljText(vonKamera)]);
    zeilen.push(["Von der Kamera aus", magText(scheinbar(s, vonKamera))]);
  }
  zeilen.push(["Absolute Helligkeit", magText(s.absmag)]);
  if (s.leuchtkraft) zeilen.push(["Leuchtkraft im sichtbaren Licht", s === SONNE ? "1 (Bezug)" : `${zahl(s.leuchtkraft, s.leuchtkraft < 0.01 ? 5 : s.leuchtkraft < 10 ? 3 : 0)} × Sonne`]);
  if (s !== SONNE) zeilen.push(["Die Sonne von dort", `${magText(scheinbar(SONNE, s.dist))}, ${sichtbarkeit(scheinbar(SONNE, s.dist))}`]);
  if (s.bezeichnung && s.bezeichnung !== s.name) zeilen.push(["Bezeichnung", s.bezeichnung]);
  if (s.kataloge) zeilen.push(["Kataloge", s.kataloge]);
  ui.infoWerte.replaceChildren(...zeilen.flatMap(([k, v]) => {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    return [dt, dd];
  }));
}

// Klick: nächster sichtbarer Stern auf dem Bildschirm
const tmp = new THREE.Vector3();
let druck = null;
canvas.addEventListener("pointerdown", e => { druck = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", e => {
  if (!druck || Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 5) return;
  const r = canvas.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  let bester = null, besterWert = Infinity;
  for (const s of sterne) {
    const d = camera.position.distanceTo(s.pos);
    const g = punktGroesse(s, d);
    if (g < 1.2) continue;
    const p = tmp.copy(s.pos).project(camera);
    if (p.z > 1) continue;
    const abst = Math.hypot((p.x + 1) / 2 * r.width - mx, (1 - p.y) / 2 * r.height - my);
    if (abst > 14 + g / 2) continue;
    const wert = abst - g / 2;
    if (wert < besterWert) { besterWert = wert; bester = s; }
  }
  waehle(bester);
});

// ─── Bild für Bild ───
function setzeLabels() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  const schirm = v => {
    const p = tmp.copy(v).project(camera);
    return p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 ? { x: (p.x + 1) / 2 * b, y: (1 - p.y) / 2 * h } : null;
  };

  if (fokus) {
    const p = punktGroesse(fokus, camera.position.distanceTo(fokus.pos)) > 0 ? schirm(fokus.pos) : null;
    markierung.hidden = !p;
    if (p) markierung.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }

  if (sternbilderAn && namenAn) {
    for (const sb of sternbilder) {
      const p = sternbildDeckkraft > 0.5 ? schirm(sb.mitte) : null;
      sb.label.hidden = !p;
      if (p) sb.label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    }
  }
  if (!namenAn) return;

  // Kandidaten nach scheinbarer Helligkeit, nahe Sterne bevorzugt, solange sie gezeigt werden
  const kandidaten = [];
  for (const s of sterne) {
    if (!s.beschriftet) continue;
    const d = camera.position.distanceTo(s.pos);
    const g = punktGroesse(s, d);
    if (g < 1.2) continue;
    let wert = scheinbar(s, d);
    if (s.nah && U.boden.value) wert -= 4 + Math.max(0, 4 - d / 4); // nahe Sterne bevorzugt, je näher an der Kamera, desto mehr
    if (wert > 6.5) continue;
    kandidaten.push({ s, wert, g });
  }
  kandidaten.sort((a, c) => a.wert - c.wert);
  const belegt = [];
  let n = 0;
  for (const { s, g } of kandidaten) {
    if (n >= MAX_LABELS) break;
    const p = schirm(s.pos);
    if (!p) continue;
    if (belegt.some(q => Math.abs(q.x - p.x) < 70 && Math.abs(q.y - p.y) < 16)) continue;
    belegt.push(p);
    const el = labelPool[n++];
    if (el.dataset.i !== String(s.i)) {
      el.dataset.i = s.i;
      el.textContent = s.name;
      el.style.setProperty("--farbe", KLASSE[s.klasse].farbe);
    }
    el.hidden = false;
    el.style.transform = `translate(${p.x}px, ${p.y + g / 2 + 3}px) translateX(-50%)`;
  }
  for (; n < MAX_LABELS; n++) labelPool[n].hidden = true;
}

let letzterStandort = "";
function zeigeStandort() {
  let text;
  if (istAufErde()) text = "Blick von der Erde";
  else {
    const hier = sterne.find(s => s !== SONNE && camera.position.distanceTo(s.pos) < AUSGEBLENDET);
    const r = camera.position.length();
    text = hier ? `Blick von ${hier.name}, ${ljText(hier.dist)} von der Sonne`
      : r < AUSGEBLENDET ? "Blick von der Sonne" : `Kamera ${ljText(r)} von der Sonne entfernt`;
  }
  if (text !== letzterStandort) {
    ui.standort.textContent = text;
    ui.erde.classList.toggle("aktiv", istAufErde());
    letzterStandort = text;
  }
}

function groesse() {
  const b = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(b, h, false);
  camera.aspect = b / h;
  camera.updateProjectionMatrix();
  U.pixel.value = renderer.getPixelRatio();
}
window.addEventListener("resize", groesse);
groesse();

let letzteZeit = performance.now(), letzteInfo = 0;
function bild(jetzt) {
  const dt = Math.min(Math.max((jetzt - letzteZeit) / 1000, 0), 0.1);
  letzteZeit = jetzt;
  if (flug) fliegeSchritt(dt);
  controls.update();

  // Raster nur aus der Ferne zeigen, von der Erde aus liefe es quer durch den Himmel
  const r = camera.position.length();
  const deckkraft = rasterAn ? Math.min(Math.max((r - 2) / 10, 0), 1) : 0;
  raster.visible = deckkraft > 0;
  raster.userData.materialien[0].opacity = 0.25 * deckkraft;
  raster.userData.materialien[1].opacity = 0.2 * deckkraft;

  // Sternbilder: von der Sonne aus kräftig, mit wachsendem Abstand blasser. So sieht man noch, wie sie zerfallen,
  // aber im Überblick verdecken sie die Sternumgebung nicht.
  sternbildDeckkraft = Math.min(Math.max(1 - Math.log10(Math.max(r, 0.5)) / 2.2, 0.12), 1);
  linien.material.opacity = 0.38 * sternbildDeckkraft;

  renderer.render(scene, camera);
  setzeLabels();
  zeigeStandort();
  if (jetzt - letzteInfo > 250) { aktualisiereInfoWerte(); letzteInfo = jetzt; }
  requestAnimationFrame(bild);
}
requestAnimationFrame(bild);
