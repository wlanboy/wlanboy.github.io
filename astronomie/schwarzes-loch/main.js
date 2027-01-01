import {
  AE, LICHTJAHR, OBJEKTE, R_AUSSEN, R_ISCO,
  gezeiten, schattenWinkel, scheibenTemperatur, schwarzschildradius, uhrengang, umlaufzeit,
} from "./physik.js";
import { AUSGABE, STRAHLEN, VERGROESSERN, VERKLEINERN, VERTEX } from "./shader.js";

const $ = id => document.getElementById(id);
const DEG = Math.PI / 180;
const LEINWAND = $("szene");
const MOBIL = matchMedia("(pointer: coarse)").matches || window.innerWidth < 700;
const RUHIG = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ─── Zustand ───
const ABSTAND_MIN = 12, ABSTAND_MAX = 60; // in Schwarzschildradien der Ausgangsmasse
const TEMPO = 6;                          // rs/c der Ausgangsmasse pro Sekunde
const WARM = 4600;                        // Farbtemperatur der warmen Darstellung
const NEIGUNG_MAX = 88;
const START = { faktor: 1, abstand: 24, neigung: 9, drehung: 25 };
const zustand = {
  ...START,
  objekt: OBJEKTE[1],
  ablenkung: true, doppler: true, scheibe: true, echt: false,
  zeitLaeuft: !RUHIG, kreisen: false,
  zeit: 0,
};
const klemme = (x, a, b) => Math.min(Math.max(x, a), b);
const masse = () => zustand.objekt.masse * zustand.faktor;
const abstandRs = () => zustand.abstand / zustand.faktor;
let neuZeichnen = true;

// ─── WebGL ───
const gl = LEINWAND.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });

function programm(fragment) {
  const p = gl.createProgram();
  for (const [art, quelle] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(art);
    gl.shaderSource(s, quelle);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(p));
  }
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i);
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

let hdr = false;
function ziel(breite, hoehe) {
  const textur = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, textur);
  gl.texStorage2D(gl.TEXTURE_2D, 1, hdr ? gl.RGBA16F : gl.RGBA8, breite, hoehe);
  for (const [k, w] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ]) gl.texParameteri(gl.TEXTURE_2D, k, w);
  const puffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, puffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textur, 0);
  return { textur, puffer, breite, hoehe };
}

// ─── Auflösung ───
const STUFEN = [0.25, 0.35, 0.5, 0.7, 1];
let stufe = MOBIL ? 2 : 3;
let stufeVonHand = false;
let ziele = []; // [0] Strahlen, danach je halbierte Größe für den Lichtschein
function groesseAnpassen() {
  const dichte = window.devicePixelRatio || 1;
  const breite = Math.max(1, Math.round(LEINWAND.clientWidth * dichte));
  const hoehe = Math.max(1, Math.round(LEINWAND.clientHeight * dichte));
  if (LEINWAND.width !== breite || LEINWAND.height !== hoehe) { LEINWAND.width = breite; LEINWAND.height = hoehe; }
  for (const z of ziele) { gl.deleteTexture(z.textur); gl.deleteFramebuffer(z.puffer); }
  let b = Math.max(2, Math.round(breite * STUFEN[stufe])), h = Math.max(2, Math.round(hoehe * STUFEN[stufe]));
  ziele = [ziel(b, h)];
  while (ziele.length < 8 && Math.min(b, h) > 8) {
    b = b >> 1; h = h >> 1;
    ziele.push(ziel(b, h));
  }
  $("schaerfe").textContent = `Schärfe ${Math.round(STUFEN[stufe] * 100)} %`;
  $("btn-weniger").disabled = stufe === 0;
  $("btn-mehr").disabled = stufe === STUFEN.length - 1;
  neuZeichnen = true;
}

let pStrahlen, pKlein, pGross, pAusgabe;
function durchgang(prog, quelle, nach) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, nach?.puffer ?? null);
  gl.viewport(0, 0, nach?.breite ?? LEINWAND.width, nach?.hoehe ?? LEINWAND.height);
  gl.useProgram(prog.p);
  if (quelle) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, quelle.textur);
    gl.uniform1i(prog.u.uBild, 0);
    if (prog.u.uPixel) gl.uniform2f(prog.u.uPixel, 1 / quelle.breite, 1 / quelle.hoehe);
  }
}
const dreieck = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

function zeichne() {
  const r = abstandRs();
  const n = zustand.neigung * DEG, d = zustand.drehung * DEG;
  const richtung = [Math.cos(n) * Math.sin(d), Math.sin(n), Math.cos(n) * Math.cos(d)];
  const rechts = [Math.cos(d), 0, -Math.sin(d)];
  const oben = [-Math.sin(n) * Math.sin(d), Math.cos(n), -Math.sin(n) * Math.cos(d)];
  const { u } = pStrahlen;
  const seite = LEINWAND.width / LEINWAND.height;

  durchgang(pStrahlen, null, ziele[0]);
  gl.uniform2f(u.uGroesse, ziele[0].breite, ziele[0].hoehe);
  gl.uniform3f(u.uKamera, ...richtung.map(x => x * r));
  gl.uniformMatrix3fv(u.uBlick, false, [...rechts, ...oben, ...richtung.map(x => -x)]);
  gl.uniform1f(u.uBrennweite, 1.1 * Math.min(1, seite * 0.9)); // im Hochformat weiter aufziehen
  gl.uniform1f(u.uMitte, 0.05);
  gl.uniform1f(u.uZeit, zustand.zeit);
  gl.uniform1f(u.uTemperatur, zustand.echt ? scheibenTemperatur(masse()) : WARM);
  gl.uniform1f(u.uInnen, R_ISCO);
  gl.uniform1f(u.uAussen, R_AUSSEN);
  gl.uniform1i(u.uAblenkung, zustand.ablenkung);
  gl.uniform1i(u.uDoppler, zustand.doppler);
  gl.uniform1i(u.uScheibe, zustand.scheibe);
  dreieck();

  for (let i = 1; i < ziele.length; i++) { durchgang(pKlein, ziele[i - 1], ziele[i]); dreieck(); }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = ziele.length - 1; i > 1; i--) { durchgang(pGross, ziele[i], ziele[i - 1]); dreieck(); }
  gl.disable(gl.BLEND);

  durchgang(pAusgabe, ziele[0], null);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, (ziele[1] ?? ziele[0]).textur);
  gl.uniform1i(pAusgabe.u.uSchein, 1);
  dreieck();
}

// ─── Zahlen ───
const zahl = (x, stellen = 3) => x.toLocaleString("de-DE", { maximumSignificantDigits: stellen });
function gross(x) {
  if (x >= 1e9) return `${zahl(x / 1e9)} Mrd.`;
  if (x >= 1e6) return `${zahl(x / 1e6)} Mio.`;
  return zahl(x);
}
function laenge(m) {
  if (m >= 0.1 * LICHTJAHR) return `${zahl(m / LICHTJAHR)} Lichtjahre`;
  if (m >= 0.5 * AE) return `${zahl(m / AE)} AE`;
  return `${gross(m / 1000)} km`;
}
function dauer(s) {
  if (s < 1) return `${zahl(s * 1000)} ms`;
  if (s < 120) return `${zahl(s)} s`;
  if (s < 7200) return `${zahl(s / 60)} min`;
  if (s < 172800) return `${zahl(s / 3600)} h`;
  return `${zahl(s / 86400)} Tage`;
}
function schwerkraft(g) {
  return g < 1e-4 ? "nicht spürbar" : `${gross(g)} g`;
}

function werteZeigen() {
  const m = masse(), r = abstandRs(), rs = schwarzschildradius(m);
  const werte = [
    ["Masse", `${gross(m)} Sonnen`],
    ["Schwarzschildradius", laenge(rs)],
    ["Abstand", laenge(r * rs)],
    ["in Schwarzschildradien", zahl(r)],
    ["Schatten am Himmel", `${zahl(schattenWinkel(r))}°`],
    ["Uhren gehen langsamer um", `${zahl((1 - uhrengang(r)) * 100, 2)} %`],
    ["Gezeitenkraft auf 2 m", schwerkraft(gezeiten(m, r))],
    ["Umlauf am Innenrand", dauer(umlaufzeit(m, R_ISCO))],
    ["Scheibe höchstens", `${gross(scheibenTemperatur(m))} °C`],
  ];
  $("info-werte").replaceChildren(...werte.flatMap(([name, wert]) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = name; dd.textContent = wert;
    return [dt, dd];
  }));
  const setze = (id, wert, text) => {
    $(id).value = wert;
    $(id).setAttribute("aria-valuetext", text);
    $(`${id}-wert`).textContent = text;
  };
  setze("masse", Math.log(zustand.faktor), `${gross(m)} Sonnen`);
  setze("abstand", Math.log(zustand.abstand), laenge(r * rs));
  setze("neigung", zustand.neigung, `${Math.round(zustand.neigung)}°`);
}

function geaendert() { werteZeigen(); neuZeichnen = true; }

function waehleObjekt(o) {
  zustand.objekt = o;
  zustand.faktor = 1;
  $("info-titel").textContent = o.name;
  $("info-art").textContent = o.art;
  $("info-text").textContent = o.text;
  for (const k of document.querySelectorAll(".objekt")) {
    k.classList.toggle("aktiv", k.dataset.id === o.id);
    k.setAttribute("aria-pressed", k.dataset.id === o.id);
  }
  geaendert();
}

// ─── Bedienung ───
function infoZeigen(an) {
  $("info").hidden = !an;
  $("btn-info").classList.toggle("aktiv", an);
  $("btn-info").setAttribute("aria-pressed", an);
}

function bedienung() {
  for (const o of OBJEKTE) {
    const k = document.createElement("button");
    k.type = "button";
    k.className = "knopf klein objekt";
    k.dataset.id = o.id;
    k.textContent = o.name;
    k.title = o.art;
    k.addEventListener("click", () => waehleObjekt(o));
    $("objekte").append(k);
  }

  const regler = (id, min, max, schreibe) => {
    $(id).min = min; $(id).max = max;
    $(id).addEventListener("input", e => { schreibe(Number(e.target.value)); geaendert(); });
  };
  regler("masse", Math.log(1 / 3), Math.log(3), w => { zustand.faktor = Math.exp(w); });
  regler("abstand", Math.log(ABSTAND_MIN), Math.log(ABSTAND_MAX), w => { zustand.abstand = Math.exp(w); });
  regler("neigung", -NEIGUNG_MAX, NEIGUNG_MAX, w => { zustand.neigung = w; });

  for (const [id, feld] of [
    ["btn-ablenkung", "ablenkung"], ["btn-doppler", "doppler"], ["btn-scheibe", "scheibe"],
    ["btn-echt", "echt"], ["btn-zeit", "zeitLaeuft"], ["btn-kreisen", "kreisen"],
  ]) {
    const zeige = () => {
      $(id).classList.toggle("aktiv", zustand[feld]);
      $(id).setAttribute("aria-pressed", zustand[feld]);
    };
    $(id).addEventListener("click", () => { zustand[feld] = !zustand[feld]; zeige(); neuZeichnen = true; });
    zeige();
  }
  $("btn-start").addEventListener("click", () => { Object.assign(zustand, START); geaendert(); });
  $("btn-info").addEventListener("click", () => infoZeigen($("info").hidden));
  $("info-zu").addEventListener("click", () => infoZeigen(false));
  infoZeigen(!MOBIL);

  const schaerfe = schritt => {
    stufeVonHand = true;
    stufe = klemme(stufe + schritt, 0, STUFEN.length - 1);
    groesseAnpassen();
  };
  $("btn-weniger").addEventListener("click", () => schaerfe(-1));
  $("btn-mehr").addEventListener("click", () => schaerfe(1));

  // Ziehen dreht, zwei Finger oder Mausrad ändern den Abstand
  const zeiger = new Map();
  const spanne = () => {
    const [a, b] = [...zeiger.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoom = faktor => {
    zustand.abstand = klemme(zustand.abstand * faktor, ABSTAND_MIN, ABSTAND_MAX);
    geaendert();
  };
  LEINWAND.addEventListener("pointerdown", e => {
    LEINWAND.setPointerCapture(e.pointerId);
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  LEINWAND.addEventListener("pointermove", e => {
    const alt = zeiger.get(e.pointerId);
    if (!alt) return;
    const neu = { x: e.clientX, y: e.clientY };
    if (zeiger.size === 1) {
      zustand.drehung = (zustand.drehung - (neu.x - alt.x) * 0.25) % 360;
      zustand.neigung = klemme(zustand.neigung + (neu.y - alt.y) * 0.25, -NEIGUNG_MAX, NEIGUNG_MAX);
      zeiger.set(e.pointerId, neu);
      geaendert();
    } else if (zeiger.size === 2) {
      const vorher = spanne();
      zeiger.set(e.pointerId, neu);
      zoom(vorher / Math.max(spanne(), 1));
    }
  });
  for (const art of ["pointerup", "pointercancel"]) LEINWAND.addEventListener(art, e => zeiger.delete(e.pointerId));
  LEINWAND.addEventListener("wheel", e => {
    e.preventDefault();
    zoom(Math.exp(klemme(e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY, -200, 200) * 0.001));
  }, { passive: false });
}

// ─── Ablauf ───
let letzte = 0, messung = [];
function bild(jetzt) {
  requestAnimationFrame(bild);
  const dt = (jetzt - letzte) / 1000;
  letzte = jetzt;
  const bewegt = zustand.zeitLaeuft || zustand.kreisen;
  if (!bewegt && !neuZeichnen) { messung = []; return; }
  const schritt = Math.min(dt, 0.1);
  // Bei größerer Masse läuft das Gas in gleicher Zeit weniger weit um
  if (zustand.zeitLaeuft) zustand.zeit += schritt * TEMPO / zustand.faktor;
  if (zustand.kreisen) zustand.drehung = (zustand.drehung + schritt * 5) % 360;
  neuZeichnen = false;
  zeichne();

  // Ruckelt es, sinkt die Auflösung, bis jemand sie von Hand einstellt
  if (!bewegt || stufeVonHand || stufe === 0 || dt > 1) return;
  messung.push(dt);
  if (messung.length < 25) return;
  const mitte = messung.sort((a, b) => a - b)[12];
  messung = [];
  if (mitte > 0.036) { stufe--; groesseAnpassen(); }
}

function start() {
  if (!gl) { $("fehler").hidden = false; return; }
  hdr = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  gl.bindVertexArray(gl.createVertexArray());
  pStrahlen = programm(STRAHLEN);
  pKlein = programm(VERKLEINERN);
  pGross = programm(VERGROESSERN);
  pAusgabe = programm(AUSGABE);
  bedienung();
  waehleObjekt(zustand.objekt);
  groesseAnpassen();
  new ResizeObserver(groesseAnpassen).observe(LEINWAND);
  LEINWAND.addEventListener("webglcontextlost", e => e.preventDefault());
  LEINWAND.addEventListener("webglcontextrestored", () => location.reload());
  requestAnimationFrame(t => { letzte = t; bild(t); });
}
start();
