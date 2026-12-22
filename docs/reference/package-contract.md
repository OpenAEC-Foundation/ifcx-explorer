# Experimenteel projectpakket 0.1

Een `.ifcx.zip` is één overdraagbaar project met meerdere IFCX-documenten en `manifest.json` in de archiefroot. De extensie is een OpenAEC-keuze, geen buildingSMART-standaard. Domeinbestanden hebben in deze versie allemaal `.ifcx`; mapnamen maken hun rol leesbaar.

```json
{
  "format": "openaec-ifcx-project",
  "version": "0.1",
  "projectId": "urn:openaec:reference:entrance",
  "entrypoint": "urn:openaec:reference:project",
  "requiredProfiles": ["openaec-reference:0.1"],
  "files": [{"path":"project.ifcx","id":"urn:openaec:reference:project",
             "profile":"openaec-reference:0.1","sha256":"<64 lowercase hex characters>"}]
}
```

`files[].id` is exact gelijk aan `header.id`. Een import-URI resolveert exact op die ID; er zijn geen netwerkfallbacks of padgissingen. De officiële schema-ID's `ifc` en `usd` blijven behouden. Gedeelde imports worden eenmaal toegepast; afhankelijkheden vóór importeur, onafhankelijke afhankelijkheden in aangegeven importvolgorde. Cyclus, ontbrekende import en dubbele document-ID zijn fouten.

Het manifest heeft geen checksum van zichzelf. Het is een inventaris met integriteitscontrole, geen authenticiteitsbewijs of digitale handtekening. Een auteur kan het manifest na legitieme bewerking opnieuw verzegelen via de library `seal_files`.

## Compositie en verwijzingen

Nodes hebben projectbreed dezelfde identiteit via `path`. Dezelfde node kan in meerdere documenten aanvullende attributen krijgen. Conflicterende waarden voor dezelfde sleutel zijn fouten, tenzij het latere document expliciet `header.openaecComposition = "overlay"` aangeeft. Dit is een begrensde OpenAEC-compositieafspraak; geen implementatie van alle toekomstige alpha-compositie.

De loader bewaart vreemde envelopvelden, nodes en attributen. Niet-herkende attributen krijgen `UNKNOWN_ATTRIBUTE`: hun betekenis is niet gevalideerd. Actieve `inherits` wordt met `UNSUPPORTED_INHERITANCE` afgewezen. Null in children/inherits blijft behouden en levert geen actieve verwijzing op. Een null-attribuut blijft met een melding behouden; er wordt geen verwijdersemantiek verondersteld.

Twee verschillende definities voor dezelfde naam geven `SCHEMA_CONFLICT`. Eén uitzondering: het gedeelde OpenAEC-schema bevat een nieuwer IFCCAD-profiel dan onze tekenbladen. Brengt een pakket zelf een IFCCAD-profiel mee, dan geldt dat voor de `ifccad::`-namen.

De versie van het OpenAEC-schema staat in de import. Een pakket zonder die import kan haar in `header.openaecSchema` noemen. Wijken ze van elkaar af, dan geldt de import en volgt de melding `SCHEMA_VERSION_MISMATCH`.

Children en schemagetypeerde `Reference`-waarden moeten in het samengestelde project bestaan. `openaec::links` bevat `{relation,target}` en maakt relaties als `depicts`, `analyses`, `quantifies`, `checks`, `costs`, `schedules` en `documents` expliciet. De viewer gebruikt de afgeleide omgekeerde index om van modelobject naar domeinobject te navigeren. Eén analytische staaf kan zo een fysieke ligger analyseren zonder die ligger of zijn hoeveelheid te dupliceren.

Ondersteunde schemabeschrijvingen: String, DateTime/Blob als string, Real, Integer, Boolean, Enum, Array, Object en Reference. Arraylengte en vereiste/optionele objectvelden worden gecontroleerd. Dit is **beperkte semantische validatie**; onder andere datumformaten, eenheden, numerieke restricties, gesloten union-types en de volledige IFCX/IFCCAD-conformiteit zijn hiermee niet bewezen. De onafhankelijke IFCCAD-readerproef staat los van deze validatie.

Een manifestdocument dat niet door het entrypoint wordt bereikt krijgt `UNUSED_DOCUMENT`. Zijn bytes, checksum, ID en envelop worden gecontroleerd; de ongebruikte importgraaf en domeininhoud worden niet gecomposeerd/gevalideerd. Een project met die melding is dus geen bewijs dat alle ongebruikte documenten semantisch bruikbaar zijn.

Alleen `openaec-reference:0.1` en `ifcx-alpha` worden als verplicht profiel begrepen. Een onbekend verplicht profiel blokkeert laden. Het profiel per bestand is beschrijvende metadata; `requiredProfiles` is de capability-gate.

Optionele importintegriteit gebruikt in dit experiment `integrity: "sha256:<hex>"`. Dit is expliciet geen claim over het nog niet vastgelegde upstream-integriteitsformaat. Andere formats worden gemeld als niet ondersteund.

## Afleidingen en actualiteit

`openaec::derivation.inputs` bevat verwijzingen en SHA-256-fingerprints van semantische invoernodes. Sleutelvolgorde is niet relevant. Exacte getallen blijven behouden door `serde_json/float_roundtrip`. Bij veranderde invoer ontstaat `STALE_DERIVATION`; die status loopt door naar afhankelijke afleidingen, zoals begroting na een gewijzigde hoeveelheid.

De loader wijzigt de geregistreerde uitkomst niet en herberekent niets. Fingerprints zijn conservatief: ook een gewijzigd label of een andere mesh kan een controle laten verouderen. De eerste bronresultaten vormen geen volledig afhankelijkheidsnetwerk van een FEM-solver. Alleen de gedeclareerde invoer wordt bewaakt.

## Offline en grenzen

De ZIP wordt in geheugen gelezen en nooit uitgepakt. Absolute paden, `..`, backslashes, dubbele namen (ook verschillend in hoofdletters), dubbele ID's, onverwachte bestanden, onjuiste checksums en ontbrekende doelen worden geweigerd. Maximaal 2.048 entries, 128 MiB per uitgepakt bestand en 512 MiB totaal; de viewer begrenst bovendien de gekozen gecomprimeerde ZIP op 64 MiB.

Bij lezen van een map worden alleen de manifestbestanden geladen; elk documentpad wordt gecanonicaliseerd en moet binnen de pakketmap blijven. Extra lokale documenten gaan niet stilzwijgend mee in de ZIP. De ZIP-loader eist dat aanwezige bestanden in het manifest staan. Versie 0.1 bevat uitsluitend manifest plus IFCX, geen originele PDF/DWG/IFC-bijlagen.

De WASM-export `load_project_zip(Uint8Array)` retourneert de samengestelde nodes, links en meldingen als JSON. Hij gebruikt dezelfde library als `ifcx-reference validate`. De browser kan driehoeksmeshes in `usd::usdgeom::mesh` weergeven; andere geometrie wordt expliciet gemeld. Onbekende inhoud kan wel bewaard blijven zonder weergegeven te worden.

Het manifest is begrensd op 1 MiB. De maploader controleert aantal en totale omvang tijdens het lezen, met begrensde reads, voordat zijn bytebudget wordt overschreden. Ook de ZIP-reader begrenst elke read op het resterende budget.

De viewer valideert onafhankelijk van de meegeleverde schema's de domeinvelden die hij gebruikt: eindpunten moeten analytische knopen zijn, hoeveelheidverwijzingen moeten hoeveelheden zijn en coördinaten moeten eindige getallen met de juiste dimensie zijn. Pakketinhoud wordt als tekst ontsmet bij SVG-opbouw. Verkeerde domeininvoer vervangt het geopende project niet. De huidige vormweergave gebruikt wereldcoördinaten; een gedeclareerde `usd::xformop`, ook op een voorouder, wordt expliciet geweigerd zolang plaatsingscompositie niet is geïmplementeerd.


Het volledige gebouw gebruikt aanvullend het geregistreerde profiel `openaec-building:0.1`. Beide voorbeelden houden hetzelfde manifest-/importcontract. De gebouwviewer ondersteunt getrianguleerde wereldgeometrie en rechte IFCCAD-polylijnen met expliciete XY-identiteitsplaatsing; andere CAD-plaatsingen worden gemeld als niet ondersteund. Nieuwe domeinrecords worden op aanwezigheid gecontroleerd, zodat een aanwezig null-record niet alsnog in een paneel kan falen.
