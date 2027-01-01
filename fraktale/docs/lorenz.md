# Lorenz-Attraktor

Seite [lorenz.html](../lorenz.html) · Code [lorenz.js](../lorenz.js), [common.js](../common.js)

Simuliert zwei Bahnen des Lorenz-Systems, deren Startpunkte fast gleich sind. Nach einiger Zeit laufen sie auseinander. Das ist das Standardbeispiel für deterministisches Chaos.

## Details

- Parameter: σ = 10, β = 8/3, ρ einstellbar (Standard 28).
- Integration mit dem Runge-Kutta-Verfahren 4. Ordnung, Schrittweite 0,005, vier Schritte pro Frame.
- Die Bahnen werden auf die x-z-Ebene projiziert. Pro Bahn bleiben die letzten 3000 Punkte sichtbar.

## Bedienung

- **ρ (Rayleigh-Zahl)**: Werte von 1 bis 50. Kleine Werte laufen in einen Fixpunkt, bei 28 entsteht der Schmetterling.
- **Startunterschied**: Abstand der beiden Startpunkte, wählbar aus 0, 0,000001, 0,001 und 0,1.
- **Pause** hält die Simulation an und setzt sie fort.
- **Reset** startet beide Bahnen neu.
