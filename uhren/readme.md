# simple website for my watches

Statische Website meiner Uhrensammlung mit Galerie, Tag-Filter, Wunschliste, Detailansicht und einem
Vergleich von bis zu vier Uhren.

https://wlanboy.github.io/uhren/

## Datenstruktur

Uhren werden in `data/watches.json` gepflegt, Wunschliste in `data/wishlist.json`.

Jeder Eintrag hat folgende Felder:

```json
{
  "brand": "Casio",
  "name": "Casio AE-1200WH-1CVEF",
  "code": "AE-1200WH-1CVEF",
  "value": 40,
  "tags": ["Digital", "Weltzeit"],
  "tech": {
    "Werk": "Quarz",
    "Wasserdichtigkeit": "100 m"
  }
}
```

Das `code`-Feld ist zugleich der Dateiname des Zifferblatt-Fotos unter `faces/<code>.jpg`.

Der Größenvergleich in der Vergleichsansicht liest die `tech`-Felder `Durchmesser`, `Lug-to-Lug`, `Höhe` und
`Bandanstoß`, jeweils im Format `42 mm`. Ohne `Durchmesser` fehlt die Uhr in der Zeichnung. Das Feld `Form`
(`rund`, `eckig` oder `achteckig`) legt den Umriss fest, Standard ist `rund`. Bei eckigen und achteckigen
Gehäusen gilt der Durchmesser als Breite über die Flächen.

## Filter und Vergleich

Die Tag-Chips filtern Sammlung und Wunschliste gemeinsam. Bei mehreren gewählten Tags erscheinen nur Uhren,
die alle davon haben. Einen eigenen Filter nach Hersteller gibt es nicht, die Marke muss dafür als Tag
eingetragen sein.

Der Vergleich fasst bis zu vier Uhren. Wählt man eine fünfte, fällt die zuerst gewählte heraus.

## Links

Vergleich und geöffnete Ansicht stehen in der URL und lassen sich teilen, zum Beispiel
`#compare=SP-5088,SP-5062-05&view=compare` oder `#watch=SP-5088`.

## Sammlung

Die aktuelle Liste mit Fotos, Tags und technischen Daten steht auf der Website. Quelle ist `data/watches.json`.

## Techstack

- Vanilla JS (kein Framework)
- Eigenes Stylesheet in `style.css`
- Daten aus lokalen JSON-Dateien

## Lokal starten

Die Seite lädt die JSON-Dateien per `fetch`, deshalb braucht sie einen Webserver. Über `file://` geöffnet
zeigt sie nur eine Fehlermeldung.

```bash
uv run --no-project python -m http.server 18080
```
