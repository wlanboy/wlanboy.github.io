// Jupiter- und Saturnmonde ohne three.js-Abhängigkeit: Positionen, Schatten, Durchgänge, Resonanzen.
//
// Die Reihen in reihen-daten.js sind an JPL Horizons angepasst und gelten von 1900 bis 2100. Die Erde kommt aus
// ../sonnensystem/bahnen.js (Standish), ΔT aus ../finsternisse/rechnung.js.
//
// Koordinaten: Mittelpunkt des Planeten, Äquatorebene (z = Nordpol), Einheit Äquatorradius des Planeten.
// Zeiten: JD in UT, so wie man das Ereignis auf der Erde sieht. Das Licht braucht von Jupiter 33 bis 54 Minuten,
// von Saturn 67 bis 93 Minuten. Alles wird deshalb für den Moment berechnet, in dem das Licht losgelaufen ist.
import { REIHEN, ACHSEN } from "./reihen-daten.js";
import { position } from "../sonnensystem/bahnen.js";
import { deltaT } from "../finsternisse/rechnung.js";

const DEG = Math.PI / 180;
const J2000 = 2451545;
const AE_KM = 149597870.7;
const LICHT_KM_TAG = 299792.458 * 86400;
const SCHIEFE = 23.4392911 * DEG;
export const SONNENRADIUS_KM = 696000;
export const JD_MIN = 2415020.5; // 1. Januar 1900
export const JD_MAX = 2488433.5; // 31. Dezember 2100

export const SYSTEME = {
  jupiter: {
    name: "Jupiter", genitiv: "Jupiters", radius: 71492, abplattung: 0.06487, drehung: 870.536,
    monde: [
      { id: "io", name: "Io", radius: 1821.6, farbe: "#f2d75c" },
      { id: "europa", name: "Europa", radius: 1560.8, farbe: "#e9dcc6" },
      { id: "ganymed", name: "Ganymed", radius: 2631.2, farbe: "#8fc1e8" },
      { id: "kallisto", name: "Kallisto", radius: 2410.3, farbe: "#c69a7b" },
    ],
    // Paare in 2:1-Resonanz, innerer Mond zuerst
    paare: [["io", "europa"], ["europa", "ganymed"]],
  },
  saturn: {
    name: "Saturn", genitiv: "Saturns", radius: 60268, abplattung: 0.09796, drehung: 810.7939,
    monde: [
      { id: "mimas", name: "Mimas", radius: 198.2, farbe: "#b9bcc4" },
      { id: "enceladus", name: "Enceladus", radius: 252.1, farbe: "#dff1ff" },
      { id: "tethys", name: "Tethys", radius: 531.1, farbe: "#a9c9c0" },
      { id: "dione", name: "Dione", radius: 561.4, farbe: "#b7b1e0" },
      { id: "rhea", name: "Rhea", radius: 763.5, farbe: "#d9b8a8" },
      { id: "titan", name: "Titan", radius: 2574.7, farbe: "#f0a94a" },
      { id: "iapetus", name: "Iapetus", radius: 734.3, farbe: "#a58a6a" },
    ],
    paare: [["enceladus", "dione"]],
  },
};

// ─── Vektoren ───
const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const laenge = a => Math.hypot(a[0], a[1], a[2]);
const wickle = x => ((x % 360) + 540) % 360 - 180; // auf −180…180
const drehe = (achsen, v) => [punkt(achsen[0], v), punkt(achsen[1], v), punkt(achsen[2], v)];

// ─── Reihen ───
function summe(reihe, d) {
  const t = d / 36525;
  let s = reihe.c + (reihe.n ?? 0) * d;
  for (const [f, c0, c1, c2, s0, s1, s2] of reihe.terme) {
    const w = 2 * Math.PI * f * d;
    s += (c0 + (c1 + c2 * t) * t) * Math.cos(w) + (s0 + (s1 + s2 * t) * t) * Math.sin(w);
  }
  return s;
}

// Position in km, d = Tage seit J2000 in TDB
export function ortKm(name, d) {
  const k = REIHEN[name];
  const w = summe(k.L, d) * DEG, r = k.a * summe(k.r, d), z = summe(k.z, d);
  return [r * Math.cos(w), r * Math.sin(w), r * z / Math.sqrt(1 - z * z)];
}

// Mittlere Länge ohne die kurzperiodischen Schwankungen, in Grad
const mittlereLaenge = (mond, d) => REIHEN[mond].L.c + REIHEN[mond].L.n * d;
export const umlaufTage = mond => 360 / REIHEN[mond].L.n;

// ─── Geometrie zu einem Zeitpunkt ───
// sonne und erde: Vektoren vom Planeten aus. nord: Himmelsnordpol der Erde. planetZeit: d am Planeten.
export function geometrie(planet, jd) {
  const { radius } = SYSTEME[planet], achsen = ACHSEN[planet];
  const d = jd + deltaT(jd) / 86400 - J2000;
  const erde = position("erde", d + J2000).map(w => w * AE_KM);
  let p, lichtzeit = 0;
  for (let i = 0; i < 3; i++) {
    p = ortKm(planet, d - lichtzeit);
    lichtzeit = Math.hypot(p[0] - erde[0], p[1] - erde[1], p[2] - erde[2]) / LICHT_KM_TAG;
  }
  const zu = v => drehe(achsen, v).map(w => w / radius);
  return {
    planetZeit: d - lichtzeit, lichtzeit, abstandKm: lichtzeit * LICHT_KM_TAG,
    sonne: zu(p.map(w => -w)),
    erde: zu(erde.map((w, i) => w - p[i])),
    nord: drehe(achsen, [0, Math.sin(SCHIEFE), Math.cos(SCHIEFE)]),
  };
}

export function mondOrt(planet, mond, planetZeit) {
  const r = SYSTEME[planet].radius;
  return ortKm(mond, planetZeit).map(w => w / r);
}

// Lage des Mondes zur Achse Planet–Sonne bzw. Planet–Erde. Streckt man die z-Achse um 1/(1 − Abplattung), wird
// der Planet zur Kugel. abstand < 1 heißt dann: Der Mondmittelpunkt liegt vor oder hinter der Scheibe.
export function lage(planet, ort, richtung) {
  const q = 1 / (1 - SYSTEME[planet].abplattung);
  const o = [ort[0], ort[1], ort[2] * q], s = [richtung[0], richtung[1], richtung[2] * q];
  const ls = laenge(s), tiefe = punkt(o, s) / ls;
  // abzüglich der Neigung der Strahlen: Sonne und Erde sind endlich weit entfernt
  const k = tiefe / ls;
  const quer = Math.hypot(o[0] - s[0] * k, o[1] - s[1] * k, o[2] - s[2] * k);
  return { abstand: quer, tiefe }; // tiefe > 0: auf der Seite von Sonne bzw. Erde
}

// Was der Mond gerade tut, von der Erde aus gesehen
export function mondStatus(planet, ort, g) {
  const e = lage(planet, ort, g.erde), s = lage(planet, ort, g.sonne);
  return {
    durchgang: e.abstand < 1 && e.tiefe > 0, bedeckung: e.abstand < 1 && e.tiefe < 0,
    schatten: s.abstand < 1 && s.tiefe > 0, verfinsterung: s.abstand < 1 && s.tiefe < 0,
  };
}

// ─── Ereignisse ───
export const ARTEN = ["schatten", "durchgang", "verfinsterung", "bedeckung"];
const ART_INFO = {
  schatten: { achse: "sonne", vorn: true }, durchgang: { achse: "erde", vorn: true },
  verfinsterung: { achse: "sonne", vorn: false }, bedeckung: { achse: "erde", vorn: false },
};

// Nächstes Ereignis einer Art für einen Mond, dessen Ende nach jd liegt (richtung 1) bzw. dessen Anfang vor jd
// liegt (richtung −1). null, wenn es bis zur Grenze keines gibt.
export function naechstesEreignis(planet, mond, art, jd, richtung = 1, grenzeTage = 40) {
  const { achse, vorn } = ART_INFO[art];
  const n = REIHEN[mond].L.n, umlauf = 360 / n;
  const messe = t => {
    const g = geometrie(planet, t), ort = mondOrt(planet, mond, g.planetZeit);
    return { ort, ziel: g[achse], ...lage(planet, ort, g[achse]) };
  };
  // Winkel vom Mond bis zur Konjunktion, in Grad
  const fehlt = t => {
    const { ort, ziel } = messe(t);
    const soll = Math.atan2(ziel[1], ziel[0]) + (vorn ? 0 : Math.PI);
    return wickle((soll - Math.atan2(ort[1], ort[0])) / DEG);
  };
  // Eine Konjunktion früher anfangen, damit ein laufendes Ereignis nicht verloren geht
  let t = jd - richtung * umlauf * 0.3;
  const winkel = ((fehlt(t) * richtung % 360) + 360) % 360;
  t += richtung * winkel / n;
  for (; Math.abs(t - jd) <= grenzeTage + umlauf; t += richtung * umlauf) {
    for (let i = 0; i < 3; i++) t += fehlt(t) / n;
    // kleinster Abstand in der Nähe der Konjunktion (bei geneigten Bahnen nicht genau dort)
    let a = t - umlauf / 25, b = t + umlauf / 25;
    if (messe(t).abstand > 1.6) continue;
    for (let i = 0; i < 16; i++) {
      const u = a + (b - a) / 3, v = b - (b - a) / 3;
      if (messe(u).abstand < messe(v).abstand) b = v; else a = u;
    }
    const mitte = (a + b) / 2;
    if (messe(mitte).abstand >= 1) continue;
    const rand = seite => {
      let innen = mitte, aussen = mitte + seite * umlauf / 5;
      for (let i = 0; i < 18; i++) {
        const m = (innen + aussen) / 2;
        if (messe(m).abstand < 1) innen = m; else aussen = m;
      }
      return innen;
    };
    const start = rand(-1), ende = rand(1);
    if (richtung > 0 ? ende > jd : start < jd) return { mond, art, start, mitte, ende };
  }
  return null;
}

// Alle Ereignisse der angegebenen Arten, die zwischen von und bis laufen, nach Beginn sortiert
export function ereignisse(planet, von, bis, arten = ARTEN, monde = SYSTEME[planet].monde.map(m => m.id)) {
  const liste = [];
  for (const mond of monde) {
    for (const art of arten) {
      let t = von;
      for (;;) {
        const e = naechstesEreignis(planet, mond, art, t, 1, bis - t);
        if (!e || e.start > bis) break;
        liste.push(e);
        t = e.ende + umlaufTage(mond) * 0.1;
      }
    }
  }
  return liste.sort((a, b) => a.start - b.start);
}

// Nächster Schatten irgendeines Mondes auf dem Planeten
export function naechsterSchatten(planet, jd, richtung = 1) {
  let bester = null;
  for (const { id } of SYSTEME[planet].monde) {
    const grenze = bester ? Math.abs(bester.mitte - jd) : 6000;
    const e = naechstesEreignis(planet, id, "schatten", jd, richtung, grenze);
    if (e && (!bester || (e.mitte - bester.mitte) * richtung < 0)) bester = e;
  }
  return bester;
}

// Nächster Zeitraum nach jd, in dem mindestens `anzahl` Schatten gleichzeitig auf dem Planeten liegen
export function naechsterMehrfachschatten(planet, jd, anzahl, grenzeTage) {
  const ueberlappung = liste => {
    for (const e of liste) { // der letzte Beginn legt den Anfang fest
      const dabei = liste.filter(o => o.start <= e.start && o.ende > e.start);
      const ende = Math.min(...dabei.map(o => o.ende));
      if (dabei.length >= anzahl && ende > jd) return { start: e.start, ende, monde: dabei.map(o => o.mond) };
    }
    return null;
  };
  if (planet === "jupiter" && anzahl === 3) {
    // Io, Europa und Ganymed allein schaffen es wegen der Laplace-Resonanz nie, Kallisto muss dabei sein
    let t = jd;
    for (;;) {
      const k = naechstesEreignis(planet, "kallisto", "schatten", t, 1, jd + grenzeTage - t);
      if (!k) return null;
      const treffer = ueberlappung([k, ...ereignisse(planet, k.start, k.ende, ["schatten"], ["io", "europa", "ganymed"])]
        .sort((a, b) => a.start - b.start));
      if (treffer) return treffer;
      t = k.ende + 1;
    }
  }
  const fenster = 20;
  for (let t = jd; t < jd + grenzeTage; t += fenster) {
    const treffer = ueberlappung(ereignisse(planet, t, t + fenster + 0.5, ["schatten"]));
    if (treffer) return treffer;
  }
  return null;
}

// ─── Resonanz ───
// λ(Io) − 3·λ(Europa) + 2·λ(Ganymed), pendelt eng um 180°
export function laplaceWinkel(planetZeit) {
  const l = mond => summe(REIHEN[mond].L, planetZeit);
  return (((l("io") - 3 * l("europa") + 2 * l("ganymed")) % 360) + 360) % 360;
}

// Länge, an der sich die Monde eines 2:1-Paars überholen: 2·λ(außen) − λ(innen), in Grad
export const treffpunkt = ([innen, aussen], planetZeit) =>
  wickle(2 * mittlereLaenge(aussen, planetZeit) - mittlereLaenge(innen, planetZeit));

// Nächste Begegnung nach jd: beide Monde des Paars auf derselben Seite des Planeten
export function naechstesTreffen(planet, jd) {
  let bestes = null;
  for (const paar of SYSTEME[planet].paare) {
    const [innen, aussen] = paar;
    const tempo = REIHEN[innen].L.n - REIHEN[aussen].L.n;
    const voraus = t => {
      const d = geometrie(planet, t).planetZeit;
      return summe(REIHEN[aussen].L, d) - summe(REIHEN[innen].L, d);
    };
    let t = jd + 0.02;
    t += (((voraus(t) % 360) + 360) % 360) / tempo;
    for (let i = 0; i < 4; i++) t += wickle(voraus(t)) / tempo;
    if (t > jd + 0.01 && (!bestes || t < bestes.zeit)) bestes = { zeit: t, paar };
  }
  return bestes;
}
