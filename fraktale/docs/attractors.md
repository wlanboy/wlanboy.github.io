# Seltsame Attraktoren

Seite [attractors.html](../attractors.html) · Code [attractors.js](../attractors.js), [common.js](../common.js)

Ein einzelner Punkt wird millionenfach iteriert. Jeder Treffer zählt in einem Pixelraster hoch, die Zähler werden logarithmisch eingefärbt. So entsteht ein Dichtebild des Attraktors.

## Attraktoren

- **Clifford**: x' = sin(a·y) + c·cos(a·x), y' = sin(b·x) + d·cos(b·y)
- **De Jong**: x' = sin(a·y) − cos(b·x), y' = sin(c·x) − cos(d·y)
- **Rössler**: kontinuierliches System mit den Parametern a, b, c, integriert mit Runge-Kutta 4. Ordnung (Schritt 0,03) und projiziert auf die x-y-Ebene.

## Details

- Das Sichtfenster wird beim Start aus einer Stichprobe der Bahn bestimmt und quadratisch mit etwas Rand gewählt.
- Pro Frame kommen 150000 Punkte (Rössler 30000) dazu, bei 30 Millionen Punkten hört die Berechnung auf.

## Bedienung

- **Attraktor**, **Vorlage** und **Farbe** (Feuer, Eis, Neon) als Auswahllisten.
- Die Schieberegler ändern die Parameter. Jede Änderung startet das Bild neu.
- **Zufall** würfelt Parameter. Viele Kombinationen ergeben nur Punkte oder Kreise, einfach noch einmal würfeln.
- **Pause** und **Reset**.
