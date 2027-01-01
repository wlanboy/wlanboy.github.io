# Fourier-Epizykel

Seite [fourier.html](../fourier.html) · Code [fourier.js](../fourier.js), [common.js](../common.js)

Eine geschlossene Kurve wird in rotierende Kreise zerlegt. Die Kreise sitzen aneinander, jeder dreht sich mit einer festen Frequenz. Die Spitze des letzten Kreises fährt die Kurve nach.

## Details

- Die Kurve wird nach Bogenlänge auf 512 Punkte umgerechnet und um ihren Schwerpunkt verschoben.
- Eine diskrete Fourier-Transformation liefert pro Frequenz Radius und Startphase. Die Kreise sind nach Radius sortiert, der größte kommt zuerst.
- Die Spur zeigt genau einen Umlauf.

## Bedienung

- **Zeichnen**: Mit Maus oder Finger eine Kurve ins Bild malen. Beim Loslassen wird sie zerlegt.
- **Vorlage**: Herz, Stern oder Rose.
- **Kreise**: Anzahl der verwendeten Kreise, 1 bis 400. Wenige Kreise ergeben eine glatte Näherung, beim Stern sieht man das Überschwingen an den Ecken.
- **Tempo**: Umlaufgeschwindigkeit.
- **Pause** hält die Animation an. **Reset** lädt die gewählte Vorlage neu.
