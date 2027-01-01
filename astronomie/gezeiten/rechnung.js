// Jahreszeiten, Tageslänge und Gezeiten ohne three.js-Abhängigkeit.
//
// Quellen:
//   Sonne und Mond: Meeus, Astronomical Algorithms, siehe ../finsternisse/rechnung.js
//   Tageslänge: Sonnenmittelpunkt 0,833° unter dem Horizont (34′ Lichtbrechung, 16′ Sonnenradius)
//   Gezeitenpotential: Gleichgewichtsgezeit 2. Grades nach Newton
//   Harmonische Vorhersage: Argumente und Knotenkorrekturen nach Schureman (1958) und Doodson
//
// Zeiten: JD in UT. Winkel in Grad, sofern nicht anders genannt.

import { sonne, mond, jde, ERDRADIUS_KM, AE_KM } from "../finsternisse/rechnung.js";

const DEG = Math.PI / 180;
const s = x => Math.sin(x * DEG);
const c = x => Math.cos(x * DEG);
export const norm360 = x => ((x % 360) + 360) % 360;
export const norm180 = x => norm360(x + 180) - 180;

// ─── Jahreszeiten ───

export const schiefe = jd => 23.4392911 - 0.0130042 * (jd - 2451545) / 36525;

// Deklination der Sonne (°), zugleich die Breite, über der sie mittags im Zenit steht
export const deklination = jd => Math.asin(s(schiefe(jd)) * s(sonne(jd).lambda)) / DEG;

export const sternzeit = jd => norm360(280.46061837 + 360.98564736629 * (jd - 2451545));

const HORIZONT = -0.833;

// Tageslänge in Stunden von Sonnenaufgang bis Sonnenuntergang
export function tageslaenge(breite, dek) {
  const nenner = c(breite) * c(dek);
  const zaehler = s(HORIZONT) - s(breite) * s(dek);
  if (Math.abs(nenner) < 1e-9) return zaehler < 0 ? 24 : 0;
  const x = zaehler / nenner;
  if (x <= -1) return 24;
  if (x >= 1) return 0;
  return 2 * Math.acos(x) / DEG / 15;
}

// Höhe der Sonne am wahren Mittag (°, negativ: unter dem Horizont)
export const mittagshoehe = (breite, dek) => 90 - Math.abs(breite - dek);

// Zeitpunkt, zu dem die Sonne die ekliptikale Länge ziel erreicht, nächster nach (1) oder vor (−1) jd
export function sonnenlaengeErreicht(jd, ziel, richtung = 1) {
  const fehlt = richtung > 0 ? norm360(ziel - sonne(jd).lambda) : -norm360(sonne(jd).lambda - ziel);
  let t = jd + fehlt / 360 * 365.2422;
  for (let i = 0; i < 8; i++) t += norm180(ziel - sonne(t).lambda) / 360 * 365.2422;
  if (Math.abs(t - jd) < 1e-3) return sonnenlaengeErreicht(jd + richtung, ziel, richtung); // schon dort
  return t;
}

// ─── Gleichgewichtsgezeit ───
// Höhe, um die Mond und Sonne eine erdumspannende, reibungsfreie Wasserschicht anheben (m): h · P2(cos z)
const MOND_MASSE = 1 / 81.3005687, SONNE_MASSE = 332946.05; // in Erdmassen
export const flutHoehe = (masse, km) => ERDRADIUS_KM * 1000 * masse * (ERDRADIUS_KM / km) ** 3;
export const mondFlut = km => flutHoehe(MOND_MASSE, km);
export const sonnenFlut = km => flutHoehe(SONNE_MASSE, km);

// Halbe Amplituden von Mond und Sonne als Zeiger addiert: Tidenhub des Modells entlang der Flutberge (m)
export function modellHub(jd) {
  const so = sonne(jd), mo = mond(jd);
  const m = mondFlut(mo.km), q = sonnenFlut(so.km), elong = mo.lambda - so.lambda;
  return 1.5 * Math.sqrt(m * m + q * q + 2 * m * q * c(2 * elong));
}
export const MODELL_SPRING = 1.5 * (mondFlut(384400) + sonnenFlut(AE_KM));
export const MODELL_NIPP = 1.5 * (mondFlut(384400) - sonnenFlut(AE_KM));

// ─── Harmonische Vorhersage ───
// Je Tide: Vielfache von [15°·Stunden UT, s, h, p, p1], feste Phase, Knotenkorrektur [Art, Potenz]
// s: mittlere Länge des Mondes, h: der Sonne, p: Mondperigäum, p1: Perihel
const TIDEN = {
  M2: [2, -2, 2, 0, 0, 0, "m", 1], S2: [2, 0, 0, 0, 0, 0, null, 0], N2: [2, -3, 2, 1, 0, 0, "m", 1],
  K2: [2, 0, 2, 0, 0, 0, "k2", 1], "2N2": [2, -4, 2, 2, 0, 0, "m", 1], MU2: [2, -4, 4, 0, 0, 0, "m", 1],
  NU2: [2, -3, 4, -1, 0, 0, "m", 1], L2: [2, -1, 2, -1, 0, 180, "m", 1], T2: [2, 0, -1, 0, 1, 0, null, 0],
  K1: [1, 0, 1, 0, 0, 90, "k1", 1], O1: [1, -2, 1, 0, 0, 270, "o1", 1], P1: [1, 0, -1, 0, 0, 270, null, 0],
  Q1: [1, -3, 1, 1, 0, 270, "o1", 1], J1: [1, 1, 1, -1, 0, 90, "j1", 1], OO1: [1, 2, 1, 0, 0, 90, "oo1", 1],
  M4: [4, -4, 4, 0, 0, 0, "m", 2], MS4: [4, -2, 2, 0, 0, 0, "m", 1], MN4: [4, -5, 4, 1, 0, 0, "m", 2],
  M6: [6, -6, 6, 0, 0, 0, "m", 3], MF: [0, 2, 0, 0, 0, 0, "mf", 1], MM: [0, 1, 0, -1, 0, 0, "mm", 1],
};

// Amplitudenfaktor und Phase (°) je nach Länge N des Mondknotens, Periode 18,6 Jahre
const KNOTEN = {
  m: N => [1 - 0.037 * c(N), -2.1 * s(N)],
  k2: N => [1.024 + 0.286 * c(N), -17.7 * s(N)],
  k1: N => [1.006 + 0.115 * c(N), -8.9 * s(N)],
  o1: N => [1.009 + 0.187 * c(N), 10.8 * s(N)],
  j1: N => [1.013 + 0.168 * c(N), -12.9 * s(N)],
  oo1: N => [1.103 + 0.65 * c(N), -36.7 * s(N)],
  mf: N => [1.043 + 0.414 * c(N), -23.7 * s(N)],
  mm: N => [1 - 0.13 * c(N), 0],
};

// Geschwindigkeiten in °/Tag
const TEMPO = [360, 13.17639647, 0.98564736, 0.11140353, 0.00004707];

// Bereitet die Vorhersage für einen Pegel rund um jd0 vor und liefert eine Funktion jd → Wasserstand in cm
// gegenüber dem mittleren Wasserstand. Die Knotenkorrektur ändert sich langsam und gilt für einige Monate.
export function vorhersage(tiden, jd0) {
  const T = (jde(jd0) - 2451545) / 36525;
  const mittel = [
    360 * ((jd0 - 0.5) % 1), 218.3164477 + 481267.88123421 * T, 280.46646 + 36000.76983 * T,
    83.3532465 + 4069.0137287 * T, 282.93735 + 1.71946 * T,
  ];
  const N = 125.04452 - 1934.136261 * T;
  const terme = Object.entries(tiden).map(([name, [amp, phase]]) => {
    const t = TIDEN[name];
    const [f, u] = t[6] ? KNOTEN[t[6]](N) : [1, 0];
    let v = t[5] + u * t[7] - phase, w = 0;
    for (let i = 0; i < 5; i++) { v += t[i] * mittel[i]; w += t[i] * TEMPO[i]; }
    return [amp * f ** t[7], v * DEG, w * DEG];
  });
  return jd => {
    const dt = jd - jd0;
    let h = 0;
    for (const [a, v, w] of terme) h += a * Math.cos(v + w * dt);
    return h;
  };
}

// Hoch- und Niedrigwasser zwischen zwei Zeitpunkten: [{ jd, cm, hoch }]
export function scheitel(h, von, bis) {
  const schritt = 1 / 144, liste = []; // 10 Minuten
  let a = h(von - schritt), b = h(von);
  for (let t = von; t <= bis; t += schritt) {
    const n = h(t + schritt);
    if ((b >= a && b > n) || (b <= a && b < n)) {
      const versatz = (a - n) / (2 * (a - 2 * b + n)); // Scheitel der Parabel durch drei Punkte
      const jd = t + versatz * schritt;
      liste.push({ jd, cm: h(jd), hoch: b > n });
    }
    a = b; b = n;
  }
  return liste;
}

// Kennwerte eines Pegels aus den vier größten Tiden
export function kennwerte(tiden) {
  const [m2, gM] = tiden.M2, [s2, gS] = tiden.S2, k1 = tiden.K1[0], o1 = tiden.O1[0];
  const form = (k1 + o1) / (m2 + s2);
  return {
    form,
    art: form < 0.25 ? "halbtägig" : form < 1.5 ? "gemischt, überwiegend halbtägig" : form < 3 ? "gemischt, überwiegend eintägig" : "eintägig",
    eintaegig: form >= 1.5,
    // Eintägige Gezeiten schwanken mit der Deklination des Mondes (K1 und O1) statt mit der Mondphase (M2 und S2)
    gross: form >= 1.5 ? 2 * (k1 + o1) : 2 * (m2 + s2),
    klein: form >= 1.5 ? null : 2 * Math.abs(m2 - s2), // eintägig: K1 und O1 allein reichen dafür nicht
    verzug: norm180(gS - gM) / 24.381498, // Tage von Neu- oder Vollmond bis zur Springflut (S2 − M2: 24,38°/Tag)
  };
}

// Zeitpunkt, zu dem der Mond den Winkelabstand ziel von der Sonne erreicht (0 Neumond, 90 erstes Viertel, …),
// der nächste nach jd
export function mondphaseNach(jd, ziel) {
  const elong = t => mond(t).lambda - sonne(t).lambda;
  let t = jd + norm360(ziel - elong(jd)) / 12.190749;
  for (let i = 0; i < 8; i++) t += norm180(ziel - elong(t)) / 12.190749;
  return t;
}

// Zeiten großer und kleiner Tidenhübe zwischen zwei Zeitpunkten: [{ jd, gross }]
// Halbtägige Gezeiten: Spring- und Nippzeit, also Mondphase plus Springverspätung des Pegels.
// Eintägige Gezeiten folgen der Deklination des Mondes. Dort zählt, wann K1 und O1 im Gleichtakt schwingen.
export function grosseUndKleine(tiden, von, bis) {
  const k = kennwerte(tiden), liste = [];
  if (k.eintaegig) {
    const paar = vorhersage({ K1: [1, tiden.K1[1]], O1: [1, tiden.O1[1]] }, von);
    const hub = t => { // Summe zweier Schwingungen gleicher Amplitude: Hüllkurve über einen Tag
      let max = 0;
      for (let d = -0.5; d <= 0.5; d += 0.02) max = Math.max(max, Math.abs(paar(t + d)));
      return max;
    };
    const schritt = 0.25;
    for (let t = von; t <= bis; t += schritt) {
      const a = hub(t - 1.5), b = hub(t), c2 = hub(t + 1.5), l = hub(t - schritt), r = hub(t + schritt);
      const letzter = liste.at(-1);
      if (letzter && t - letzter.jd < 4) continue;
      if (b > a && b > c2 && b >= l && b >= r) liste.push({ jd: t, gross: true });
      else if (b < a && b < c2 && b <= l && b <= r) liste.push({ jd: t, gross: false });
    }
    return liste;
  }
  for (let t = von - k.verzug - 0.1; ;) {
    const naechste = [0, 90, 180, 270].map(z => [mondphaseNach(t, z), z % 180 === 0]).sort((a, b) => a[0] - b[0])[0];
    const jd = naechste[0] + k.verzug;
    if (jd > bis) return liste;
    if (jd >= von) liste.push({ jd, gross: naechste[1] });
    t = naechste[0] + 1;
  }
}
