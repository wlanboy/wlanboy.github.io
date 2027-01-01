# Langton's Ant

Seite [langton.html](../langton.html) · Code [langton.js](../langton.js), [common.js](../common.js)

Eine Ameise läuft auf einem Raster aus 120 × 120 Zellen (je 5 Pixel), das an den Rändern umläuft.

## Regeln

- Auf einer weißen Zelle dreht die Ameise 90° nach rechts, färbt die Zelle schwarz und geht einen Schritt vor.
- Auf einer schwarzen Zelle dreht sie 90° nach links, färbt die Zelle weiß und geht einen Schritt vor.

Nach einigen hundert Schritten wirkt das Muster chaotisch. Nach rund 10000 Schritten beginnt die Ameise eine "Autobahn", die sich regelmäßig wiederholt.

## Bedienung

- **Start** startet und pausiert, 20 Schritte pro Frame.
- **Einzelschritt** führt genau einen Schritt aus.
- **Reset** setzt Raster und Ameise zurück.
- Der Zähler zeigt die bisherigen Schritte.
