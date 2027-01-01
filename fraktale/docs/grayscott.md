# Reaktions-Diffusion

Seite [grayscott.html](../grayscott.html) · Code [grayscott.js](../grayscott.js), [common.js](../common.js)

Das Gray-Scott-Modell simuliert zwei Stoffe U und V auf einem Raster von 256 × 256 Zellen. U wird nachgeliefert und reagiert mit V (U + 2V → 3V). V zerfällt wieder, beide Stoffe diffundieren unterschiedlich schnell. Aus diesem Wechselspiel entstehen Turing-Muster.

## Details

- Diffusionsraten: U 0,2097, V 0,105. Die Parameter F (Zufuhr von U) und k (Abbau von V) bestimmen das Muster.
- Der Laplace-Operator nutzt neun Punkte (Nachbarn 0,2, Diagonalen 0,05). Die Ränder laufen um, das Raster ist ein Torus.
- Das Bild zeigt die Konzentration von V.

## Bedienung

- **Vorlage**: Korallen, Flecken, Labyrinth, Zellteilung, Würmer. Sie setzen F und k und starten neu.
- **F** und **k** lassen sich per Regler ändern. Nur schmale Bereiche ergeben Muster, der Rest füllt sich oder stirbt aus.
- **Farbe** und **Tempo** (Schritte pro Frame).
- Klicken oder Ziehen im Bild setzt neue Keime.
- **Pause** und **Reset**.
