# Abgleich openapi.yml mit der Live-API

Dieses Dokument hält fest, wie die `openapi.yml` für die XRepository-API mit den Antworten der Live-API unter `https://www.xrepository.de/api` verglichen wurde und welche Abweichungen es gab.

Stand der Prüfung: 27.11.2026. Die gefundenen Abweichungen sind in Version 1.1.0 der `openapi.yml`
eingearbeitet.

## Vorgehen

Die Prüfung lief ohne Token gegen `https://www.xrepository.de/api`. Alle Abfragen waren lesend:

- `GET` auf alle Codelisten-Endpunkte mit `urn:de:xoev:codeliste:erreichbarkeit` und der Version
  `urn:de:xoev:codeliste:erreichbarkeit_4.1`
- `GET` auf die Metadaten des Standards `urn:xoev-de:agxfinanz:standard:xfinanz` und der Version
  `xfinanz_2.0.2`
- Header-Abfragen (`Range: bytes=0-0`) auf alle Download-Endpunkte, für Standards mit `xfinanz_2.0.2`,
  `xfinanz_1.7`, `urn:xoev-de:xdomea:kosit:standard:xdomea_3.0.0` und `xdomea_3.1.0`, für die Dokumentation
  mit `urn:xoev-de:agxamtshilfe:standard:xamtshilfe`
- `POST /xrepository/suche` mit verschiedenen Typen und Filtern. Für die Schemaprüfung wurden alle 2374
  Codelisten und Standards, alle 534 Standardversionen und 2000 von 5889 Codelistenversionen geladen.

Ein Skript hat danach die gespeicherten Antworten mit `openapi-schema-validator` gegen die Schemas der
`openapi.yml` 1.1.0 geprüft, also Feldnamen, Typen und `nullable`. Alle Antworten sind fehlerfrei durch die
Prüfung gekommen.

Eine offizielle OpenAPI-Beschreibung der API gibt es unter den üblichen Pfaden nicht. `/api/v3/api-docs`,
`/api/openapi.json`, `/api/openapi.yml` und `/api/swagger-ui.html` liefern 404. Versionierte Pfade wie
`/api/v1` bis `/api/v3` gibt es ebenfalls nicht.

## Was schon in 1.0.0 stimmte

- `GET /xrepository/{kennung}` und `GET /codeliste/{kennung}` liefern für Codelisten genau die Felder des
  damaligen Schemas `InhaltMetadaten`.
- `GET /version_codeliste/{kennung}` und `GET /codeliste/{kennung}/gueltigeVersion` liefern die Felder von
  `VersionCodelisteMetadaten`. Für `erreichbarkeit` sind beide Antworten byte-gleich.
- genericode, excel und markdown liefern die Content-Types aus der Spec.
- `GET /xrepository/{kennung}/dokumente` und `GET /version_standard/{kennung}/xmlschema` liefern ein ZIP.
- `GET /version_standard/{kennung}/genutzteAktuelleCodelisten` liefert für `xdomea_3.0.0` ein ZIP mit genau
  dem `Content-Disposition`-Header aus dem Beispiel der Spec.
- Die Suche wertet `page`, `size` und den Filter `herausgebernameKurz` aus. Mit `["Destatis"]` kommen 9 statt
  2281 Codelisten. `size=3&page=2` liefert 3 Treffer mit `offset` 6.

## Änderungen in 1.1.0

### 1. Neues Feld `schematron-output`

Codelistenversionen und Standardversionen haben ein Objekt `schematron-output`. Es beginnt mit `text` und
`ns-prefix-in-attribute-values`, einer Liste von Namensraum-Präfixen wie `gc_1_0` für Genericode.

In der Spec: neues Schema `SchematronOutput` mit diesen beiden Feldern und `additionalProperties: true`,
verwendet in `VersionCodelisteMetadaten` und `VersionStandardMetadaten`.

### 2. JSON-Download einer Codeliste

`GET /version_codeliste/{kennung}/json` liefert nur noch `metadaten`, `spalten` und `daten`. Die Felder
`empfohleneCodes` und `codes` gibt es nicht mehr.

In `metadaten` sind neu: `kennung` (Versionskennung mit Suffix), `versionBeschreibung` (in 1.0.0 als
`beschreibungVersion`), `handbuchVersion` (String, z. B. `"1.2"`), `xoevHandbuch` (Boolean), `gueltigAb`
(Datum, z. B. `"2025-02-03"`) und `bezugsorte` (Array). Die Namens- und Beschreibungsfelder sind Arrays aus
Objekten mit `value`, ohne `lang`.

In der Spec:

- `CodelisteJson` hat `empfohleneCodes` und `codes` verloren.
- `CodelisteJsonMetadaten` hat die neuen Felder, die Namensfelder sind Arrays von `LocalizedString`.
- Das Schema `LocalizedValue` mit `first`, `defaultValue` und `liste` ist entfernt.
- Das Beispiel zeigt die echten vier Spalten von `erreichbarkeit_4.1`, z. B. `["01", "E-Mail", "Email", "mailto"]`.

In `spalten` fehlt `sprache` bei manchen Spalten, und `verwendung` ist ein String wie `"required"`. In
`VersionCodelisteMetadaten.spalte` ist `verwendung` dagegen ein Objekt `{"code": "required"}`. Die
Beschreibung von `CodelistenSpalte` weist darauf hin.

### 3. MagicDraw-Download

`GET /version_codeliste/{kennung}/magicdraw` liefert `Content-Type: application/x-uml`. Die Spec hatte
`application/xml`, jetzt steht dort `application/x-uml`.

### 4. Seiteninformation und Aggregationen der Suche

Die Antwort der Suche enthält `pageable` mit `offset`, `pageSize`, `pageNumber`, `paged`, `unpaged` und
`sort`. Sortiert wird absteigend nach `_score`. In der Spec gibt es dafür das neue Schema `Pageable`.

Die Aggregationen heißen `statusZertifizierung`, `herausgebernameLang`, `herausgebernameKurz`,
`datenSprachen` und `metadatenSprachen`. Unter `herausgebernameLang` hängt in jedem Bucket eine Aggregation
`herausgebernameKurz`. `AggregationBucket` hat dafür jetzt das Feld `aggregations`.

### 5. Suchtreffer

`SucheHit` kannte in 1.0.0 nur einen Teil der Felder. Neu im Schema sind:

`aktualisierungszyklus`, `alleVersionsKennungen`, `anzahlBeziehungenZuStandards`, `beziehungen`,
`bezugsort`, `datumGueltigkeitAb`, `datumGueltigkeitBis`, `dokumente`, `dokumentederletztenversion`,
`eigentuemer`, `eigentuemerName`, `eigentuemerTyp`, `externeWebsite`, `inverse`, `lizenz`, `mimeType`,
`nameModellierungswerkzeug`, `nameTechnisch`, `statusVeroeffentlichung`, `statusVerwendung`,
`statusZertifizierung`, `statusZertifizierungAllerVersionen`, `validationData`,
`versionCodelistenHandbuch`, `versionModellierungswerkzeug`, `versionXGenerator`, `versionXOEVHandbuch`,
`versionXOEVProduktionsumgebung`, `versionXOEVProfil`, `xrepository2Kennung`, `zeitpunktLetzteBearbeitung`.

Welche Felder gefüllt sind, hängt vom Treffertyp ab. Zwei Typen fallen aus dem Rahmen:

- `statusZertifizierungAllerVersionen` ist bei Standards ein Array, z. B.
  `["NICHT_ZERTIFIZIERT", "ZERTIFIZIERUNG_BEANTRAGT"]`, sonst `null`.
- `bezugsort` ist bei Codelisten- und Standardversionen ein Array. Bei Standardversionen stehen dort URLs.

In allen 4928 geprüften Treffern waren `dokumentederletztenversion`, `lizenz` und `mimeType` immer `null`.
Für `lizenz` und `mimeType` nimmt die Spec den Typ String an, `dokumentederletztenversion` hat keinen Typ.

`dokumente` beschreibt das neue Schema `SucheDokument` mit `name`, `kennung`, `beschreibung`,
`dokumentenkategorie` (hier ein String) und `zeitpunktLetzteBearbeitung`. Seine Dateien in `datei`
beschreibt `SucheDatei`. Die Datei-Kennung in `datei[].kennung` braucht man für die Downloads aus Punkt 10.

`SucheHitReferenz` hat zusätzlich `nameKurz`, `nameLang`, `beschreibung` und `statusZertifizierung`. Die
Einträge in `inverse` haben denselben Aufbau.

### 6. Volltextsuche über `suchbegriff` wirkungslos

Mit `"suchbegriff": "erreichbarkeit"` bleibt die Trefferzahl bei 2281. Die Feldnamen `suchtext`, `text`,
`query`, `q`, `volltext`, `freitext`, `suche`, `searchTerm` und `term` im Body sowie `q` und `suchbegriff`
als Query-Parameter haben ebenfalls nichts geändert.

In der Spec ist `suchbegriff` als `deprecated` markiert, die Beschreibung nennt die getesteten Varianten. Die
Zusammenfassung des Endpunkts heißt jetzt „Filtersuche“ statt „Volltext- und Filtersuche“.

Der Filter `statusVeroeffentlichung: ["VEROEFFENTLICHT"]` ändert ohne Token ebenfalls nichts. Vermutlich
sieht man ohne Token nur veröffentlichte Inhalte. Die Beschreibung des Filters sagt das jetzt.

### 7. Fachmodell-Downloads liefern ZIP

| Endpunkt | Content-Type in 1.0.0 | Content-Type live | Dateiname bei `xfinanz_2.0.2` |
|----------|-----------------------|-------------------|-------------------------------|
| `normalisiertesFachmodellXMI` | `application/xml` | `application/zip` | `normalisiertes Fachmodell.zip` |
| `originalFachmodellXMI` | `application/xml` | `application/zip` | `XFinanz.zip` |
| `originalFachmodellProprietaer` | `application/octet-stream` | `application/zip` | `XFinanz_2.0.2_UML-Modell.zip` |

Die Spec nennt jetzt `application/zip` und den `Content-Disposition`-Header. Geprüft ist nur `xfinanz_2.0.2`.

### 8. `dokumentation/{name}` erwartet den Dokumentnamen

Mit einem Dateinamen, wie ihn 1.0.0 beschrieb, liefert die API 404 mit der Meldung „Das Objekt mit der
Kennung konnte nicht gefunden werden“. Erwartet wird der Dokumentname aus der Datei-Kennung. Für
`urn:xoev-de:agxamtshilfe:standard:xamtshilfe:dokumentation:Steckbrief_XAmtshilfe:datei:X__V-Steckbrief.pdf`
liefert `GET /xrepository/urn:xoev-de:agxamtshilfe:standard:xamtshilfe/dokumentation/Steckbrief_XAmtshilfe`
das PDF.

In den Metadaten steht der Name mit Leerzeichen (`Betriebs- und Pflegekonzept-XAmtshilfe`), in der
Datei-Kennung mit Unterstrichen (`Betriebs-_und_Pflegekonzept-XAmtshilfe`). Getestet ist nur die Form mit
Unterstrichen.

`dokumentation` in den Metadaten ist ein Array, kein Objekt. Das neue Schema `Dokument` beschreibt die
Einträge mit `name`, `beschreibung`, `dokumentenkategorie` (Objekt mit `code`), `zeitpunktLetzteBearbeitung`
und `datei`.

### 9. Metadaten von Standards und Standardversionen

`GET /xrepository/{kennung}` liefert je nach Kennung einen anderen Aufbau. Die Spec beschreibt die Antwort
jetzt per `oneOf` mit drei Schemas:

- `CodelisteMetadaten` ist das bisherige `InhaltMetadaten`, umbenannt. `dokumentation` ist jetzt ein Array
  von `Dokument`.
- `StandardMetadaten` ist neu. Es hat `versionStandard.kennung` und `xrepository2Kennung`, aber keine
  Codelisten-Felder wie `versionCodeliste.kennung`.
- `VersionStandardMetadaten` ist neu, mit `standard.kennung`, `version`, den Status- und Zertifizierungsfeldern,
  den Dateibereichen `xmlschema`, `originalFachmodellXMI`, `normalisiertesFachmodellXMI`,
  `originalFachmodellProprietaer` und `liteFachmodell`, der Dokumentliste `dokument` und den
  `genutzte...kennung`-Listen. Namen, Herausgeber und Ansprechpartner stehen dort nicht.

Für die Dateibereiche gibt es das gemeinsame Schema `Dateibereich` mit `datei`, `zeitpunktLetzteEinstellung`
und `created`. Eine Datei beschreibt `DateiInfo`, bei XML-Schemata zusätzlich mit `xsdNamensraum` und
`xsdVersion`. `technischerBestandteilGenericode` nutzt dieselben Schemas. Das alte
`TechnischerBestandteilDatei` ist entfernt.

Felder, die bei `xfinanz_2.0.2` `null` waren (`abie`, `zertifizierung`, `liteFachmodell` und die
`genutzte...kennung`-Listen), haben einen angenommenen Typ.

### 10. Neue Download-Pfade

Diese Pfade funktionieren und stehen jetzt in der Spec:

- `GET /xrepository/{kennung}/dokument/{name}` lädt ein Dokument einer Version, z. B.
  `/xrepository/urn:xoev-de:agxfinanz:standard:xfinanz_2.0.2/dokument/extern_eingebundene_XML-Schemata`.
- `GET /version_standard/{kennung}/dokument/{name}` liefert dieselbe Datei.
- `GET /datei/{kennung}` lädt eine Datei über ihre Datei-Kennung, z. B.
  `urn:xoev-de:agxfinanz:standard:xfinanz_1.7:xmlschema:datei:Nachrichten.xsd`.

`GET /xrepository/{kennung}` liefert mit einer Datei-Kennung oder einer Dokument-Kennung (Datei-Kennung
ohne `:datei:...`) ebenfalls die Datei. Die Beschreibung des Endpunkts erwähnt das, die Antwort hat dafür
zusätzlich den Content-Type `*/*`.

### 11. `technischerBestandteil/{name}` nicht verifiziert

Kein öffentlicher Inhalt hatte einen technischen Bestandteil. In der Suche kommen bei Codelisten und
Standards nur die Dokumentkategorien `PFLEGEKONZEPT` und `WEITERE_DOKUMENTATION` vor, und alle abgefragten
Inhalte hatten `technischerBestandteil: null`. Versuche mit XSD-Dateinamen einer Standardversion lieferten 404.

Die Beschreibung des Endpunkts sagt das jetzt und verweist für einzelne XSD-Dateien auf `GET /datei/{kennung}`.
Das Beispiel `xdomea-Nachrichten.xsd` ist entfernt.

### 12. Fehlerantworten

Die API liefert 404 in zwei Formen:

- Bei einer unbekannten Kennung (`/xrepository/urn:gibt:es:nicht`) und bei unbekannten Pfaden kommt eine
  HTML-Seite.
- Bei `dokumentation/{name}` und `genutzteAktuelleCodelisten` kommt ein XML-Dokument `bdt:Fehler` mit
  `zeitpunkt`, `status`, `fehler`, `meldung`, `pfad`, `methode` und `nutzer`.

`genutzteAktuelleCodelisten` liefert 404 mit `fehler` „KEINE CODELISTEN“, wenn die Standardversion keine
Codelisten referenziert, z. B. bei `xfinanz_2.0.2`.

In der Spec beschreibt das neue Schema `Fehler` das XML-Dokument. Die Antwort `NotFound` hat die Content-Types
`text/html` und `application/xml`, `genutzteAktuelleCodelisten` eine eigene 404-Beschreibung.

## Offen

- Antworten mit Token, also 401, 403 und der Filter `statusVeroeffentlichung` mit nicht veröffentlichten
  Inhalten
- Wie die Volltextsuche angesprochen wird
- `technischerBestandteil/{name}`, weil ein Testbeispiel fehlt
- Der Inhalt heruntergeladener Dateien. Die Prüfung hat nur Statuscode, `Content-Type` und
  `Content-Disposition` gelesen.
- Der Aufbau von `schematron-output` jenseits der ersten beiden Felder
- Die Typen der Felder, die in allen geprüften Antworten `null` waren
- 3889 der 5889 Codelistenversionen in der Suche

## Nach dem Ändern der Spec

1. Die Swagger-2.0-Fassung für den Redoc-1-Tab neu erzeugen:
   ```
   swagger2.py --repo <Pfad zu diesem Repo>
   ```
   Swagger 2.0 kennt kein `oneOf`. Der Konverter schreibt die Varianten nach `x-oneOf`, Redoc 1 zeigt die
   Antwort von `GET /xrepository/{kennung}` deshalb nur als Objekt mit dem Hinweis „Eines von: ...“.
2. Beide Dateien validieren:
   ```
   openapi-spec-validator xrepo/openapi.yml
   openapi-spec-validator xrepo/openapi-swagger2.json
   ```
3. `info.version` in der `openapi.yml` hochsetzen.

## Redoc aktualisieren

Die drei Redoc-Bundles liegen in `xrepo/vendor/`, die Versionen stehen in `xrepo/vendor/VERSIONS`. Die Seiten
laden nichts von einem CDN. Redoc 1 will trotzdem die Google Fonts von außen holen und Redoc 3 Telemetrie
senden. Das blockiert eine Content-Security-Policy in jeder `redoc-v*.html`.

In den Bundles von Redoc 2 und 3 ist außerdem das Redocly-Logo von `cdn.redoc.ly` von Hand entfernt, im Footer
steht stattdessen Text. Ein Update überschreibt diese Änderung, sie muss danach erneut gemacht werden:

| Datei | Suchen | Ersetzen |
|-------|--------|----------|
| `redoc-2.standalone.js` | `n.createElement(pw,null),` | `null,` |
| `redoc-3.standalone.js` | `n?K.jsx(uW,{}):` | `n?null:` |
| `redoc-3.standalone.js` | `K.jsx(uW,{full:!0})` | `` ` Redocly` `` |

Die minifizierten Namen (`pw`, `uW`) können in einer neuen Version anders lauten.

```
vendorupdate.sh --check      # zeigt, welche Versionen neuer sind
vendorupdate.sh              # lädt sie, prüft den sha512-Hash aus der npm-Registry und committet
```

Das Skript bleibt in der jeweiligen Major-Version und zieht die Versionsanzeige in den Tabs von
`xrepo/index.html` nach. Nach einem Update die drei Tabs im Browser ansehen.
