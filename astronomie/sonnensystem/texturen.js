// Prozedurale Oberflächen, gezeichnet in ein Canvas (equirektangular), ohne Bilddateien.
// Das Rauschen wird auf der Kugel ausgewertet, damit es keine Naht und keine Verzerrung an den Polen gibt.
import * as THREE from "three";

const B = 512, H = 256;

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export const glatt = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function rauschen(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = glatt(x - xi), v = glatt(y - yi), w = glatt(z - zi);
  const ecke = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return lerp(
    lerp(lerp(ecke(0, 0, 0), ecke(1, 0, 0), u), lerp(ecke(0, 1, 0), ecke(1, 1, 0), u), v),
    lerp(lerp(ecke(0, 0, 1), ecke(1, 0, 1), u), lerp(ecke(0, 1, 1), ecke(1, 1, 1), u), v), w);
}

export function fbm(x, y, z, oktaven = 5) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oktaven; i++) {
    s += a * rauschen(x * f, y * f, z * f);
    norm += a; a *= 0.5; f *= 2;
  }
  return s / norm;
}

export const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const misch = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const klemm = (t, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, t));

// Farbtabelle von Süd- (t=0) nach Nordpol (t=1), weich interpoliert
function band(tabelle, t) {
  const p = klemm(t) * (tabelle.length - 1);
  const i = Math.min(Math.floor(p), tabelle.length - 2);
  return misch(tabelle[i], tabelle[i + 1], glatt(p - i));
}

// Zufällige Krater als Kugelkappen: Mittelpunkt (Einheitsvektor), Radius (rad)
function krater(anzahl, seed, maxRadius) {
  const liste = [];
  for (let i = 0; i < anzahl; i++) {
    const z = hash(i, seed, 1) * 2 - 1, phi = hash(i, seed, 2) * 2 * Math.PI, r = Math.sqrt(1 - z * z);
    liste.push({ v: [r * Math.cos(phi), z, r * Math.sin(phi)], rad: maxRadius * Math.pow(hash(i, seed, 3), 2.5) + 0.01 });
  }
  return liste;
}

function kraterFaktor(liste, x, y, z) {
  let f = 1;
  for (const k of liste) {
    const d = Math.acos(klemm(k.v[0] * x + k.v[1] * y + k.v[2] * z, -1, 1)) / k.rad;
    if (d < 1) f *= d > 0.8 ? 1 + 0.25 * (1 - Math.abs(d - 0.9) * 10) : 0.82 + 0.1 * d; // Boden dunkel, Wall hell
  }
  return f;
}

export function zeichne(fn, breite = B, hoehe = H) {
  const canvas = document.createElement("canvas");
  canvas.width = breite; canvas.height = hoehe;
  const ctx = canvas.getContext("2d");
  const bild = ctx.createImageData(breite, hoehe);
  for (let py = 0; py < hoehe; py++) {
    const lat = (0.5 - (py + 0.5) / hoehe) * Math.PI;
    const cl = Math.cos(lat), y = Math.sin(lat);
    for (let px = 0; px < breite; px++) {
      const lon = ((px + 0.5) / breite) * 2 * Math.PI;
      // three.js-Kugel: u läuft mit -x/+z, gleiche Orientierung ist hier egal, solange sie stetig ist
      const x = cl * Math.cos(lon), z = cl * Math.sin(lon);
      const [r, g, b] = fn(x, y, z, lat, lon);
      const o = (py * breite + px) * 4;
      bild.data[o] = r; bild.data[o + 1] = g; bild.data[o + 2] = b; bild.data[o + 3] = 255;
    }
  }
  ctx.putImageData(bild, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function gestein(hell, dunkel, seed, kraterAnzahl, extra) {
  const k = krater(kraterAnzahl, seed, 0.22);
  const c1 = hex(hell), c2 = hex(dunkel);
  return zeichne((x, y, z, lat, lon) => {
    const n = fbm(x * 3 + seed, y * 3, z * 3);
    let c = misch(c2, c1, klemm((n - 0.3) * 2));
    if (extra) c = extra(c, x, y, z, lat, lon);
    const f = kraterFaktor(k, x, y, z);
    return [c[0] * f, c[1] * f, c[2] * f];
  });
}

export function gasriese(tabelle, seed, wirbel, flecken = []) {
  const t = tabelle.map(hex);
  return zeichne((x, y, z, lat, lon) => {
    const warp = (fbm(x * 3 + seed, y * 12, z * 3, 4) - 0.5) * wirbel;
    let c = band(t, (lat / Math.PI + 0.5) + warp);
    const fein = 0.92 + 0.16 * fbm(x * 6, y * 40 + seed, z * 6, 3);
    c = c.map(v => v * fein);
    for (const f of flecken) {
      let dl = lon - f.lon; dl = Math.atan2(Math.sin(dl), Math.cos(dl));
      const d = (dl / f.breite) ** 2 + ((lat - f.lat) / f.hoehe) ** 2;
      if (d < 1) c = misch(c, hex(f.farbe), glatt(1 - d) * f.staerke);
    }
    return c;
  });
}

const D = Math.PI / 180;

export function erzeugeTexturen() {
  return {
    sonne: zeichne((x, y, z) => {
      const n = fbm(x * 8, y * 8, z * 8, 4), g = fbm(x * 30, y * 30, z * 30, 2);
      return misch(hex("#ff8a10"), hex("#fff1a8"), klemm(n * 1.1 + g * 0.35 - 0.2));
    }),
    merkur: gestein("#a8a29c", "#5c5853", 11, 160),
    venus: zeichne((x, y, z) => {
      const w = fbm(x * 2, y * 2, z * 2, 3);
      const n = fbm(x * 2 + w * 2, y * 7, z * 2 + w * 2, 5);
      return misch(hex("#c89a52"), hex("#f6e3b0"), klemm((n - 0.25) * 1.8));
    }),
    erde: zeichne((x, y, z, lat) => {
      const n = fbm(x * 1.8 + 7, y * 1.8, z * 1.8, 6);
      const absLat = Math.abs(lat);
      let c;
      if (n > 0.52) {
        const trocken = fbm(x * 4, y * 4 + 3, z * 4, 3) + (absLat < 35 * D && absLat > 12 * D ? 0.25 : 0);
        c = misch(hex("#2f6b2a"), hex("#a8925a"), klemm((trocken - 0.45) * 2.5));
        c = misch(c, hex("#6b5a3e"), klemm((n - 0.62) * 4));
      } else {
        c = misch(hex("#0a2350"), hex("#1f63a8"), klemm((n - 0.3) * 4.5));
      }
      if (absLat > (70 - 8 * fbm(x * 5, y * 5, z * 5, 2)) * D) c = hex("#eef4f8");
      const wolke = fbm(x * 3 + 20, y * 5, z * 3, 5);
      return misch(c, [255, 255, 255], klemm((wolke - 0.55) * 2.6) * 0.85);
    }),
    mars: zeichne((x, y, z, lat) => {
      const n = fbm(x * 3 + 4, y * 3, z * 3, 5), dunkel = fbm(x * 2, y * 2 + 9, z * 2, 4);
      let c = misch(hex("#9e4626"), hex("#de8c58"), klemm((n - 0.3) * 2));
      c = misch(c, hex("#5a2a18"), klemm((dunkel - 0.55) * 4) * 0.7);
      if (Math.abs(lat) > (80 - 5 * n) * D) c = hex("#f2ece6");
      return c;
    }),
    jupiter: gasriese(["#b89878", "#d8c2a2", "#a5734e", "#eee0c6", "#c08a5c", "#f2e6d0", "#b07850",
      "#efe1c8", "#a77352", "#e6d3b4", "#c8ab8a", "#b39a80"], 3, 0.035,
      [{ lat: -22 * D, lon: 1.0, breite: 0.2, hoehe: 0.07, farbe: "#b8502e", staerke: 0.9 }]),
    saturn: gasriese(["#cdbb94", "#e2cf9e", "#d4b47a", "#efe0b4", "#c9a76c", "#ead7a6", "#d6bb86",
      "#e8d6aa", "#c7b08a"], 5, 0.02),
    uranus: gasriese(["#8fcbd3", "#a3dde2", "#9ad6dc", "#acdfe4", "#9fd8de", "#b6e6ea"], 9, 0.01),
    neptun: gasriese(["#2f4aa8", "#3f62cc", "#3556b8", "#4a70d8", "#3858bf", "#2d47a0"], 13, 0.03,
      [{ lat: -20 * D, lon: 3.5, breite: 0.16, hoehe: 0.06, farbe: "#1c2a6a", staerke: 0.8 }]),
    pluto: gestein("#d9c0a2", "#6b4a38", 17, 40, (c, x, y, z) => {
      // Tombaugh Regio: helle Herzform, hier als zwei überlappende Flecken
      const herz = (lo, la, r) => {
        const v = [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)];
        return klemm(1 - Math.acos(klemm(v[0] * x + v[1] * y + v[2] * z, -1, 1)) / r);
      };
      const h = Math.max(herz(3.0, 0.3, 0.45), herz(3.5, 0.15, 0.35));
      return misch(c, hex("#f4ece0"), glatt(h) * 0.95);
    }),
    mond: gestein("#c4c2bc", "#77746e", 23, 220, (c, x, y, z) => {
      const mare = fbm(x * 1.6 + 2, y * 1.6, z * 1.6, 4);
      return misch(c, hex("#55534f"), klemm((mare - 0.55) * 5) * 0.8);
    }),
  };
}

// Saturnringe als radialer Verlauf; u = 0 innen, u = 1 außen (1,11 bis 2,27 Saturnradien)
export const RING_INNEN = 1.11, RING_AUSSEN = 2.27;

export function ringTextur() {
  const n = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = n; canvas.height = 1;
  const ctx = canvas.getContext("2d");
  const bild = ctx.createImageData(n, 1);
  for (let i = 0; i < n; i++) {
    const r = RING_INNEN + (i / (n - 1)) * (RING_AUSSEN - RING_INNEN);
    let a;
    if (r < 1.24) a = 0.05;           // D-Ring
    else if (r < 1.53) a = 0.3;       // C-Ring
    else if (r < 1.95) a = 0.9;       // B-Ring
    else if (r < 2.03) a = 0.06;      // Cassinische Teilung
    else a = 0.65;                    // A-Ring
    if (Math.abs(r - 2.214) < 0.006) a = 0.05; // Encke-Teilung
    a *= 0.8 + 0.4 * rauschen(i * 0.15, 0, 0);
    const hell = 0.85 + 0.15 * rauschen(i * 0.05, 4, 0);
    const o = i * 4;
    bild.data[o] = 222 * hell; bild.data[o + 1] = 205 * hell; bild.data[o + 2] = 166 * hell;
    bild.data[o + 3] = klemm(a) * 255;
  }
  ctx.putImageData(bild, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Weicher Schein um die Sonne
export function scheinTextur() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,230,150,1)");
  g.addColorStop(0.2, "rgba(255,190,80,0.55)");
  g.addColorStop(0.5, "rgba(255,140,40,0.12)");
  g.addColorStop(1, "rgba(255,120,20,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─── Asteroiden ───

export const asteroidTextur = (hell, dunkel, seed) => gestein(hell, dunkel, seed, 90);

// Unregelmäßige Gestalt: Kugel, auf die Abmessungen gestreckt, mit Rauschen verbeult. Optional eine Taille
// (Erdnuss wie Eros) oder ein Äquatorwulst (Kreisel wie Ryugu und Bennu). Größte Ausdehnung = 1.
export function asteroidGeometrie(d, seed) {
  const g = new THREE.SphereGeometry(1, 48, 24);
  const pos = g.attributes.position;
  const max = Math.max(...d.form);
  const [sx, sy, sz] = d.form.map(v => v / max);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let f = 1 + d.rauh * (fbm(x * 1.8 + seed, y * 1.8, z * 1.8, 4) - 0.5) * 2;
    if (d.taille) f *= 1 - d.taille * Math.exp(-(x * x) / 0.08); // Einschnürung in der Mitte der Längsachse
    if (d.kreisel) f *= 1 - d.kreisel * Math.abs(y) * (1 - Math.abs(y)) * 2;          // spitzer Äquator
    pos.setXYZ(i, x * sx * f, y * sy * f, z * sz * f);
  }
  g.computeVertexNormals();
  return g;
}
