# Abgleich openapi.yml mit der Live-API

Stand der Prüfung: 27.11.2026. Die `openapi.yml` stammt aus Commit `cb69524` vom 8. August.

## Vorgehen

Die Prüfung lief ohne Token gegen `https://www.xrepository.de/api`. Alle Abfragen waren lesend:

- `GET` auf alle Codelisten-Endpunkte mit `urn:de:xoev:codeliste:erreichbarkeit` und der Version
  `urn:de:xoev:codeliste:erreichbarkeit_4.1`
- `HEAD` auf die Download-Formate genericode, excel, markdown und magicdraw
- `POST /xrepository/suche` mit `{"typen": ["CODELISTE"]}` und verschiedenen Filtern

Die Standard-Endpunkte (`/version_standard/...`) und die Dokument-Downloads unter `/xrepository/{kennung}/...`
hat die Prüfung nicht abgefragt.

Eine offizielle OpenAPI-Beschreibung der API gibt es unter den üblichen Pfaden nicht. `/api/v3/api-docs`,
`/api/openapi.json`, `/api/openapi.yml` und `/api/swagger-ui.html` liefern 404. Versionierte Pfade wie
`/api/v1` bis `/api/v3` gibt es ebenfalls nicht.

## Was noch stimmt

- Alle Pfade der Spec existieren und antworten mit HTTP 200.
- `GET /xrepository/{kennung}` und `GET /codeliste/{kennung}` liefern genau die Felder von `InhaltMetadaten`.
- `GET /version_codeliste/{kennung}` und `GET /codeliste/{kennung}/gueltigeVersion` liefern die Felder von
  `VersionCodelisteMetadaten`. Die Antworten sind gleich groß.
- genericode, excel und markdown liefern die Content-Types aus der Spec.
- Die Suche wertet `page`, `size` und den Filter `herausgebernameKurz` aus. Mit `["Destatis"]` kommen 9 statt
  2281 Treffer.

## Abweichungen

### 1. `VersionCodelisteMetadaten`: ein neues Feld

Die Antwort enthält zusätzlich `schematron-output`. Den Inhalt des Felds hat die Prüfung nicht ausgewertet.

### 2. `CodelisteJson` (`GET /version_codeliste/{kennung}/json`)

Hier ist die Abweichung am größten.

Die Antwort hat nur noch die Felder `metadaten`, `spalten` und `daten`. Die Felder `empfohleneCodes` und
`codes` gibt es nicht mehr. Beide müssen aus dem Schema und aus dem Beispiel raus.

In `metadaten` liefert die API diese Felder:

| Feld | Typ laut Antwort | In der Spec |
|------|------------------|-------------|
| `kennung` | String, Versionskennung mit Suffix | fehlt |
| `kennungInhalt` | String | vorhanden |
| `version` | String | vorhanden |
| `nameTechnisch` | String | vorhanden |
| `nameKurz`, `nameLang` | Array aus `{"value": ...}` | als `LocalizedValue` |
| `herausgebernameKurz`, `herausgebernameLang` | Array aus `{"value": ...}` | als `LocalizedValue` |
| `beschreibung` | Array aus `{"value": ...}` | als `LocalizedValue` |
| `versionBeschreibung` | Array aus `{"value": ...}` | fehlt, in der Spec heißt es `beschreibungVersion` |
| `aenderungZurVorversion` | Array aus `{"value": ...}` | als `LocalizedValue` |
| `handbuchVersion` | String, z. B. `"1.2"` | fehlt |
| `xoevHandbuch` | Boolean | fehlt |
| `gueltigAb` | Datum, z. B. `"2025-02-03"` | fehlt |
| `bezugsorte` | Array | fehlt |

Das Schema `LocalizedValue` mit `first`, `defaultValue` und `liste` passt nicht zur Antwort. Die
Namensfelder sind schlichte Arrays aus Objekten mit `value`. Dafür reicht ein Array von `LocalizedString`.
Ein `lang`-Feld enthielten die Einträge im Beispiel nicht.

In `spalten` kann `sprache` fehlen. Bei `erreichbarkeit_4.1` haben manche Spalten das Feld, andere nicht.
`verwendung` ist hier ein String wie `"required"`. In `VersionCodelisteMetadaten.spalte` ist es dagegen ein
Objekt `{"code": "required"}`. Die Spec bildet beides schon so ab.

Im Beispiel der Spec hat jede Zeile in `daten` zwei Werte. Die echte Antwort hat bei `erreichbarkeit_4.1`
vier Spalten, z. B. `["01", "E-Mail", "Email", "mailto"]`.

### 3. MagicDraw-Download

`GET /version_codeliste/{kennung}/magicdraw` liefert `Content-Type: application/x-uml`. In der Spec steht
`application/xml`.

### 4. `SucheResponse`

Die Antwort enthält zusätzlich `pageable`:

```json
{
  "offset": 0,
  "pageSize": 2,
  "pageNumber": 0,
  "paged": true,
  "unpaged": false,
  "sort": {
    "sorted": true,
    "unsorted": false,
    "orders": [
      {"direction": "DESC", "property": "_score", "ascending": false, "descending": true}
    ]
  }
}
```

Die Aggregationen heißen `statusZertifizierung`, `herausgebernameLang`, `herausgebernameKurz`,
`datenSprachen` und `metadatenSprachen`. Ein Bucket kann eigene `aggregations` enthalten. Unter
`herausgebernameLang` hängt zum Beispiel pro Bucket eine Aggregation `herausgebernameKurz`.
`AggregationBucket` braucht deshalb ein Feld `aggregations` vom Typ Array aus `Aggregation`.

### 5. `SucheHit` und `SucheHitReferenz`

Ein Treffer hat deutlich mehr Felder, als `SucheHit` beschreibt. Diese Felder fehlen in der Spec:

`aktualisierungszyklus`, `alleVersionsKennungen`, `anzahlBeziehungenZuStandards`, `beziehungen`,
`bezugsort`, `datumGueltigkeitAb`, `datumGueltigkeitBis`, `dokumente`, `dokumentederletztenversion`,
`eigentuemer`, `eigentuemerName`, `eigentuemerTyp`, `externeWebsite`, `inverse`, `lizenz`, `mimeType`,
`nameModellierungswerkzeug`, `nameTechnisch`, `statusVeroeffentlichung`, `statusVerwendung`,
`statusZertifizierung`, `statusZertifizierungAllerVersionen`, `validationData`,
`versionCodelistenHandbuch`, `versionModellierungswerkzeug`, `versionXGenerator`, `versionXOEVHandbuch`,
`versionXOEVProduktionsumgebung`, `versionXOEVProfil`, `xrepository2Kennung`, `zeitpunktLetzteBearbeitung`.

Die Typen dieser Felder hat die Prüfung nicht einzeln erfasst. Vor dem Eintragen in die Spec sollte man sie
an einer Antwort nachsehen.

In `i18n` stehen die Schlüssel `datenSprachen`, `metadatenSprachen`, `nameKurz`, `nameLang` und `no-lang`.
Unter `no-lang` liegen `aenderungZurVorversion`, `beschreibung`, `herausgebernameKurz`,
`herausgebernameLang`, `nameKurz`, `nameLang`, `terme` und `versionBeschreibung`.

In `SucheHitReferenz` fehlen `nameKurz`, `nameLang`, `beschreibung` und `statusZertifizierung`.

### 6. Volltextsuche funktioniert nicht über `suchbegriff`

Mit `"suchbegriff": "erreichbarkeit"` im Request-Body bleibt die Trefferzahl bei 2281, die API ignoriert
das Feld also. Die Feldnamen `suchtext`, `text`, `query`, `q`, `volltext`, `freitext`, `suche`,
`searchTerm` und `term` im Body sowie `q` und `suchbegriff` als Query-Parameter haben ebenfalls nichts
geändert. Wie man die Volltextsuche anspricht, ist offen.

Bis das geklärt ist, sollte die Beschreibung von `suchbegriff` sagen, dass die API das Feld derzeit
ignoriert.

Auch der Filter `statusVeroeffentlichung: ["VEROEFFENTLICHT"]` ändert ohne Token nichts an den 2281
Treffern. Vermutlich sieht man ohne Token ohnehin nur veröffentlichte Inhalte. Mit Token ist das nicht
geprüft.

## Nach dem Ändern der Spec

1. Die Swagger-2.0-Fassung für den Redoc-1-Tab neu erzeugen:
   ```
   uv run --with pyyaml xrepo/swagger2.py
   ```
2. Beide Dateien validieren:
   ```
   uvx --from openapi-spec-validator openapi-spec-validator xrepo/openapi.yml
   uvx --from openapi-spec-validator openapi-spec-validator xrepo/openapi-swagger2.json
   ```
3. `info.version` in der `openapi.yml` hochsetzen, z. B. auf `1.1.0`.
