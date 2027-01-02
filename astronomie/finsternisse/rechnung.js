// Sonne, Mond und Finsternisse ohne three.js-Abhängigkeit.
//
// Quelle für alles: Jean Meeus, Astronomical Algorithms (2. Aufl.).
//   Sonne: Kap. 25, geringe Genauigkeit (etwa 0,01°)
//   Mond: Kap. 47, die größten Terme der Tabellen 47.A und 47.B (etwa 0,01° in Länge und Breite)
//   Mondphasen und Finsternisse: Kap. 49 und 54, Zeiten auf wenige Minuten genau
//   ΔT: Polynome von Espenak und Meeus (NASA Five Millennium Canon), ab dem Jahr 500
//   https://eclipse.gsfc.nasa.gov/SEhelp/deltatpoly2004.html
//
// Koordinaten: geozentrisch, Ekliptik und mittleres Äquinoktium des Datums.
// Zeiten: JD in UT, intern für die Bahnen JDE = JD + ΔT.

const DEG = Math.PI / 180;
const s = x => Math.sin(x * DEG);
const c = x => Math.cos(x * DEG);
const norm360 = x => ((x % 360) + 360) % 360;

export const ERDRADIUS_KM = 6378.137;
export const MONDRADIUS_KM = 1737.4;
export const SONNENRADIUS_KM = 696000;
export const AE_KM = 149597870.7;
export const NEIGUNG_MONDBAHN = 5.145;
export const SCHIEFE = 23.4392911;

export const jdAusMs = ms => ms / 86400000 + 2440587.5;
export const msAusJd = jd => (jd - 2440587.5) * 86400000;

// ΔT = TT − UT in Sekunden
export function deltaT(jd) {
  const y = 2000 + (jd - 2451544.5) / 365.25;
  let t;
  if (y < 500 || y >= 2150) { const u = (y - 1820) / 100; return -20 + 32 * u * u; }
  if (y < 1600) {
    t = (y - 1000) / 100;
    return 1574.2 - 556.01 * t + 71.23472 * t ** 2 + 0.319781 * t ** 3 - 0.8503463 * t ** 4 - 0.005050998 * t ** 5
      + 0.0083572073 * t ** 6;
  }
  if (y < 1700) { t = y - 1600; return 120 - 0.9808 * t - 0.01532 * t ** 2 + t ** 3 / 7129; }
  if (y < 1800) { t = y - 1700; return 8.83 + 0.1603 * t - 0.0059285 * t ** 2 + 0.00013336 * t ** 3 - t ** 4 / 1174000; }
  if (y < 1860) {
    t = y - 1800;
    return 13.72 - 0.332447 * t + 0.0068612 * t ** 2 + 0.0041116 * t ** 3 - 0.00037436 * t ** 4 + 0.0000121272 * t ** 5
      - 0.0000001699 * t ** 6 + 0.000000000875 * t ** 7;
  }
  if (y < 1900) {
    t = y - 1860;
    return 7.62 + 0.5737 * t - 0.251754 * t ** 2 + 0.01680668 * t ** 3 - 0.0004473624 * t ** 4 + t ** 5 / 233174;
  }
  if (y < 1920) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y < 1941) { t = y - 1920; return 21.2 + 0.84493 * t - 0.0761 * t ** 2 + 0.0020936 * t ** 3; }
  if (y < 1961) { t = y - 1950; return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547; }
  if (y < 1986) { t = y - 1975; return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718; }
  if (y < 2005) {
    t = y - 2000;
    return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
  }
  if (y < 2050) { t = y - 2000; return 62.92 + 0.32217 * t + 0.005589 * t ** 2; }
  const u = (y - 1820) / 100;
  return -20 + 32 * u * u - 0.5628 * (2150 - y);
}
export const jde = jd => jd + deltaT(jd) / 86400;

// Sonne: scheinbare ekliptikale Länge (°) und Entfernung (km)
export function sonne(jdUt) {
  const T = (jde(jdUt) - 2451545) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * s(M) + (0.019993 - 0.000101 * T) * s(2 * M) + 0.000289 * s(3 * M);
  const nu = M + C;
  const R = 1.000001018 * (1 - e * e) / (1 + e * c(nu));
  const Om = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * s(Om); // Aberration und Nutation
  return { lambda: norm360(lambda), beta: 0, km: R * AE_KM };
}

// Tabelle 47.A: D, M, M', F, Σl (1e-6 °), Σr (1e-3 km)
const MOND_LR = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884], [0, 1, 2, 0, -2120, 5751], [0, 2, 0, 0, -2069, 0],
];
// Tabelle 47.B: D, M, M', F, Σb (1e-6 °)
const MOND_B = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410], [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
];

// Mond: ekliptikale Länge und Breite (°) und Entfernung (km)
export function mond(jdUt) {
  const T = (jde(jdUt) - 2451545) / 36525;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
  const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.29 * T, A3 = 313.45 + 481266.484 * T;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f, l, r] of MOND_LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const fe = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sl += l * fe * s(arg);
    sr += r * fe * c(arg);
  }
  for (const [d, m, mp, f, b] of MOND_B) {
    const fe = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sb += b * fe * s(d * D + m * M + mp * Mp + f * F);
  }
  sl += 3958 * s(A1) + 1962 * s(Lp - F) + 318 * s(A2);
  sb += -2235 * s(Lp) + 382 * s(A3) + 175 * s(A1 - F) + 175 * s(A1 + F) + 127 * s(Lp - Mp) - 115 * s(Lp + Mp);
  const Om = 125.04452 - 1934.136261 * T;
  return {
    lambda: norm360(Lp + sl / 1e6 - 0.00478 * s(Om)), // mit Nutation in Länge, passend zur Sonne
    beta: sb / 1e6,
    km: 385000.56 + sr / 1000,
  };
}

// Länge des aufsteigenden Knotens der Mondbahn (mittlerer Wert), °
export function knoten(jdUt) {
  const T = (jde(jdUt) - 2451545) / 36525;
  return norm360(125.04452 - 1934.136261 * T + 0.0020708 * T * T);
}

// Ekliptikale Kugelkoordinaten → kartesisch [x, y, z] (x: Frühlingspunkt, z: Ekliptikpol)
export function kartesisch(lambda, beta, r) {
  return [r * c(beta) * c(lambda), r * c(beta) * s(lambda), r * s(beta)];
}

// ─── Mondphasen und Finsternisse nach Meeus, Kap. 49 und 54 ───

const SYNODISCH = 29.530588861;
const kAusJd = jd => (jd - 2451550.09766) / SYNODISCH;

function mittlerePhase(k) {
  const T = k / 1236.85;
  return 2451550.09766 + SYNODISCH * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
}

// k ganzzahlig: Neumond, k + 0,5: Vollmond. Liefert die Finsternis oder null.
export function finsternis(k) {
  const T = k / 1236.85;
  const vollmond = Math.abs(k % 1) > 0.25;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  if (Math.abs(s(F)) > 0.36) return null;
  const F1 = F - 0.02665 * s(Om);
  const A1 = 299.77 + 0.107408 * k - 0.009173 * T * T;
  const zeitTT = mittlerePhase(k)
    + (vollmond ? -0.4065 * s(Mp) + 0.1727 * E * s(M) : -0.4075 * s(Mp) + 0.1721 * E * s(M))
    + 0.0161 * s(2 * Mp) - 0.0097 * s(2 * F1) + 0.0073 * E * s(Mp - M) - 0.005 * E * s(Mp + M)
    - 0.0023 * s(Mp - 2 * F1) + 0.0021 * E * s(2 * M) + 0.0012 * s(Mp + 2 * F1) + 0.0006 * E * s(2 * Mp + M)
    - 0.0004 * s(3 * Mp) - 0.0003 * E * s(M + 2 * F1) + 0.0003 * s(A1) - 0.0002 * E * s(M - 2 * F1)
    - 0.0002 * E * s(2 * Mp - M) - 0.0002 * s(Om);
  const P = 0.207 * E * s(M) + 0.0024 * E * s(2 * M) - 0.0392 * s(Mp) + 0.0116 * s(2 * Mp)
    - 0.0073 * E * s(Mp + M) + 0.0067 * E * s(Mp - M) + 0.0118 * s(2 * F1);
  const Q = 5.2207 - 0.0048 * E * c(M) + 0.002 * E * c(2 * M) - 0.3299 * c(Mp)
    - 0.006 * E * c(Mp + M) + 0.0041 * E * c(Mp - M);
  const W = Math.abs(c(F1));
  const gamma = (P * c(F1) + Q * s(F1)) * (1 - 0.0048 * W);
  const u = 0.0059 + 0.0046 * E * c(M) - 0.0182 * c(Mp) + 0.0004 * c(2 * Mp) - 0.0005 * c(M + Mp);
  const g = Math.abs(gamma);
  // ΔT zweimal anwenden, weil es selbst vom Datum abhängt
  let zeit = zeitTT - deltaT(zeitTT) / 86400;
  zeit = zeitTT - deltaT(zeit) / 86400;
  // F ist das Argument der Breite: nahe 0° steht der Mond am aufsteigenden Knoten, nahe 180° am absteigenden
  const basis = { k, zeit, gamma, u, knoten: c(F1) > 0 ? "aufsteigend" : "absteigend" };

  if (!vollmond) {
    if (g > 1.5433 + u) return null;
    let typ;
    const zentral = g < 0.9972;
    // Bis 0,9972 + |u| streift der Kernschatten die Erde noch, nur seine Achse geht vorbei (nicht zentral)
    if (g < 0.9972 + Math.abs(u)) {
      if (u < 0) typ = "total";
      else if (u > 0.0047) typ = "ringförmig";
      else typ = u < 0.00464 * Math.sqrt(Math.max(0, 1 - gamma * gamma)) ? "hybrid" : "ringförmig";
    } else {
      typ = "partiell";
    }
    const groesse = typ === "partiell" ? (1.5433 + u - g) / (0.5461 + 2 * u) : null;
    return { ...basis, art: "sonne", typ, zentral, groesse };
  }

  const n = 0.5458 + 0.04 * c(Mp);
  const penumbral = (1.5573 + u - g) / 0.545;
  const umbral = (1.0128 - u - g) / 0.545;
  if (penumbral <= 0) return null;
  const halb = r => (r > g ? 60 / n * Math.sqrt(r * r - gamma * gamma) : 0);
  // Die Größe ist auf etwa 0,005 genau. Mit diesem Spielraum stimmen mehr Grenzfälle mit dem NASA-Katalog überein
  // und keiner weniger (geprüft 1001 bis 2100), zum Beispiel die knapp totale Finsternis vom 4.4.2015.
  const typ = umbral >= 0.995 ? "total" : umbral > -0.005 ? "partiell" : "halbschatten";
  return {
    ...basis, art: "mond", typ, groesse: typ === "halbschatten" ? penumbral : Math.max(umbral, 0),
    dauer: { halbschatten: 2 * halb(1.5573 + u), partiell: 2 * halb(1.0128 - u), total: 2 * halb(0.4678 - u) },
  };
}

// Finsternisse in zeitlicher Reihenfolge zwischen zwei Zeitpunkten (JD in UT)
export function finsternisseZwischen(jdVon, jdBis) {
  const liste = [];
  for (let k = Math.floor(kAusJd(jdVon)) - 1; k <= Math.ceil(kAusJd(jdBis)) + 1; k++) {
    for (const kk of [k, k + 0.5]) {
      const f = finsternis(kk);
      if (f && f.zeit >= jdVon && f.zeit <= jdBis) liste.push(f);
    }
  }
  return liste.sort((a, b) => a.zeit - b.zeit);
}

// Nächste (richtung 1) oder vorige (−1) Finsternis ab jd, optional nur eine Art
export function naechsteFinsternis(jd, richtung = 1, art = null) {
  let k = Math.floor(kAusJd(jd) * 2) / 2 - richtung;
  for (let i = 0; i < 200; i++, k += richtung * 0.5) {
    const f = finsternis(k);
    if (f && (richtung > 0 ? f.zeit > jd + 1e-4 : f.zeit < jd - 1e-4) && (!art || f.art === art)) return f;
  }
  return null;
}

// Nächster Neumond (phase 0) oder Vollmond (phase 0,5) nach bzw. vor jd, Zeit in UT
export function naechstePhase(jd, phase, richtung = 1) {
  let k = Math.floor(kAusJd(jd)) + phase - richtung;
  for (let i = 0; i < 4; i++, k += richtung) {
    const t = phasenZeit(k);
    if (richtung > 0 ? t > jd + 1e-4 : t < jd - 1e-4) return t;
  }
  return null;
}

// Genaue Zeit einer Mondphase (UT) durch Nullstellensuche der Elongation mit den Positionen oben
export function phasenZeit(k) {
  const ziel = Math.abs(k % 1) > 0.25 ? 180 : 0;
  let t = mittlerePhase(k);
  for (let i = 0; i < 6; i++) {
    let d = norm360(mond(t).lambda - sonne(t).lambda - ziel);
    if (d > 180) d -= 360;
    t -= d / 12.190749; // mittlere Zunahme der Elongation in °/Tag
  }
  return t;
}
