# Markdown Converter

Seite [md.html](../md.html) · Style [md.css](../md.css)

Wandelt Markdown in HTML um und zeigt es als Vorschau an.

## Bedienung

Markdown ins Textfeld schreiben und **In HTML umwandeln** klicken. Das Ergebnis erscheint darunter.

## Bibliotheken

Beide liegen in [vendor/](../vendor/), die Seite braucht kein CDN. Die Versionen stehen in [vendor/VERSIONS](../vendor/VERSIONS). Aktualisiert werden sie mit `./vendorupdate.sh` im Wurzelverzeichnis der Website.

- [showdown](https://github.com/showdownjs/showdown) wandelt Markdown in HTML um.
- [DOMPurify](https://github.com/cure53/DOMPurify) filtert das Ergebnis, bevor es in die Seite eingefügt wird. showdown lässt eingebettetes HTML durch, ohne Filter wären Skripte im Markdown möglich.
