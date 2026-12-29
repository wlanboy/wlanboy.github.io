// Oberflächen für Sterne und Exoplaneten. Die Zeichenroutinen kommen aus dem Sonnensystem-Modell.
// Wie die Planeten wirklich aussehen, weiß niemand. Die Farben richten sich nur nach Größe und Temperatur.
import * as THREE from "three";
import { zeichne, gestein, gasriese, fbm, hex, misch, klemm } from "../sonnensystem/texturen.js";

const zuHex = c => "#" + c.map(v => Math.round(klemm(v, 0, 255)).toString(16).padStart(2, "0")).join("");

export function sternTextur(rgb) {
  const hell = misch(rgb, [255, 255, 255], 0.55), dunkel = misch(rgb, [120, 30, 0], 0.35);
  return zeichne((x, y, z) => {
    const n = fbm(x * 8, y * 8, z * 8, 4), g = fbm(x * 30, y * 30, z * 30, 2);
    return misch(dunkel, hell, klemm(n * 1.1 + g * 0.35 - 0.2));
  });
}

export function scheinTextur(rgb) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  const [r, gr, b] = misch(rgb, [255, 255, 255], 0.3).map(Math.round);
  g.addColorStop(0, `rgba(${r},${gr},${b},1)`);
  g.addColorStop(0.2, `rgba(${r},${gr},${b},0.5)`);
  g.addColorStop(0.5, `rgba(${r},${gr},${b},0.1)`);
  g.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Farbbänder um eine Grundfarbe, leicht unregelmäßig in Helligkeit und Ton
function baender(basis, anzahl, streuung, seed) {
  const b = hex(basis), liste = [];
  for (let i = 0; i < anzahl; i++) {
    const h = 1 + (fbm(i * 0.9, seed, 0.5, 2) - 0.5) * 2 * streuung;
    const ton = (fbm(i * 1.3, seed, 7.1, 2) - 0.5) * 40 * streuung;
    liste.push(zuHex([b[0] * h + ton, b[1] * h, b[2] * h - ton]));
  }
  return liste;
}

// Grundfarben je Planetentyp: [hell, dunkel] für Gestein, Bandfarbe für Gasplaneten
const GESTEIN = {
  heiss: ["#c09078", "#5e3c30"], gemaessigt: ["#a99a86", "#4f463d"], kalt: ["#dde5ea", "#7c8d99"],
};
const GAS = {
  minineptun: { glut: "#d8c09a", heiss: "#d2c4a8", gemaessigt: "#a9bccd", kalt: "#9fc4d6" },
  neptun: { glut: "#c8a880", heiss: "#b9b4a0", gemaessigt: "#6f93cc", kalt: "#4d72cf" },
  gasriese: { glut: "#7a4a36", heiss: "#b88a64", gemaessigt: "#d2b48e", kalt: "#ccb490" },
};

// Liefert die Textur (map) und bei glühenden Gesteinsplaneten zusätzlich eine Leuchttextur (emissiveMap)
export function planetTextur(typ, seed) {
  const { groesse, temp } = typ;
  if (groesse === "erdgroß" || groesse === "supererde") {
    if (temp === "glut") {
      // Lavaozean: dunkle Kruste, glühende Risse
      const riss = (x, y, z) => klemm(1 - Math.abs(fbm(x * 5, y * 5 + seed, z * 5, 4) - 0.5) * 12) ** 2;
      const kruste = (x, y, z) => misch(hex("#191312"), hex("#4b3832"), fbm(x * 4 + seed, y * 4, z * 4, 5));
      return {
        map: zeichne((x, y, z) => misch(kruste(x, y, z), hex("#ff7a22"), riss(x, y, z))),
        emissiveMap: zeichne((x, y, z) => misch([0, 0, 0], hex("#ff6a18"), riss(x, y, z))),
        farbe: "#ff8a4a",
      };
    }
    const [hell, dunkel] = GESTEIN[temp];
    return { map: gestein(hell, dunkel, seed, groesse === "erdgroß" ? 120 : 70), farbe: hell };
  }
  const basis = GAS[groesse][temp];
  const anzahl = groesse === "gasriese" ? 12 : 7;
  const streuung = groesse === "gasriese" ? 0.22 : 0.1;
  return {
    map: gasriese(baender(basis, anzahl, streuung, seed), seed, groesse === "gasriese" ? 0.035 : 0.015),
    farbe: zuHex(misch(hex(basis), [255, 255, 255], 0.25)),
  };
}
