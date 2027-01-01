# Mandelbrot

Seite [mandel.html](../mandel.html) · Code [mandel.js](../mandel.js), [common.js](../common.js)

Die Mandelbrot-Menge auf einem Canvas (700 × 500 Pixel). Für jeden Pixel wird geprüft, nach wie vielen Iterationen von z ← z² + c der Betrag von z über die Schranke wächst. Die Iterationszahl bestimmt die Farbe.

## Bedienung

- Klick ins Bild zoomt auf die Klickposition. Der Ausschnitt wird auf 40 % verkleinert.
- **Zurück** geht einen Zoomschritt zurück.
- **Reset** stellt die Startansicht wieder her (Mittelpunkt −0,75 + 0i, Breite 3,5).

Die maximale Iterationszahl beginnt bei 150 (`maxiterbase`).
