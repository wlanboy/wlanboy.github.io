// Bahnberechnung ohne three.js-Abhängigkeit.
//
// Planeten: Keplerelemente nach E. M. Standish, "Keplerian Elements for Approximate Positions of the
// Major Planets", Tabelle 2a/2b, gültig 3000 v. Chr. bis 3000 n. Chr.
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// Pluto stammt aus der älteren Fassung derselben Tabelle (JPL hat ihn inzwischen entfernt).
// Mond: verkürzte Reihe nach Meeus (Astronomical Algorithms, Kap. 47), Genauigkeit etwa 0,5°.
//
// Koordinaten: heliozentrisch, Ekliptik und Äquinoktium J2000, Einheit AE.

export const J2000 = 2451545.0;
const DEG = Math.PI / 180;

// [a, e, I, L, ϖ (long.peri), Ω (long.node)] und die Raten pro Jahrhundert, optional [b, c, s, f]
export const ELEMENTE = {
  merkur: {
    el: [0.38709843, 0.20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819],
    rate: [0.0, 0.00002123, -0.00590158, 149472.67486623, 0.15940013, -0.12214182],
  },
  venus: {
    el: [0.72332102, 0.00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496],
    rate: [-0.00000026, -0.00005107, 0.00043494, 58517.8156026, 0.05679648, -0.27274174],
  },
  erde: { // Schwerpunkt Erde-Mond
    el: [1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389],
    rate: [-0.00000003, -0.00003661, -0.01337178, 35999.37306329, 0.3179526, -0.24123856],
  },
  mars: {
    el: [1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984],
    rate: [0.00000097, 0.00009149, -0.00724757, 19140.29934243, 0.45223625, -0.26852431],
  },
  jupiter: {
    el: [5.20248019, 0.0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654],
    rate: [-0.00002864, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619],
    extra: [-0.00012452, 0.0606406, -0.35635438, 38.35125],
  },
  saturn: {
    el: [9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702],
    rate: [-0.00003065, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002],
    extra: [0.00025899, -0.13434469, 0.87320147, 38.35125],
  },
  uranus: {
    el: [19.18797948, 0.0468574, 0.77298127, 314.20276625, 172.43404441, 73.96250215],
    rate: [-0.00020455, -0.0000155, -0.00180155, 428.49512595, 0.09266985, 0.05739699],
    extra: [0.00058331, -0.97731848, 0.17689245, 7.67025],
  },
  neptun: {
    el: [30.06952752, 0.00895439, 1.7700552, 304.22289287, 46.68158724, 131.78635853],
    rate: [0.00006447, 0.00000818, 0.000224, 218.46515314, 0.01009938, -0.00606302],
    extra: [-0.00041348, 0.68346318, -0.10162547, 7.67025],
  },
  pluto: {
    el: [39.48686035, 0.24885238, 17.1410426, 238.96535011, 224.09702598, 110.30167986],
    rate: [0.00449751, 0.00006016, 0.00000501, 145.18042903, -0.00968827, -0.00809981],
    extra: [-0.01262724, 0, 0, 0],
  },
};

// Julianisches Datum aus Millisekunden seit 1970 (UTC). ΔT wird vernachlässigt.
export const jdAusMs = ms => ms / 86400000 + 2440587.5;
export const msAusJd = jd => (jd - 2440587.5) * 86400000;

// Datum im julianischen Kalender, [Jahr, Monat, Tag], Jahre astronomisch gezählt (Meeus, Kap. 7, für jd ≥ 0)
export function julianisch(jd) {
  const b = Math.floor(jd + 0.5) + 1524, c = Math.floor((b - 122.1) / 365.25), d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001), m = e < 14 ? e - 1 : e - 13;
  return [m > 2 ? c - 4716 : c - 4715, m, b - d - Math.floor(30.6001 * e)];
}

// Hinweis für Daten vor der Kalenderreform am 15.10.1582, sonst leer. Die Seiten rechnen durchgehend gregorianisch.
export function kalenderHinweis(jd) {
  if (jd >= 2299160.5) return "";
  const [j, m, t] = julianisch(jd), zwei = n => String(n).padStart(2, "0");
  return `Gregorianisch zurückgerechnet. Im julianischen Kalender: ${zwei(t)}.${zwei(m)}.${j > 0 ? j : `${1 - j} v. Chr.`}`;
}

export function normWinkel(grad) {
  const r = grad % 360;
  return r > 180 ? r - 360 : r < -180 ? r + 360 : r;
}

export function loeseKepler(M, e) { // M in rad, Ergebnis E in rad
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

// Bahnelemente zum Zeitpunkt jd: a, e, I, ω, Ω (rad) und mittlere Anomalie M (rad)
export function elementeZu(name, jd) {
  const { el, rate, extra } = ELEMENTE[name];
  const T = (jd - J2000) / 36525;
  const [a, e, I, L, peri, node] = el.map((v, i) => v + rate[i] * T);
  let M = L - peri;
  if (extra) {
    const [b, c, s, f] = extra;
    M += b * T * T + c * Math.cos(f * T * DEG) + s * Math.sin(f * T * DEG);
  }
  return { a, e, I: I * DEG, w: (peri - node) * DEG, O: node * DEG, M: normWinkel(M) * DEG };
}

// Punkt auf der Bahn zur exzentrischen Anomalie E, gedreht in die Ekliptik
export function bahnPunkt({ a, e, I, w, O }, E) {
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}

export function position(name, jd) {
  const el = elementeZu(name, jd);
  return bahnPunkt(el, loeseKepler(el.M, el.e));
}

// Bahnellipse als Liste von Punkten, gleichmäßig in E verteilt
export function bahnLinie(name, jd, n = 256) {
  const el = elementeZu(name, jd);
  const punkte = [];
  for (let i = 0; i <= n; i++) punkte.push(bahnPunkt(el, (i / n) * 2 * Math.PI));
  return punkte;
}

// Benannte Asteroiden: oskulierende Elemente aus mehreren Epochen (sortiert). Zwischen zwei Epochen werden die
// Elemente linear gemischt, die mittlere Länge wird von beiden Seiten als Keplerbahn fortgeschrieben und ebenfalls
// gemischt. Außerhalb des Epochenbereichs geht es von der letzten Epoche als reine Keplerbahn weiter, die Position
// wird dann mit wachsendem Abstand ungenau.
const laenge = (ep, jd) => ep[4] + ep[5] + ep[6] + ep[7] * (jd - ep[0]); // Ω + ω + M in Grad

export function epochenBereich(epochen) {
  return [epochen[0][0], epochen[epochen.length - 1][0]];
}

export function elementeKlein(epochen, jd) {
  let lo = 0, hi = epochen.length - 1;
  let A, B, t;
  if (jd <= epochen[lo][0]) { A = B = epochen[lo]; t = 0; }
  else if (jd >= epochen[hi][0]) { A = B = epochen[hi]; t = 0; }
  else {
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (epochen[mid][0] <= jd) lo = mid; else hi = mid; }
    A = epochen[lo]; B = epochen[hi]; t = (jd - A[0]) / (B[0] - A[0]);
    // Sprung in der Bahn (nahe Begegnung wie Apophis 2029): nicht mischen, in der Mitte umschalten
    if (Math.abs(B[1] - A[1]) / A[1] > 0.01) { if (t >= 0.5) A = B; B = A; t = 0; }
  }
  const mischW = (x, y) => x + normWinkel(y - x) * t; // Winkel über den kürzeren Weg mischen
  const O = mischW(A[4], B[4]), w = mischW(A[5], B[5]);
  const L = mischW(laenge(A, jd), laenge(B, jd));
  return {
    a: A[1] + (B[1] - A[1]) * t, e: A[2] + (B[2] - A[2]) * t, I: (A[3] + (B[3] - A[3]) * t) * DEG,
    O: O * DEG, w: w * DEG, M: normWinkel(L - O - w) * DEG,
  };
}

export const positionAusElementen = el => bahnPunkt(el, loeseKepler(el.M, el.e));

export function linieAusElementen(el, n = 256) {
  const punkte = [];
  for (let i = 0; i <= n; i++) punkte.push(bahnPunkt(el, (i / n) * 2 * Math.PI));
  return punkte;
}

// Asteroidengürtel: eigene Elemente, mittlere Bewegung nach Kepler (n = 0,9856076686°/Tag / a^1,5)
export function asteroidPosition(ast, jd, ziel, offset) {
  const M = ast.M0 + (0.9856076686 * DEG / Math.pow(ast.a, 1.5)) * (jd - J2000);
  const p = bahnPunkt(ast, loeseKepler(M % (2 * Math.PI), ast.e));
  ziel[offset] = p[0]; ziel[offset + 1] = p[1]; ziel[offset + 2] = p[2];
}

// Geozentrische Mondposition in AE (Ekliptik J2000, Präzession vernachlässigt)
export function mondGeozentrisch(jd) {
  const d = jd - J2000;
  const T = d / 36525;
  const L = 218.3164477 + 481267.88123421 * T; // mittlere Länge
  const D = 297.8501921 + 445267.1114034 * T;  // mittlere Elongation
  const M = 357.5291092 + 35999.0502909 * T;   // mittlere Anomalie der Sonne
  const Mm = 134.9633964 + 477198.8675055 * T; // mittlere Anomalie des Mondes
  const F = 93.272095 + 483202.0175233 * T;    // Argument der Breite
  const s = x => Math.sin(x * DEG), c = x => Math.cos(x * DEG);
  const lon = L
    + 6.288774 * s(Mm) + 1.274027 * s(2 * D - Mm) + 0.658314 * s(2 * D)
    + 0.213618 * s(2 * Mm) - 0.185116 * s(M) - 0.114332 * s(2 * F)
    + 0.058793 * s(2 * D - 2 * Mm) + 0.057066 * s(2 * D - M - Mm)
    + 0.053322 * s(2 * D + Mm) + 0.045758 * s(2 * D - M);
  const lat = 5.128122 * s(F) + 0.280602 * s(Mm + F) + 0.277693 * s(Mm - F)
    + 0.173237 * s(2 * D - F) + 0.055413 * s(2 * D - Mm + F) + 0.046271 * s(2 * D - Mm - F);
  const distKm = 385000.56 - 20905.355 * c(Mm) - 3699.111 * c(2 * D - Mm)
    - 2955.968 * c(2 * D) - 569.925 * c(2 * Mm);
  // Länge auf J2000 zurückrechnen (allgemeine Präzession ca. 1,397°/Jahrhundert)
  const lonJ2000 = (lon - 1.396971 * T) * DEG;
  const r = distKm / 149597870.7;
  return [r * Math.cos(lat * DEG) * Math.cos(lonJ2000), r * Math.cos(lat * DEG) * Math.sin(lonJ2000),
    r * Math.sin(lat * DEG)];
}
