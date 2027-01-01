// Schwarzschild-Lösung (nicht rotierend) und dünne Akkretionsscheibe nach Shakura & Sunyaev 1973.
// Radien ohne Einheit sind Vielfache des Schwarzschildradius rs.
const G = 6.6743e-11;        // m³/(kg s²)
const C = 299792458;         // m/s
const M_SONNE = 1.98841e30;  // kg
const SIGMA = 5.670374e-8;   // W/(m² K⁴)
const M_PROTON = 1.6726219e-27;
const SIGMA_T = 6.6524587e-29;
export const AE = 1.495978707e11;
export const LICHTJAHR = 9.4607e15;

export const R_ISCO = 3;     // innerste stabile Kreisbahn, Innenrand der Scheibe
export const R_AUSSEN = 14;  // Außenrand der Scheibe im Bild
const EDDINGTON_ANTEIL = 0.1;
const WIRKUNGSGRAD = 0.057;  // freigesetzter Anteil der Ruheenergie bis zur ISCO

export const schwarzschildradius = masse => 2 * G * masse * M_SONNE / C ** 2;

// Umlaufzeit auf der Kreisbahn mit Radius r, gemessen von einer weit entfernten Uhr
export const umlaufzeit = (masse, r) => 2 * Math.PI * Math.sqrt(2 * r ** 3) * schwarzschildradius(masse) / C;

// Höchste Temperatur der Scheibe in Kelvin, erreicht bei 49/36 des Innenradius
export function scheibenTemperatur(masse) {
  const m = masse * M_SONNE;
  const leuchtkraft = EDDINGTON_ANTEIL * 4 * Math.PI * G * m * M_PROTON * C / SIGMA_T;
  const zufluss = leuchtkraft / (WIRKUNGSGRAD * C ** 2);
  const innen = R_ISCO * schwarzschildradius(masse);
  return 0.488 * (3 * G * m * zufluss / (8 * Math.PI * SIGMA * innen ** 3)) ** 0.25;
}

// Winkeldurchmesser des Schattens in Grad für einen ruhenden Beobachter bei r > 1,5
export const schattenWinkel = r =>
  2 * Math.asin(Math.min(1, 1.5 * Math.sqrt(3) * Math.sqrt(1 - 1 / r) / r)) * 180 / Math.PI;

// Gang einer ruhenden Uhr bei r im Vergleich zu einer weit entfernten
export const uhrengang = r => Math.sqrt(1 - 1 / r);

// Unterschied der Schwerkraft zwischen Kopf und Fuß (2 m) in Vielfachen von g
export const gezeiten = (masse, r) =>
  2 * G * masse * M_SONNE * 2 / (r * schwarzschildradius(masse)) ** 3 / 9.81;

export const OBJEKTE = [
  {
    id: "cygnus", name: "Cygnus X-1", masse: 21.2,
    art: "Stellares Schwarzes Loch, rund 7.200 Lichtjahre entfernt",
    text: "Der Rest eines schweren Sterns. Cygnus X-1 zieht Gas von einem blauen Überriesen ab. Die Scheibe wird dabei so heiß, dass sie vor allem Röntgenlicht abgibt.",
  },
  {
    id: "sgra", name: "Sagittarius A*", masse: 4.3e6,
    art: "Zentrum der Milchstraße, rund 27.000 Lichtjahre entfernt",
    text: "Das Schwarze Loch im Zentrum unserer Galaxis. Zurzeit fällt nur sehr wenig Gas hinein. Die helle, dünne Scheibe im Bild zeigt also, wie es bei reichlich Nachschub aussähe.",
  },
  {
    id: "m87", name: "M87*", masse: 6.5e9,
    art: "Zentrum der Galaxie M87, rund 55 Millionen Lichtjahre entfernt",
    text: "2019 war M87* das erste Schwarze Loch, von dem es ein Bild gab. Das Event Horizon Telescope zeigte einen hellen Ring um den Schatten. Auch hier ist die dünne Scheibe ein Modell, das Gas um M87* ist dicker verteilt und leuchtet schwächer.",
  },
  {
    id: "ton618", name: "TON 618", masse: 4.07e10,
    art: "Quasar, sein Licht war über 10 Milliarden Jahre unterwegs",
    text: "Eines der massereichsten bekannten Schwarzen Löcher. Die Masse ist aus der Breite von Spektrallinien geschätzt und entsprechend unsicher. Seine Scheibe ist die kühlste der vier, denn mit der Masse sinkt die Temperatur.",
  },
];
