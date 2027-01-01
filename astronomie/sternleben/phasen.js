// Lebensabschnitte: Name, Anteil am Zeitregler und Text, je nach Anfangsmasse m des Sterns (in Sonnenmassen)
export const WD_BIS = 8;        // bis hier endet der Stern als Weißer Zwerg
export const NS_BIS = 20;       // bis hier als Neutronenstern, darüber als Schwarzes Loch
export const SCHEMA = 8;        // Phase in modelle.json: ergänzt, nicht von MIST gerechnet

// Phase aus modelle.json → Abschnitt
export function abschnittVon(phase, m) {
  if (phase === -1) return "entstehung";
  if (phase === 0 || (phase === 2 && m < 0.6)) return "haupt";
  return { 2: "riese", 3: "helium", 4: "agb", 5: "agb", 6: "nebel", 7: "zwerg", 8: "zwerg", 9: "wolf" }[phase];
}

export const ABSCHNITTE = {
  entstehung: {
    anteil: 8, name: () => "Entstehung",
    text: () => "Die Gaskugel zieht sich unter ihrer eigenen Schwerkraft zusammen und wird dabei im Inneren immer heißer. Noch leuchtet sie vor allem durch die Energie, die beim Schrumpfen frei wird.",
  },
  haupt: {
    anteil: 30, name: () => "Hauptreihe",
    text: m => m < 0.6
      ? "Im Kern wird Wasserstoff zu Helium. Rote Zwerge gehen so sparsam damit um, dass noch keiner von ihnen das Ende der Hauptreihe erreicht hat. Dafür ist das Universum mit 13,8 Milliarden Jahren zu jung."
      : m < 1.2
        ? "Im Kern wird Wasserstoff zu Helium. Der Stern leuchtet lange ruhig vor sich hin und wird dabei langsam heller."
        : m < 9
          ? "Im Kern wird Wasserstoff zu Helium. Der Stern leuchtet viel heller als die Sonne und verbraucht seinen größeren Vorrat deshalb schneller."
          : "Im Kern wird Wasserstoff zu Helium. Der Stern leuchtet tausende bis über hunderttausend Mal so hell wie die Sonne und hat seinen Vorrat nach einigen Millionen, höchstens einigen zehn Millionen Jahren verbraucht.",
  },
  riese: {
    anteil: 15, name: m => m < 9 ? "Roter Riese" : "Aufblähen",
    text: m => m < 9
      ? "Der Wasserstoff im Kern ist verbraucht. Er brennt in einer Schale um den Kern weiter, und die Hülle bläht sich auf. Außen wird der Stern dabei kühler und röter."
      : "Der Wasserstoff im Kern ist verbraucht, die Hülle dehnt sich aus. Im Diagramm läuft der Stern in kurzer Zeit nach rechts. Seine Leuchtkraft ändert sich dabei kaum.",
  },
  helium: {
    anteil: 14, name: () => "Heliumbrennen",
    text: m => m < 2
      ? "Im Kern zündet das Helium schlagartig, der Helium-Blitz. Danach schrumpft der Stern und verschmilzt ruhig Helium zu Kohlenstoff und Sauerstoff."
      : m < 9
        ? "Im Kern wird Helium zu Kohlenstoff und Sauerstoff. Viele Sterne dieser Masse werden dabei noch einmal heißer und laufen im Diagramm eine Schleife nach links."
        : "Im Kern wird Helium zu Kohlenstoff und Sauerstoff. Ein starker Sternwind trägt inzwischen viel Masse davon.",
  },
  agb: {
    anteil: 12, name: m => m < 9 ? "Zweite Riesenphase" : "Späte Brennphasen",
    text: m => m < 9
      ? "Auch das Helium im Kern ist verbraucht. Der Stern bläht sich ein zweites Mal auf, pulsiert und verliert seine Hülle an den Weltraum. Fachlich heißt das asymptotischer Riesenast."
      : "Jetzt werden nacheinander immer schwerere Elemente verbrannt, zuletzt Silizium zu Eisen. Das dauert zusammen nur noch Jahrhunderte bis Jahrtausende. Von außen ist davon fast nichts zu sehen.",
  },
  wolf: {
    anteil: 12, name: () => "Wolf-Rayet-Stern",
    text: () => "Der Sternwind hat die Wasserstoffhülle weggeblasen. Übrig ist der nackte, extrem heiße Kern. Solche Sterne heißen Wolf-Rayet-Sterne.",
  },
  nebel: {
    anteil: 8, name: () => "Hülle fort",
    text: () => "Die Hülle ist fast ganz fort, der heiße Kern liegt frei. Seine Strahlung kann das abgestoßene Gas als Planetarischen Nebel zum Leuchten bringen. Im Diagramm rast der Stern nach links.",
  },
  zwerg: {
    anteil: 18, name: () => "Weißer Zwerg",
    text: m => (m < 0.6
      ? "So endet der Stern voraussichtlich, gesehen hat das noch niemand. Er wird zu einem Weißen Zwerg aus Helium und kühlt aus."
      : "Es wird nichts mehr verschmolzen. Der Rest des Sterns ist etwa so groß wie die Erde und kühlt über Milliarden Jahre aus.")
      + " Die gestrichelte Linie ist vereinfacht gerechnet.",
  },
  ende: {
    anteil: 14, name: m => m <= NS_BIS ? "Neutronenstern" : "Schwarzes Loch",
    text: m => m <= NS_BIS
      ? "Der Eisenkern bricht in weniger als einer Sekunde zusammen, der Stern explodiert als Supernova. Zurück bleibt ein Neutronenstern, so schwer wie die Sonne und mehr, aber nur so groß wie eine Stadt. Im Diagramm läge er weit links außerhalb."
      : "Der Kern bricht zusammen, und nichts hält ihn mehr auf: Er wird zum Schwarzen Loch. Manchmal gibt es dabei eine Supernova, manchmal verschwindet der Stern wohl fast ohne Explosion. Im Diagramm hat ein Schwarzes Loch keinen Platz, denn es leuchtet nicht.",
  },
};
