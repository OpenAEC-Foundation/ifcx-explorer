# Roadmap voor IFCX Explorer en het gedeelde schema

**In uitvoering · Bjorn Fidder · 23 december 2026**

Bjorn werkt aan de aansluiting van Planner, Calc en Pile Plan in IFCX Explorer.
Stem wijzigingen aan deze koppelingen af via [Explorer #6](https://github.com/OpenAEC-Foundation/ifcx-explorer/issues/6).
Het doel is dat je bij een bouwdeel kunt zien welke gegevens andere applicaties eraan koppelen en hun bron kunt volgen.

## Richting voor de Inspector

De standaardingang `/` opent Beatrix in de 3D-weergave van de Inspector.
`/inspect.html` blijft werken. Gebruikers kunnen lokale IFCX-bestanden
onderzoeken zonder installatie, account of upload. De interface groeit mee met
de attributen, veldtypen en verwijzingen in het geopende model. Voor bewerkingen
willen we de bijbehorende Studio apart kunnen openen.
De oude link `/beatrix.html` opent het gebouw in de Inspector. De oorspronkelijke
pakketviewer wordt alleen nog gebruikt voor lokale regressietests.

### Sections in één IFCX-bestand

De Inspector leest het experimentele OpenAEC-profiel 0.1 met
`ifcx-storage` via WASM. **Openen** en slepen herkennen ZIP aan de inhoud,
ook bij `.ifcx`. Beatrix opent standaard met negen lagen en tien sections. Een
applicatie die alleen IFCX als JSON leest, kan deze proefbestanden nog
niet openen. Cargo haalt de opslaglezer en het
[testvoorbeeld](https://github.com/OpenAEC-Foundation/ifcx/tree/f3a53143ce0c95eb2307407d58996f3b1d2cd79f/examples/sections)
uit dezelfde vastgezette revisie als `ifcx-core`.

De build maakt `viewer/generated/beatrix/Beatrix.ifcx` met
`python viewer/scripts/beatrix_sections.py`. Onder **Voorbeelden** staat
ook de oorspronkelijke ZIP als compatibiliteitsdownload.
Open [Beatrix met sections](http://127.0.0.1:5173/?example=beatrix-sections)
in de lokale ontwikkelviewer of sleep het bestand naar de Explorer.

Klik op **Beatrix.ifcx** onder **Lagen** voor het overzicht van alle sections of kies
direct een sectionnummer onder de naam van een laag. Het
getal ernaast telt bijdragen, ook als hetzelfde object meermaals voorkomt.
Zoek op naam, pad of attribuut. Klik een resultaat aan om het samengestelde
object te bekijken. De herkomst van een eigenschap toont het bestand, de
laag, de section en de positie van de bijdrage binnen beide.

In Beatrix horen S2 (basis van de plattegrond) en S3 (maatvoering, tekst
en stijlen) bij dezelfde tekenlaag. S4 verbindt de lijnen met de projectie.
Een funderingspaal kan eigenschappen uit S1 (gebouwmodel) en S9 (palenplan)
combineren. Het ingebedde schema telt apart. Alleen de laag bepaalt de
voorrang. Het hele pakket wordt ingelezen. Selectief laden en wegschrijven
zijn vervolgonderzoek.

### Planning en begroting in het projectpakket

De Inspector toont **Planning** bij `openaec::planning::activity` en
**Begroting** bij geprijsde `openaec::cost::estimateItem`-posten. Beide
weergaven lezen de actieve lagen. De taakbalk eindigt op de dag vóór
`endExclusive`. Bij een post verwijst `quantity` naar de gemeten hoeveelheid
en `openaec::quantity.element` naar het bouwdeel. Een taak en een post
vinden elkaar via `openaec::work::reference`. Ook als meerdere taken
hetzelfde werk delen, telt de post maar één keer. De prijs op de Calc-regel
en de totalen van hoofdstukken en middelen tellen niet nogmaals mee.

Kies **Voorbeelden → Beatrix**. De [uitleg bij het pakket](beatrix-work.md)
beschrijft de herkomst van de tekening, planning en begroting.

### Architectuur

1. **Eén selectie voor alle weergaven.** Een objectpad verbindt lijst, tabel,
   eigenschappen, relaties, tekening, 3D en bron. Elke weergave gebruikt dezelfde
   actieve lagen en toont de herkomst van de selectie. Ook in een los venster
   volgen [gekoppelde selecties](losse-ifcx.md#gekoppelde-selectie) de
   expliciete relaties tussen bouwdelen, tekenlijnen, maten, palen,
   planning en begroting. De eigenschappen blijven bij het gekozen object.
2. **Lokale leesopdrachten.** De [Inspector API](inspector-api.md) levert gegevens
   aan de weergaven. De eerste toepassingen zijn de objectlijst, de tabel en de 3D-weergave.
   De [Project API van IFCX](https://github.com/OpenAEC-Foundation/ifcx/blob/d8ec3f6a3e6fc4a116d2408fc3ed4dbdeec5d6bf/architecture/project-api.md)
   is de beoogde bron voor lagen, samengestelde waarden
   en hun herkomst. Bewerkingen en opslag blijven bij de projectlaag. De leesopdrachten
   kunnen later ook worden gebruikt voor [CLI, MCP en HTTP](https://github.com/OpenAEC-Foundation/ifcx-explorer/issues/7).
3. **Browserkern.** De Inspector gebruikt `ifcx-core` via WASM.
   Laat uiteindelijk een Web Worker de modelsessie beheren en geef per vraag alleen
   het benodigde resultaat door. Houd de kern en het schema los van de renderers.
4. **Tekeningen en 3D.** Laad alleen de weergaven die de bestanden nodig hebben.
   Onderstaande proeven bepalen wanneer de referentieschool in de Inspector bruikbaar is.
5. **Distributie.** Maak de webapp na een offline proef installeerbaar als PWA.
   Overweeg Tauri voor lokale projectmappen, bestandsassociaties of grotere modellen
   zodra die functies nodig zijn. Gebruik dan dezelfde webinterface en een native
   Rust-kern. De browser blijft zelfstandig bruikbaar.

### Van een tekening naar het Beatrixgebouw

| Stap | Wat we willen kunnen aantonen |
| --- | --- |
| 2D | De huidige schets van het IFCCAD-huis uitbreiden met tekenbladen, eenheden en plaatsingen. Een geselecteerde lijn moet naar de juiste bronbijdrage leiden. |
| 3D | Begin met Hello Wall. Controleer mesh, plaatsingsmatrices en herhaalde instanties. Selectie van de twee ramen moet hun verschillende brandwerendheid tonen. Meld ontbrekende geometrie en niet ondersteunde transformaties. |
| Gecombineerde proef | Open de [gecureerde referentieschool uit het Beatrixdossier](building-sources.md) standaard. Volg een gekoppeld bouwdeel vanaf een tekenblad naar het 3D-model, de tabel en zijn bron. Controleer dat de selectie na een laagwijziging geldig blijft en dat directe links naar kleinere voorbeelden geen Beatrix-pakket of Studio downloaden. |

De eerste 3D-proef werkt met [Hello Wall](losse-ifcx.md). Selectie van de
twee ramen toont R30 van het type en R60 van de instantie.

In [Beatrix](losse-ifcx.md#beatrix) staan het proefpalenplan, de planning, begroting en plattegrond
van de begane grond naast het model in één pakket. De 2.848 bouwdelen
behouden hun objectpaden en verdiepingen. Voor 2.746 objecten bevat het archief
eigen geometrie. De Inspector toont die per niveau of voor het hele gebouw.

Controleer als volgende stap de laadtijd en het geheugengebruik per verdieping.
Beproef daarna de volgende plattegrond met de gedeelde projectiedefinities.
Controleer de bronverwijzingen bij een gewijzigde projectie. Houd de oorspronkelijke
privédocumenten buiten de viewer.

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

De lichte viewer werkt zelfstandig. De lokale testomgeving houdt de Studio’s
beschikbaar voor bewerken en teruglezen. We willen per werkproces bepalen
wanneer een aparte app nodig is en wat Explorer zelf moet tonen.

### Besluit voor de browserkern

De [WASM-adapter](../../compat/inspector-wasm/src/lib.rs) leest de lagen en voegt
ze per pad samen met `ifcx-core`. De tweede lezer en de keuze via de URL zijn
verwijderd. TypeScript koppelt de bronvolgorde, overerving en bijdragen aan
de samengestelde waarden. De volgende stap is deze informatie uit de gedeelde
Project API te betrekken. Behoud daarbij de regressieproef met 62 bijdragen,
27 objecten en zeven afzonderlijke wandbijdragen uit Hello Wall.

### Referentiegebouw en Studio’s

Het volledige referentiearchief importeert het hele gedeelde schema uit
[OpenAEC v2026.52.1](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.1).
Het Beatrix-pakket komt daaruit en gebruikt voorlopig het
[ontwikkelschema](beatrix-work.md#plattegrond-en-schema). In **Instellingen** van de lokale testpagina
staat de versie van Explorer, bij **IFCX-gegevens** die van het geopende pakket.
De ingesloten Studio’s blijven hun eigen bestanden openen en opslaan.

| Studio | Wat we nu aansluiten | Hoe je dat controleert |
| --- | --- | --- |
| Planner | Een eigen object `openaec::planning::sequence` verbindt een activiteit met haar voorganger. De koppeling met ingeplande bouwdelen blijft apart. | Controleer 22 activiteiten, 5 volgorderelaties en 2.703 bouwdeelkoppelingen. Een dubbel vermelde koppeling telt één keer per activiteit. |
| Calc | Een post verwijst via `quantity` naar een hoeveelheid. Zonder rechtstreekse kostenkoppeling volgt Explorer die hoeveelheid naar één eenduidig bouwdeel. | Open **Hoeveelheid** en **Kostenpost** bij hetzelfde bouwdeel. Beide leiden naar dezelfde regel. De voorbeeldbegroting telt 2.703 posten en € 397.443,12 aan fictieve directe kosten. |
| Pile Plan | De kaartweergave verwijst via `plan` naar het palenplan. Het plan mag een ander pad hebben. Bij meerdere plannen moet eerst een keuze mogelijk worden. | Controleer 36 belastingspunten, 6 indicatief geplaatste sonderingen en 108 fictieve draagkrachten. De 35 bestaande palen blijven context. |

De [technische uitleg](embedded-studios.md) beschrijft het meegeleverde schema en de controles.
De tekenbladen volgen nog IFCCAD-profiel 0.1.0; al het andere volgt de genoemde release.

Van de 296 lege openingen hebben er 44 een maat en van de 25 deuren 23 een draairichting,
[gemeten](../../tools/building_import/openings.py) in de vormen en plattegronden die hier staan.
De rest is daar niet uit te bepalen en vraagt het oorspronkelijke IFC-model.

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
   Bij het openen van een pakket volgt ook de pakketviewer de versie uit de import.
   Heeft hij die release niet, dan controleert hij met de nieuwste die hij wel heeft en meldt dat.
   De regels staan in het [pakketcontract](package-contract.md).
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
