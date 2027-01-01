# Collatz-Vermutung

Seite [collatz.html](../collatz.html) · Code [collatz.js](../collatz.js), [common.js](../common.js), [collatz.css](../collatz.css)

Die Folge startet bei einer Zahl n. Ist n gerade, wird sie halbiert, sonst wird 3n + 1 gerechnet. Vermutlich endet jede Folge bei 1. Bewiesen ist das nicht.

## Darstellung

Das Programm zeichnet die Folgen rückwärts von 1 aus als Linienzug auf einen Canvas. Ein gerader Vorgänger dreht die Linie um einen Winkel in die eine Richtung, ein ungerader in die andere. Viele Folgen übereinander ergeben eine baumartige Figur.

## Bedienung

- **Startzahlen bis** (10 bis 20000, Standard 3000) bestimmt, bis wohin Folgen gezeichnet werden.
- **Winkel gerade** und **Winkel ungerade** legen den Drehwinkel pro Schritt fest.
- **Einzelfolge**: hebt die Folge einer Zahl hervor und zeigt ihre Werte unter dem Bild an.
- **Zeichnen** baut das Bild schrittweise auf (25 Folgen pro Frame).
- **Reset** löscht das Bild.
