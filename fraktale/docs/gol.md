# Game of Life

Seite [gol.html](../gol.html) · Code [gol.js](../gol.js), [gol.css](../gol.css)

Conways Zellularautomat auf einem Raster aus 60 × 60 Zellen. Das Raster besteht aus HTML-Elementen, nicht aus einem Canvas.

## Bedienung

- Klick auf eine Zelle schaltet sie lebendig oder tot.
- **Start** startet und pausiert die Simulation. Eine Generation dauert 100 ms.
- **Clear** setzt das Raster zurück.
- **Random** füllt das Raster zufällig.

## Regeln

- Eine lebende Zelle mit zwei oder drei lebenden Nachbarn bleibt am Leben, sonst stirbt sie.
- Eine tote Zelle mit genau drei lebenden Nachbarn wird lebendig.

Parameter wie `rows`, `cols` und `reproductionTime` stehen am Anfang von `gol.js`.
