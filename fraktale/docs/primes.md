# Primzahlen

Seite [primes.html](../primes.html) · Code [primes.js](../primes.js), [common.js](../common.js)

Zeigt die Zahlen von 1 bis 10201 (101 × 101) als Ulam-Spirale. Die 1 liegt in der Mitte, die Zahlen wandern nach rechts, oben, links und unten spiralförmig nach außen. Primzahlen liegen auffällig oft auf Diagonalen.

## Sieb des Eratosthenes

Das Sieb läuft sichtbar auf der Spirale. Jeder Schritt sucht die nächste Primzahl p und streicht ihre Vielfachen ab p² durch. Nach √10201 Schritten sind alle übrigen Zahlen Primzahlen.

## Bedienung

- **Sieb starten** läuft automatisch, alle 6 Frames ein Schritt. Der Knopf pausiert auch.
- **Einzelschritt** führt einen Schritt aus.
- **Alle Primzahlen** beendet das Sieb sofort.
- **Reset** setzt alles zurück.
- Mit der Maus über eine Zelle zeigt die Infozeile die Zahl und ihren Status.
