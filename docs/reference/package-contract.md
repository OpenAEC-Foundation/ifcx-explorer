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

De loader bewaart vreemde envelopvelden, nodes en attributen. Niet-herkende attributen krijgen `UNKNOWN_ATTRIBUTE`: hun betekenis is niet gevalideerd. Null in children/inherits blijft behouden en levert geen actieve verwijzing op. Een null-attribuut blijft met een melding behouden; er wordt geen verwijdersemantiek verondersteld.

Een node krijgt via `inherits` de attributen en children van de nodes waarnaar hij wijst, ook via een keten. De volgorde is die van [buildingSMART IFC5-development](https://github.com/buildingSMART/IFC5-development/blob/1a63082ada967c683cfacee2005f8f749c8e1b79/src/ifcx-core/composition/compose.ts):

- De eigen waarde van de node wint in haar geheel, ook als die null is. Binnen een waarde wordt niets samengevoegd.
- Bij meer bases wint de laatste, in de volgorde waarin het bestand ze noemt. Een later document voegt zijn bases achteraan toe; null haalt een base weg.
- Een null-attribuut van een base gaat mee. Een null-child van een base niet: het child van een eerdere base blijft dan staan.
- Een kring geeft `INHERITANCE_CYCLE`, een ontbrekende base `MISSING_REFERENCE`, beide met de node. Meer dan 512 MiB aan overgenomen waarden geeft `PACKAGE_LIMIT`.

Waar IFC5 niets vastlegt of een boom per voorkomen opbouwt, geldt hier:

- Een base is een node met precies dat `path`. Een pad door de children van een andere node (`type/deel`) wordt niet gevolgd.
- Een overgenomen child is dezelfde node, geen kopie per voorkomen.
- Een overgenomen `Reference` is ook een relatie van de node zelf. `openaec::links` niet: die relaties horen bij de node die ze noemt, zodat een hoeveelheid of kostenpost niet dubbel telt.
- `inherits` blijft op de node staan zoals geschreven. Vingerafdrukken, `source_equivalence` en `STALE_DERIVATION` gaan over wat de bestanden zeggen, niet over wat is overgenomen. Een melding over een waarde staat bij de node die haar noemt.
- De viewer telt een node waarvan andere overnemen en die nergens een child is niet mee: dat is een sjabloon.

Voor elke naam uit de geïmporteerde OpenAEC-release geldt de definitie van die release, ongeacht de volgorde van de imports. Definieert een ander document zo'n naam anders, dan worden de waarden aan de release getoetst en volgt één melding `SCHEMA_REDEFINED` per document, met de namen. Komen er meer versies van de release voor, dan beslist de nieuwste over elke naam die ze bevat; een naam die alleen in een oudere staat, houdt die definitie. Verschillen de versies echt over een naam, dan volgt één melding `SCHEMA_RELEASES_DIFFER` met de versies, de gebruikte versie en de namen. Een waarde die daar niet aan voldoet, blijft een fout. Twee documenten die verschillen over een naam die in geen release staat, geven `SCHEMA_CONFLICT`. Eén uitzondering: de release bevat een nieuwer IFCCAD-profiel dan onze tekenbladen. Brengt een pakket zelf een IFCCAD-profiel mee, dan geldt dat voor de `ifccad::`-namen; twee eigen profielen die verschillen, geven `SCHEMA_CONFLICT`.

Een pakket hoeft de release niet mee te leveren: de loader heeft er zelf een. Staat precies de geïmporteerde versie niet in het pakket en niet in de loader, dan toetst hij aan de nieuwste die er wel is en volgt één melding `SCHEMA_RELEASE_MISSING` met beide versies. Velden en `openaec::`-namen die deze versie niet kent, blijven dan ongecontroleerd staan. Elke andere import moet in het pakket zitten.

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

De viewer valideert onafhankelijk van de meegeleverde schema's de domeinvelden die hij gebruikt: eindpunten moeten analytische knopen zijn, hoeveelheidverwijzingen moeten hoeveelheden zijn en coördinaten moeten eindige getallen met de juiste dimensie zijn. Pakketinhoud wordt als tekst ontsmet bij SVG-opbouw. Verkeerde domeininvoer vervangt het geopende project niet.

De viewer noemt een node een bouwdeel (element) als hij `openaec::reference::elementRole` heeft, en anders als `bsi::ifc::class` een klasse is die IFC een element noemt. Dat zijn alle klassen onder `IfcElement` in IFC4.3, IFC4 en IFC2x3: wanden, vloeren, deuren, trappen, palen, leidingen, meubels, samenstellingen, terrein en grondlagen. Geen bouwdeel zijn:

- project, terrein (`IfcSite`), gebouw, bouwlaag en ruimte, en ook stramienen, annotaties, groepen en systemen;
- typen, want alleen het voorkomen telt;
- openingen, sparingen en andere `IfcFeatureElement`-klassen, en `IfcVirtualElement`: die hebben geen eigen vorm, maar veranderen die van een ander of geven alleen een grens aan.

De lijst staat in `viewer/src/ifc-classes.ts`. De naam van een bouwdeel is `openaec::label`, anders `bsi::ifc::prop::Name`, anders de naam waaronder hij in de boom hangt. Zijn bouwlaag is de dichtstbijzijnde node erboven met `openaec::spatial` (`kind: storey`) of klasse `IfcBuildingStorey`; de hoogte komt uit `elevationM` of `bsi::ifc::prop::RefElevation`. Liggen er twee even dichtbij, dan heeft hij geen bouwlaag; met een elementrol wordt het pakket dan geweigerd.

Een pakket opent op Overzicht als er een bouwdeel met vorm is, anders op het eerste tabblad dat er iets van kan tonen: tekeningen, ruimten, installaties, fundering, berekeningen, begroting of planning. Kan geen enkel tabblad iets tonen, dan wordt het pakket niet geopend en noemt de melding wat er wel in zit. Een begroting hoeft niet aan een model te hangen. Hoort haar hoeveelheid bij meer bouwdelen, dan moet de kostenpost zelf zeggen welk ze beprijst.

De vorm van een element is elke `usd::usdgeom::mesh` op de node zelf en op de nodes eronder, tot aan het volgende element; de vorm van een opening of ruimte hoort daar niet bij. De indices zijn driehoeken, zoals in het gedeelde schema; `faceVertexCounts` mag erbij staan. Elke `usd::xformop` op de weg erheen wordt toegepast: rijvectoren, verschuiving in de laatste rij, eerst de eigen plaatsing en dan die van de ouder. Hangt een node onder meer ouders, zoals de delen van een type onder elke instantie, dan staat hij op elke plek. Tekeningen (`ifccad::`) en `openaec::bounds` leest de viewer alleen in projectcoördinaten; een plaatsing daarvan wordt geweigerd, met de node erbij.


Het volledige gebouw gebruikt aanvullend het geregistreerde profiel `openaec-building:0.1`. Beide voorbeelden houden hetzelfde manifest-/importcontract. De gebouwviewer ondersteunt getrianguleerde geometrie en rechte IFCCAD-polylijnen met expliciete XY-identiteitsplaatsing; andere CAD-plaatsingen worden gemeld als niet ondersteund. Nieuwe domeinrecords worden op aanwezigheid gecontroleerd, zodat een aanwezig null-record niet alsnog in een paneel kan falen.
