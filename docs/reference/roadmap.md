# Roadmap voor het gedeelde IFCX-schema

**In uitvoering · Bjorn Fidder · 22 december 2026**

Bjorn werkt aan de aansluiting van Planner, Calc en Pile Plan in IFCX Explorer.
Stem wijzigingen aan deze koppelingen af via [Explorer #6](https://github.com/OpenAEC-Foundation/ifcx-explorer/issues/6).
Het doel is dat je bij een bouwdeel kunt zien welke gegevens andere applicaties eraan koppelen en hun bron kunt volgen.

## Nu in ontwikkeling

Bjorn ontwikkelt [een lichte viewer voor losse IFCX-bestanden](losse-ifcx.md).
Je opent één of meer bestanden zonder ZIP of 3D-model. De viewer voegt
[actieve lagen](losse-ifcx.md#werken-met-lagen) op hetzelfde pad samen.
Bij elke eigenschap zie je het bronbestand en eventuele overschreven
waarden. De volgorde is aanpasbaar. De controles gebruiken onder meer
het gedeelde raampad uit `ifcx` en de brandwerendheidslagen van Hello Wall.
De [vergelijking van type en instantie](losse-ifcx.md#type-en-instantie-vergelijken)
laat zien waarom één raam R30 erft en het andere een eigen R60 heeft.
De import herkent IFCX aan de inhoud, ook bij programma-eigen extensies.
De voorbeelden uit `ifcx-schema` zijn de eerste praktijktest. Het huis toont
negen verschillen met de huidige definities. De [inventarisatie](losse-ifcx.md#wat-het-huisvoorbeeld-laat-zien)
maakt die bespreekbaar met de schemabeheerders.

De lichte viewer werkt zelfstandig. De pakketviewer houdt de Studio’s
beschikbaar voor bewerken en teruglezen. We willen per werkproces bepalen
wanneer een aparte app nodig is en wat Explorer zelf moet tonen.

### Besluit voor de browserkern

De definitieve Explorer gaat `ifcx-core` uit de [IFCX-repository](https://github.com/OpenAEC-Foundation/ifcx)
via WebAssembly (WASM) gebruiken om documenten te lezen en bijdragen per pad
samen te voegen. De [TypeScript-lezer](../../viewer/src/inspect/document.ts)
is tijdelijk. Daarmee kunnen we de interface nu zonder Rust-build ontwikkelen.

Bij de overstap blijft de kern los van de referentieschool en de Studio’s
te laden. Explorer toont zowel het samengestelde object als de oorspronkelijke
bijdragen. We toetsen dit met de [schemavoorbeelden](losse-ifcx.md) en
[Hello Wall](losse-ifcx.md#eén-object-met-meerdere-bijdragen). In de geteste
versie van Hello Wall leveren 62 bijdragen 27 objecten op. Alle zeven
bijdragen aan de wand moeten onder **Bron** afzonderlijk te bekijken blijven.
Ook de overerving, de uitzondering voor één raam en de herkomst van beide
waarden moeten via de kern beschikbaar zijn voordat we de tijdelijke
samenvoeglogica in TypeScript verwijderen.

### Referentiegebouw en Studio’s

De referentieschool blijft het praktijkvoorbeeld. De generator en de viewer
gebruiken dezelfde [zes definities](../../crates/ifcx-reference/schemas/studios.json)
uit [OpenAEC v2026.52.0](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.0).
In **Instellingen** staat de versie die Explorer voor deze drie koppelingen gebruikt.
De ingesloten Studio’s blijven hun eigen bestanden openen en opslaan.

| Studio | Wat we nu aansluiten | Hoe je dat controleert |
| --- | --- | --- |
| Planner | Een activiteit verwijst via `predecessor` naar haar voorganger. De koppeling met ingeplande bouwdelen blijft apart. | Controleer 22 activiteiten, 5 volgorderelaties en 2.703 bouwdeelkoppelingen. Een dubbel vermelde koppeling telt één keer per activiteit. |
| Calc | Een post verwijst via `quantity` naar een hoeveelheid. Zonder rechtstreekse kostenkoppeling volgt Explorer die hoeveelheid naar één eenduidig bouwdeel. | Open **Hoeveelheid** en **Kostenpost** bij hetzelfde bouwdeel. Beide leiden naar dezelfde regel. De voorbeeldbegroting telt 2.703 posten en € 397.443,12 aan fictieve directe kosten. |
| Pile Plan | De kaartweergave verwijst via `plan` naar het palenplan. Het plan mag een ander pad hebben. Bij meerdere plannen moet eerst een keuze mogelijk worden. | Controleer 36 belastingspunten, 6 indicatief geplaatste sonderingen en 108 fictieve draagkrachten. De 35 bestaande palen blijven context. |

De [technische uitleg](embedded-studios.md) beschrijft de offline selectie en de controles.
Het pakket behoudt zijn bestaande schema-ID’s, importvolgorde en bronbestanden.
De zes definities zijn geen verklaring dat het volledige pakket aan één schemarelease voldoet.

## Volgende stappen en open keuzes

1. **Verwijzingen per domein.** Volgens de [IFCX-architectuur](https://github.com/OpenAEC-Foundation/ifcx/blob/c9965d6/architecture/modelling-principles.md)
   verwijst een afhankelijk object naar wat het gebruikt. Explorer kan de omgekeerde
   richting afleiden. Onderzoek per relatie of een benoemd veld de algemene lijst
   `openaec::links` kan vervangen. Voor `schedules` en `quantifies` gebruiken we de
   bestaande relaties nog. Houd oude pakketten leesbaar.
2. **Eén werkzaamheid, twee disciplines.** Probeer zes palen te laten heien op
   twee dagen, met één begrotingspost voor het heien en een aparte voor het leveren.
   Controleer dat verplaatsen van een activiteit de hoeveelheid en kosten niet
   verandert. Een eigen identiteit voor de werkzaamheid (`Work`) is een
   [voorstel](https://github.com/OpenAEC-Foundation/ifcx-schema/issues/1).
3. **Schema’s per domein.** Laat de betrokken teams de experimentele
   [Explorer-definities](https://github.com/OpenAEC-Foundation/ifcx-schema/issues/2)
   beoordelen. Toets bij een nieuwe release onder meer de Calc-regels en de
   planweergave van Pile Plan. Gebruik de vastgezette release totdat die toets slaagt.
4. **Versie van een gekozen bestand.** De losse viewer volgt de
   [OpenAEC-release per import](losse-ifcx.md#hoe-de-proef-het-schema-gebruikt)
   en toont de bron per definitie. De [vergelijking per laag](losse-ifcx.md#schemaversies-per-laag-vergelijken)
   bouwt de veldtabel rechtstreeks op uit de schema’s. Zo zijn ook de
   definities van nieuwe applicaties te inspecteren zonder de Studio in te bouwen.
   Elke [website-uitgifte](../../publication/README.md#vaste-schemaregel-voor-iedere-explorer-release)
   levert de twee nieuwste stabiele schemareleases mee. Overige versies haalt
   de viewer op aanvraag op. Bij een afwijkende header gaat de import voor.
   Pas deze versieherkenning ook toe bij het openen van een pakket.
5. **IFCCAD.** Behoud de zes tekenbladen op profiel 0.1.0. Het gedeelde schema
   bevat profiel 0.15.0. Tien van de 37 oude definities krijgen alleen optionele
   velden erbij, zes veranderen verder en `ifccad::symbolSource` ontbreekt.
   Beproef eenvoudige omzettingen apart. Wacht voor blokken, overerving en
   objectidentiteit op het [IFCCAD-experiment](https://github.com/OpenAEC-Foundation/ifccad/tree/ifcx-block-inheritance/examples/experiments/ifcx-blocks).
   Controleer daarna elk blad in de native lezer en vergelijk de modelkoppelingen.

## Waar hoort een wijziging?

- [ifcx](https://github.com/OpenAEC-Foundation/ifcx) beschrijft identiteit, compositie en conformiteitsproeven.
- [ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema) beheert gedeelde definities, eenheden en verwijzingsdoelen.
- Explorer beheert de voorbeeldpakketten, navigatie en overdracht naar de Studio’s.
  Persoonlijke weergavevoorkeuren blijven in de applicatie.
