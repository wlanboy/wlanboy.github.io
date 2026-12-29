// Modell der Milchstraße. Einheit kpc, galaktozentrisch: x von der Sonne zum Zentrum, y in Richtung der
// galaktischen Rotation, z zum galaktischen Nordpol. Die Sonne steht bei (−R0, 0, Z_SONNE).

export const R0 = 8.15;          // Abstand Sonne–Zentrum, Reid et al. 2019
export const Z_SONNE = 0.0208;   // Höhe der Sonne über der Ebene, Bennett & Bovy 2019
export const V_SONNE = 236;      // Umlaufgeschwindigkeit der Sonne in km/s (Θ0), Reid et al. 2019
export const LJ_PRO_KPC = 3261.56;

// Spiralarme nach M. J. Reid et al. 2019, ApJ 885, 131, Tabelle 2: log-periodische Spiralen mit Knick,
// ln(R / R_knick) = −(β − β_knick) · tan ψ, β = galaktozentrischer Azimut, 0 Richtung Sonne,
// wachsend in Drehrichtung. ψ< gilt für β ≤ β_knick, ψ> darüber. Breite: Gaußsches 1σ bei R_knick,
// nach außen um 42 pc je kpc breiter. gemessen: Azimutbereich der Parallaxenmessungen.
export const ARME = [
  {
    id: "dreikpc", name: "3-kpc-Arm", farbe: "#ffcf9a", knick: 15, rKnick: 3.52, psiVor: -4.2, psiNach: -4.2,
    breite: 0.18, gemessen: [15, 18], verlaengern: [40, 40], labelBeta: -10,
    text: "Ein kurzer Arm dicht am Ende des Balkens. Er bewegt sich mit über 50 km/s vom Zentrum weg und gehört "
      + "vermutlich eher zum Balken als zu den eigentlichen Spiralarmen.",
  },
  {
    id: "norma", name: "Norma-Arm", farbe: "#ffd9a8", knick: 18, rKnick: 4.46, psiVor: -1.0, psiNach: 19.5,
    breite: 0.14, gemessen: [5, 54], verlaengern: [150, 20], labelBeta: 40,
    text: "Beginnt nahe dem Balkenende. Nach Reid et al. läuft er vermutlich hinter dem Zentrum herum und wird "
      + "auf der anderen Seite zum Äußeren Arm.",
  },
  {
    id: "sctcen", name: "Scutum-Centaurus-Arm", farbe: "#bcd3ff", knick: 23, rKnick: 4.91, psiVor: 14.1, psiNach: 12.1,
    breite: 0.23, gemessen: [0, 104], verlaengern: [200, 90], labelBeta: -40, haupt: true,
    text: "Einer der beiden großen Arme der Milchstraße, reich an alten und jungen Sternen. Er beginnt am "
      + "Ende des Balkens.",
  },
  {
    id: "sgrcar", name: "Sagittarius-Carina-Arm", farbe: "#c8d8ff", knick: 24, rKnick: 6.04, psiVor: 17.1, psiNach: 1.0,
    breite: 0.27, gemessen: [2, 97], verlaengern: [160, 120], labelBeta: 60,
    text: "Der nächste Arm innerhalb der Sonnenbahn, rund 4.000 Lichtjahre von uns entfernt in Richtung "
      + "Zentrum. Hier liegen bekannte Sternentstehungsgebiete wie der Adlernebel und der Lagunennebel.",
  },
  {
    id: "lokal", name: "Lokaler Arm (Orion-Arm)", farbe: "#d6e2ff", knick: 9, rKnick: 8.26, psiVor: 11.4, psiNach: 11.4,
    breite: 0.31, gemessen: [-8, 34], verlaengern: [40, 40], labelBeta: 20,
    text: "Der Arm, in dem die Sonne liegt. Früher galt er als kurzer Sporn zwischen den großen Armen. Die "
      + "Parallaxenmessungen zeigen ein eigenes Armsegment von mindestens 20.000 Lichtjahren Länge. "
      + "Der Orionnebel liegt in diesem Arm.",
  },
  {
    id: "perseus", name: "Perseus-Arm", farbe: "#bcd3ff", knick: 40, rKnick: 8.87, psiVor: 10.3, psiNach: 8.7,
    breite: 0.35, gemessen: [-23, 115], verlaengern: [120, 180], labelBeta: -15, haupt: true,
    text: "Der zweite große Arm, der nächste außerhalb der Sonnenbahn, rund 6.000 Lichtjahre entfernt. "
      + "Sternhaufen wie h und χ Persei liegen in ihm.",
  },
  {
    id: "aussen", name: "Äußerer Arm", farbe: "#c8d8ff", knick: 18, rKnick: 12.24, psiVor: 3.0, psiNach: 9.4,
    breite: 0.65, gemessen: [-16, 71], verlaengern: [120, 120], labelBeta: 40,
    text: "Der äußerste bekannte Arm, gut 40.000 Lichtjahre vom Zentrum entfernt. Vermutlich die Fortsetzung "
      + "des Norma-Arms auf der anderen Seite der Galaxis.",
  },
];

const DEG = Math.PI / 180;

// Radius eines Arms beim Azimut β (Grad)
export function armRadius(arm, beta) {
  const psi = beta <= arm.knick ? arm.psiVor : arm.psiNach;
  return arm.rKnick * Math.exp(-(beta - arm.knick) * DEG * Math.tan(psi * DEG));
}
export const armBreite = (arm, r) => arm.breite + 0.042 * (r - arm.rKnick);

// Galaktozentrische Position aus Radius und Azimut
export const ausPolar = (r, beta) => [-r * Math.cos(beta * DEG), r * Math.sin(beta * DEG)];

// Balken nach Wegg, Gerhard & Portail 2015: Halblänge 5,0 kpc, um 28° gegen die Linie Sonne–Zentrum
// gedreht, das nähere Ende auf der Seite positiver galaktischer Länge
export const BALKEN = { halblaenge: 5.0, winkel: 28, breite: 1.4, hoehe: 0.5 };

export const TEXTE = {
  sonne: {
    name: "Sonne", art: "Stern im Lokalen Arm",
    text: "Die Sonne steht rund 26.600 Lichtjahre vom Zentrum entfernt, etwa 68 Lichtjahre über der Mittelebene, "
      + "im Lokalen Arm zwischen Sagittarius-Carina- und Perseus-Arm. Sie umrundet das Zentrum mit 236 km/s "
      + "und braucht für einen Umlauf etwa 210 Millionen Jahre. Die Sternumgebung bis 50 Lichtjahre wäre hier "
      + "kleiner als ein Bildpunkt.",
  },
  zentrum: {
    name: "Sagittarius A*", art: "Schwarzes Loch im galaktischen Zentrum",
    text: "Im Zentrum sitzt ein Schwarzes Loch mit rund 4 Millionen Sonnenmassen. Seine Masse ist aus den Bahnen "
      + "der Sterne bekannt, die es umkreisen. 2022 veröffentlichte das Event Horizon Telescope ein Bild seines "
      + "Schattens. Von der Erde aus liegt es im Sternbild Schütze, hinter dichten Staubwolken.",
  },
  balken: {
    name: "Balken", art: "Zentrale Struktur",
    text: "Die Milchstraße ist eine Balkenspiralgalaxie. Der lange Balken reicht rund 16.000 Lichtjahre vom "
      + "Zentrum nach jeder Seite und besteht vor allem aus alten Sternen. Von innen nach außen geht er in die "
      + "Spiralarme über.",
  },
  kugelsternhaufen: {
    name: "Kugelsternhaufen",
    text: "Dichte Kugeln aus hunderttausenden bis Millionen sehr alter Sterne, die meisten 10 bis 13 Milliarden "
      + "Jahre alt. Sie verteilen sich kugelförmig im Halo um das Zentrum. 1918 schloss Harlow Shapley aus ihrer "
      + "Verteilung, dass die Sonne nicht im Mittelpunkt der Milchstraße steht.",
  },
};
