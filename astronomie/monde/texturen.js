// Oberflächen für Jupiter, Saturn und ihre Monde, erzeugt mit den Werkzeugen aus ../sonnensystem/texturen.js.
// Die Muster sind nur angedeutet, auch die Lage des Großen Roten Flecks stimmt nicht mit der echten überein.
// Ausrichtung der Monde: lon = 90° zeigt zum Planeten, lon = 0° in Flugrichtung.
import { zeichne, fbm, hex, misch, klemm, glatt, gestein, gasriese } from "../sonnensystem/texturen.js";

const DEG = Math.PI / 180;
const eis = (hell, dunkel, seed, koernung = 3) => zeichne((x, y, z) =>
  misch(hex(dunkel), hex(hell), klemm((fbm(x * koernung + seed, y * koernung, z * koernung, 5) - 0.25) * 2)));

export const OBERFLAECHEN = {
  jupiter: () => gasriese(["#b89878", "#d8c2a2", "#a5734e", "#eee0c6", "#c08a5c", "#f2e6d0", "#b07850",
    "#efe1c8", "#a77352", "#e6d3b4", "#c8ab8a", "#b39a80"], 3, 0.035,
  [{ lat: -22 * DEG, lon: 1.0, breite: 0.2, hoehe: 0.07, farbe: "#b8502e", staerke: 0.9 }]),
  saturn: () => gasriese(["#cdbb94", "#e2cf9e", "#d4b47a", "#efe0b4", "#c9a76c", "#ead7a6", "#d6bb86",
    "#e8d6aa", "#c7b08a"], 5, 0.02),
  io: () => zeichne((x, y, z) => {
    const n = fbm(x * 3, y * 3, z * 3, 5), vulkan = fbm(x * 7 + 4, y * 7, z * 7, 3);
    let c = misch(hex("#c9962f"), hex("#f4e58a"), klemm((n - 0.3) * 2.2));
    c = misch(c, hex("#8a3d1a"), klemm((vulkan - 0.66) * 9) * 0.85);
    return misch(c, hex("#b5764a"), glatt(klemm((Math.abs(y) - 0.7) * 3)) * 0.6);
  }),
  europa: () => zeichne((x, y, z) => {
    const n = fbm(x * 2 + 5, y * 2, z * 2, 4);
    // Risse im Eis: schmale Bereiche, in denen das Rauschen einen festen Wert durchläuft
    const riss = Math.min(Math.abs(fbm(x * 2.5, y * 2.5 + 8, z * 2.5, 4) - 0.5), Math.abs(n - 0.45));
    const c = misch(hex("#cbb89c"), hex("#f3ecdf"), klemm((n - 0.3) * 2.4));
    return misch(c, hex("#8e5a3c"), glatt(klemm(1 - riss / 0.014)) * 0.6);
  }),
  ganymed: () => gestein("#b5aca0", "#5f564d", 31, 60),
  kallisto: () => gestein("#857a6d", "#3c352e", 37, 150),
  mimas: () => gestein("#c9c9cb", "#86868a", 41, 70),
  enceladus: () => eis("#ffffff", "#d3e3ec", 43),
  tethys: () => gestein("#dedcd6", "#a3a19b", 47, 60),
  dione: () => gestein("#d2d0cc", "#8a8885", 53, 50),
  rhea: () => gestein("#cfc9c0", "#8d867d", 59, 60),
  titan: () => zeichne((x, y, z) => {
    const n = fbm(x * 1.5, y * 4, z * 1.5, 3);
    return misch(hex("#c98426"), hex("#eab04f"), klemm((n - 0.25) * 1.8));
  }),
  // Die in Flugrichtung liegende Seite ist dunkel wie Kohle, die andere hell wie Eis
  iapetus: () => zeichne((x, y, z) => {
    const rand = (fbm(x * 4, y * 4, z * 4, 4) - 0.5) * 0.5;
    return misch(hex("#d8d2c6"), hex("#37291c"), glatt(klemm((x - 0.25 * Math.abs(y) + rand - 0.05) * 4)));
  }),
};
