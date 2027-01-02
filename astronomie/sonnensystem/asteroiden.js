// Die bekanntesten Asteroiden. Durchmesser, Abmessungen und Rotation aus der JPL Small-Body Database.
// form: Abmessungen in km (Länge, Höhe entlang der Achse, Breite) für die Gestalt, rauh: Stärke der Unebenheiten.
// pol: Rektaszension/Deklination des Pols nach Raumsonden- oder Radarmessungen, sonst null (Ekliptikpol).
// Bei Itokawa, Ryugu und Bennu zeigt der Pol nach Süden, sie drehen sich rückläufig.

export const ASTEROIDEN = [
  {
    id: "ceres", name: "Ceres", art: "Zwergplanet im Hauptgürtel", farbe: "#c9c3b8",
    durchmesser: 939.4, form: [964, 892, 964], rauh: 0.01, rotation: 9.07417, pol: [291.42, 66.76],
    hell: "#8f8a82", dunkel: "#4e4b47",
    text: "Das größte Objekt im Asteroidengürtel, seit 2006 ein Zwergplanet. Die Raumsonde Dawn umkreiste "
      + "Ceres von 2015 bis 2018 und fand im Krater Occator helle Salzablagerungen.",
  },
  {
    id: "vesta", name: "Vesta", art: "Asteroid im Hauptgürtel", farbe: "#d8cfbf",
    durchmesser: 522.77, form: [569, 453, 554], rauh: 0.06, rotation: 5.34213, pol: [309.03, 42.23],
    hell: "#b8b0a2", dunkel: "#6c655b",
    text: "Der hellste Asteroid, unter guten Bedingungen mit bloßem Auge sichtbar. Dawn kreiste 2011 und 2012 "
      + "um Vesta. Am Südpol liegt das Einschlagbecken Rheasilvia mit einem gut 20 km hohen Zentralberg.",
  },
  {
    id: "pallas", name: "Pallas", art: "Asteroid im Hauptgürtel", farbe: "#bfc4c8",
    durchmesser: 513, form: [568, 448, 532], rauh: 0.07, rotation: 7.81322, pol: null,
    hell: "#9a9ea2", dunkel: "#55585b",
    text: "1802 als zweiter Asteroid entdeckt. Seine Bahn ist um fast 35° gegen die Ekliptik geneigt, für den "
      + "Hauptgürtel ungewöhnlich steil.",
  },
  {
    id: "hygiea", name: "Hygiea", art: "Asteroid im Hauptgürtel", farbe: "#a9a49c",
    durchmesser: 407.12, form: [1, 0.95, 1], rauh: 0.02, rotation: 13.828, pol: null,
    hell: "#77736d", dunkel: "#3f3d3a",
    text: "Der viertgrößte Asteroid. Aufnahmen des Very Large Telescope zeigten 2019 eine fast runde Form, "
      + "damit kommt er als Zwergplanet in Frage.",
  },
  {
    id: "juno", name: "Juno", art: "Asteroid im Hauptgürtel", farbe: "#d6c6ae",
    durchmesser: 246.6, form: [1, 0.78, 0.86], rauh: 0.1, rotation: 7.21, pol: null,
    hell: "#ab9e8a", dunkel: "#665d50",
    text: "1804 als dritter Asteroid entdeckt. Er gehört zu den Gesteinsasteroiden vom S-Typ und ist einer der "
      + "größten von ihnen.",
  },
  {
    id: "psyche", name: "Psyche", art: "Asteroid im Hauptgürtel", farbe: "#c0c6cf",
    durchmesser: 222, form: [278, 171, 238], rauh: 0.08, rotation: 4.196, pol: null,
    hell: "#a3a7ad", dunkel: "#5f6268",
    text: "Er könnte zu einem großen Teil aus Metall bestehen, vielleicht der freigelegte Kern eines frühen "
      + "Protoplaneten. Die NASA-Sonde Psyche ist seit Oktober 2023 unterwegs und soll 2029 ankommen.",
  },
  {
    id: "eros", name: "Eros", art: "Erdnaher Asteroid", farbe: "#d9b48c",
    durchmesser: 16.84, form: [34.4, 11.2, 11.2], rauh: 0.14, taille: 0.35, rotation: 5.27, pol: [11.35, 17.22],
    hell: "#b0916f", dunkel: "#6a5640",
    text: "Ein erdnaher Asteroid in Form einer Erdnuss. NEAR Shoemaker umkreiste ihn ein Jahr lang und landete "
      + "im Februar 2001 als erste Sonde auf einem Asteroiden.",
  },
  {
    id: "itokawa", name: "Itokawa", art: "Erdnaher Asteroid", farbe: "#c8b89c",
    durchmesser: 0.33, form: [535, 209, 294], rauh: 0.12, taille: 0.3, rotation: 12.132, pol: [90.53, -66.3],
    hell: "#a69984", dunkel: "#5e564a",
    text: "Ein lockerer Schutthaufen von gut 500 m Länge. Die japanische Sonde Hayabusa brachte 2010 zum "
      + "ersten Mal Staub von einem Asteroiden zur Erde.",
  },
  {
    id: "ryugu", name: "Ryugu", art: "Erdnaher Asteroid", farbe: "#9c948a",
    durchmesser: 0.896, form: [1004, 876, 1004], rauh: 0.05, kreisel: 0.3, rotation: 7.63262, pol: [96.4, -66.4],
    hell: "#67625c", dunkel: "#383532",
    text: "Ein dunkler, kohlenstoffreicher Asteroid mit der Form eines Kreisels. Hayabusa2 sammelte 2019 "
      + "Proben und brachte sie im Dezember 2020 zur Erde.",
  },
  {
    id: "bennu", name: "Bennu", art: "Erdnaher Asteroid", farbe: "#a8a095",
    durchmesser: 0.48444, form: [505, 457, 492], rauh: 0.05, kreisel: 0.28, rotation: 4.296061, pol: [85.65, -60.17],
    hell: "#6c6760", dunkel: "#3a3734",
    text: "OSIRIS-REx nahm 2020 Material von Bennu auf und brachte es im September 2023 zur Erde. Er gehört zu "
      + "den Asteroiden mit dem höchsten bekannten Einschlagrisiko, bis zum Jahr 2300 zusammen etwa 1 zu 1750.",
  },
  {
    id: "apophis", name: "Apophis", art: "Erdnaher Asteroid", farbe: "#e0a070",
    durchmesser: 0.34, form: [1.6, 0.9, 1], rauh: 0.12, taille: 0.15, rotation: 30.56, pol: null,
    hell: "#9e9184", dunkel: "#5a524a",
    text: "Am 13. April 2029 zieht er rund 32.000 km über der Erdoberfläche vorbei, näher als die "
      + "geostationären Satelliten, und ist dann mit bloßem Auge zu sehen. Die Begegnung verändert seine Bahn "
      + "deutlich. Ein Einschlag ist für mindestens 100 Jahre ausgeschlossen.",
  },
];
