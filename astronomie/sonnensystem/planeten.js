// Physikalische Daten und Kurztexte. Pol: Rektaszension/Deklination des Nordpols (IAU, J2000) in Grad.
// rotation: siderische Rotation in Stunden, negativ = rückläufig. umlauf: siderische Umlaufzeit in Tagen.

export const SONNE = {
  id: "sonne", name: "Sonne", farbe: "#ffcc55",
  durchmesser: 1392700, rotation: 609.12, pol: [286.13, 63.87],
  text: "Ein Stern der Spektralklasse G2 mit 99,86 % der Masse des Sonnensystems. Im Kern fusioniert sie "
    + "jede Sekunde rund 600 Millionen Tonnen Wasserstoff zu Helium.",
};

export const PLANETEN = [
  {
    id: "merkur", name: "Merkur", farbe: "#b5ada5", durchmesser: 4879, umlauf: 87.969, rotation: 1407.6,
    pol: [281.01, 61.41],
    text: "Der kleinste Planet und der sonnennächste. Ohne nennenswerte Atmosphäre schwankt die Temperatur "
      + "zwischen etwa −180 °C in der Nacht und 430 °C am Tag.",
  },
  {
    id: "venus", name: "Venus", farbe: "#e8c77e", durchmesser: 12104, umlauf: 224.701, rotation: -5832.5,
    pol: [272.76, 67.16],
    text: "Fast so groß wie die Erde, aber unter einer dichten CO₂-Atmosphäre mit rund 465 °C am Boden. Sie "
      + "dreht sich rückwärts, ein Venustag dauert länger als ein Venusjahr.",
  },
  {
    id: "erde", name: "Erde", farbe: "#4f8fe0", durchmesser: 12742, umlauf: 365.256, rotation: 23.934,
    pol: [0, 90],
    text: "Der einzige bekannte Planet mit flüssigem Wasser an der Oberfläche und mit Leben. Die Achsneigung "
      + "von 23,4° sorgt für die Jahreszeiten. Die Bahn gilt hier für den Schwerpunkt von Erde und Mond.",
  },
  {
    id: "mars", name: "Mars", farbe: "#d9673a", durchmesser: 6779, umlauf: 686.98, rotation: 24.623,
    pol: [317.68, 52.89],
    text: "Eisenoxid im Staub färbt ihn rot. Mit dem Olympus Mons trägt er den höchsten bekannten Vulkan im "
      + "Sonnensystem, an den Polen liegen Kappen aus Wasser- und Trockeneis.",
  },
  {
    id: "jupiter", name: "Jupiter", farbe: "#d8b48a", durchmesser: 139820, umlauf: 4332.59, rotation: 9.925,
    pol: [268.06, 64.5],
    text: "Der größte Planet, ein Gasriese aus Wasserstoff und Helium. Der Große Rote Fleck ist ein Sturm, "
      + "der seit mindestens 190 Jahren beobachtet wird.",
  },
  {
    id: "saturn", name: "Saturn", farbe: "#e6d09a", durchmesser: 116460, umlauf: 10759.22, rotation: 10.656,
    pol: [40.59, 83.54],
    text: "Die Ringe bestehen aus Eisbrocken von Staubkorn- bis Hausgröße und sind meist nur einige Dutzend "
      + "Meter dick. Seine mittlere Dichte liegt unter der von Wasser.",
  },
  {
    id: "uranus", name: "Uranus", farbe: "#9fdbe0", durchmesser: 50724, umlauf: 30688.5, rotation: -17.24,
    pol: [257.31, -15.18],
    text: "Ein Eisriese mit einer um 98° geneigten Achse, er liegt also fast auf der Seite. Dadurch steht "
      + "jeder Pol etwa 42 Jahre lang in der Sonne und danach ebenso lange im Dunkeln.",
  },
  {
    id: "neptun", name: "Neptun", farbe: "#4a6fe0", durchmesser: 49244, umlauf: 60182, rotation: 16.11,
    pol: [299.36, 43.46],
    text: "Der äußerste Planet wurde 1846 zuerst berechnet und dann gefunden. Auf ihm wurden die schnellsten "
      + "Winde im Sonnensystem gemessen, mit über 2000 km/h.",
  },
  {
    id: "pluto", name: "Pluto", farbe: "#d6b99a", durchmesser: 2377, umlauf: 90560, rotation: 153.29,
    pol: [132.99, -6.16],
    text: "Seit 2006 ein Zwergplanet. Seine Bahn ist stark geneigt und so exzentrisch, dass er zeitweise "
      + "näher an der Sonne steht als Neptun. Die helle Herzform ist eine Ebene aus Stickstoffeis.",
  },
];

export const MOND = {
  id: "mond", name: "Mond", farbe: "#c8c8c8", durchmesser: 3474.8, umlauf: 27.322, rotation: 655.73,
  pol: [270, 66.54],
  text: "Er zeigt der Erde wegen der gebundenen Rotation immer dieselbe Seite. Er entfernt sich jedes Jahr "
    + "um etwa 3,8 cm von ihr.",
};
