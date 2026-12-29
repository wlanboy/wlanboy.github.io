// Rechnungen für die Exoplanetensysteme, ohne three.js-Abhängigkeit.
//
// Die Bahnen liegen alle in einer Ebene: Bei Transitplaneten ist nur bekannt, dass wir fast genau auf die Kante
// der Bahn schauen, die Lage der Knotenlinie am Himmel und die gegenseitige Neigung der Bahnen fehlen meist.
// Die Ebene ist so gedreht, dass die Erde in ihr liegt (Blickrichtung +z in der Szene).
import { loeseKepler, normWinkel } from "../sonnensystem/bahnen.js";

const DEG = Math.PI / 180;
export const AE_KM = 149597870.7;
export const ERDRADIUS_KM = 6371;
export const SONNENRADIUS_KM = 695700;
export const LJ_PRO_PC = 3.26156;

// Kleiner deterministischer Hash für Werte ohne Messung (Bahnphase), damit jeder Aufruf dasselbe zeigt
function hashWinkel(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return ((h >>> 0) / 4294967295) * 2 * Math.PI;
}

// Masse-Radius-Beziehung nach Chen & Kipping (2017), Erdeinheiten. Nur für fehlende Radien.
export function radiusAusMasse(m) {
  if (m < 2.04) return Math.pow(m, 0.279);
  if (m < 132) return 0.808 * Math.pow(m, 0.589);
  return 17.74 * Math.pow(m, -0.044);
}

// Vervollständigt einen Planeten aus dem Archiv. Fehlende Werte werden ergänzt und markiert.
export function bereitePlanet(roh, stern) {
  const p = { ...roh, hinweise: [] };
  if (p.a == null) {
    p.a = Math.cbrt(stern.masse * (p.periode / 365.25) ** 2); // 3. Keplersches Gesetz
    p.aBerechnet = true;
  }
  if (p.e == null) { p.e = 0; p.eAngenommen = true; }
  const omegaFehlt = p.omega == null;
  p.w = (p.omega ?? 90) * DEG;
  if (p.radius == null && p.masse != null) {
    p.radius = radiusAusMasse(p.masse);
    p.radiusBerechnet = true;
  }
  p.radius ??= 1;

  // Bahnphase: Zum Transit (oder zur unteren Konjunktion aus Radialgeschwindigkeiten) steht der Planet genau
  // zwischen Stern und Erde, also bei wahrer Anomalie f = 90° − ω. Sonst zählt der Periastrondurchgang.
  if (p.transit != null) {
    const f = Math.PI / 2 - p.w;
    const E = 2 * Math.atan(Math.sqrt((1 - p.e) / (1 + p.e)) * Math.tan(f / 2));
    p.M0 = E - p.e * Math.sin(E);
    p.jd0 = p.transit;
  } else if (p.periastron != null && !omegaFehlt) {
    p.M0 = 0;
    p.jd0 = p.periastron;
  } else {
    p.M0 = hashWinkel(p.name);
    p.jd0 = 2451545.0;
    p.phaseUnbekannt = true;
    p.hinweise.push("Für diesen Planeten ist kein Bahnzeitpunkt veröffentlicht, seine Position auf der Bahn ist frei gewählt.");
  }

  // Einstrahlung und Gleichgewichtstemperatur aus den Sterndaten, falls das Archiv keine hat
  const L = 10 ** stern.logL;
  p.einstrahlungRechnung = L / (p.a * p.a);
  if (p.einstrahlung == null) { p.einstrahlung = p.einstrahlungRechnung; p.einstrahlungBerechnet = true; }
  p.teqRechnung = stern.teff * Math.sqrt(stern.radius * SONNENRADIUS_KM / (2 * p.a * AE_KM));
  p.typ = planetTyp(p.radius, p.teq ?? p.teqRechnung);
  return p;
}

// Abstand r (AE) und Winkel θ in der Bahnebene zum Zeitpunkt jd. θ = 90° heißt: zwischen Stern und Erde.
export function bahnZustand(p, jd) {
  const M = normWinkel((p.M0 + 2 * Math.PI * (jd - p.jd0) / p.periode) / DEG) * DEG;
  const E = loeseKepler(M, p.e);
  const f = 2 * Math.atan2(Math.sqrt(1 + p.e) * Math.sin(E / 2), Math.sqrt(1 - p.e) * Math.cos(E / 2));
  return { r: p.a * (1 - p.e * Math.cos(E)), theta: p.w + f };
}

// Bahnellipse als Liste von [r, θ], gleichmäßig in der exzentrischen Anomalie verteilt
export function bahnPunkte(a, e, w, n = 256) {
  const punkte = [];
  const b = a * Math.sqrt(1 - e * e);
  for (let i = 0; i <= n; i++) {
    const E = (i / n) * 2 * Math.PI;
    const x = a * (Math.cos(E) - e), y = b * Math.sin(E);
    punkte.push([Math.hypot(x, y), w + Math.atan2(y, x)]);
  }
  return punkte;
}

// Habitable Zone nach Kopparapu et al. (2014), Koeffizienten für einen Planeten mit einer Erdmasse.
// S_eff = S☉ + a·T + b·T² + c·T³ + d·T⁴ mit T = T_eff − 5780 K, Abstand d = √(L / S_eff).
// Konservativ: Runaway Greenhouse bis Maximum Greenhouse. Optimistisch: Recent Venus bis Early Mars.
// Die Formel gilt für 2600 bis 7200 K, außerhalb wird die Temperatur auf den Rand gesetzt.
const HZ_KOEFF = {
  venus: [1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15],
  runaway: [1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15],
  maxGreenhouse: [0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16],
  mars: [0.32, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16],
};

export function habitableZone(teff, logL) {
  const tGrenze = Math.min(7200, Math.max(2600, teff));
  const T = tGrenze - 5780, L = 10 ** logL;
  const abstand = ([s, a, b, c, d]) => Math.sqrt(L / (s + a * T + b * T ** 2 + c * T ** 3 + d * T ** 4));
  return {
    optInnen: abstand(HZ_KOEFF.venus), konsInnen: abstand(HZ_KOEFF.runaway),
    konsAussen: abstand(HZ_KOEFF.maxGreenhouse), optAussen: abstand(HZ_KOEFF.mars),
    geklemmt: tGrenze !== teff,
  };
}

export function lageZurHz(a, hz) {
  if (a < hz.optInnen) return "näher am Stern als die habitable Zone, zu heiß für flüssiges Wasser";
  if (a > hz.optAussen) return "weiter draußen als die habitable Zone, zu kalt für flüssiges Wasser";
  if (a >= hz.konsInnen && a <= hz.konsAussen) return "in der habitablen Zone";
  return "am Rand der habitablen Zone, nur in der erweiterten Abgrenzung";
}

// Farbe eines Schwarzen Körpers als sRGB (0–255), Näherung nach Tanner Helland
export function sternFarbe(teff) {
  const t = teff / 100;
  const k = v => Math.min(255, Math.max(0, v));
  const r = t <= 66 ? 255 : k(329.698727446 * Math.pow(t - 60, -0.1332047592));
  const g = t <= 66 ? k(99.4708025861 * Math.log(t) - 161.1195681661) : k(288.1221695283 * Math.pow(t - 60, -0.0755148492));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : k(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  return [r, g, b];
}

// Grobe Einordnung nach Radius (Erdradien) und Temperatur (K), steuert Aussehen und Beschreibung
export function planetTyp(radius, teq) {
  const groesse = radius < 1.25 ? "erdgroß" : radius < 2 ? "supererde" : radius < 4 ? "minineptun"
    : radius < 8 ? "neptun" : "gasriese";
  const temp = teq > 1200 ? "glut" : teq > 450 ? "heiss" : teq > 230 ? "gemaessigt" : "kalt";
  return { groesse, temp };
}

export const TYP_NAME = {
  erdgroß: "Etwa erdgroßer Planet", supererde: "Supererde", minineptun: "Mini-Neptun",
  neptun: "Neptunähnlicher Planet", gasriese: "Gasriese",
};
