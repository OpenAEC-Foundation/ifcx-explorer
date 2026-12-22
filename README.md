# IFCX Explorer

IFCX Explorer opent lokale IFCX-bestanden als lagen. Selecteer een object in de
lijst, tabel, tekening of 3D-weergave en volg de eigenschappen terug naar het
bestand, het type of de instantie. Je bestanden blijven op je computer.

## Snel beginnen

Installeer Rust met het doel `wasm32-unknown-unknown`, `wasm-pack`, Node
22.12+ en pnpm. Start in `viewer/` met `pnpm install --frozen-lockfile` en
`pnpm dev:inspect`. De eerste start bouwt [ifcx-core voor de browser](docs/reference/inspector-api.md#browserkern).
Open [de Explorer](http://127.0.0.1:5173/). De bestaande link `/inspect.html` blijft werken.

[Probeer de voorbeelden](docs/reference/losse-ifcx.md) of sleep meerdere
bestanden in het venster. Alleen de 3D-weergave heeft WebGL 2 nodig. De
[roadmap](docs/reference/roadmap.md) beschrijft de stappen van Hello Wall naar
het volledige Beatrixgebouw. De klassieke pakketviewer blijft beschikbaar
via `/beatrix.html` bij een volledige installatie.

## IFCX binnen OpenAEC

| Repository | Verantwoordelijkheid |
| --- | --- |
| [ifcx](https://github.com/OpenAEC-Foundation/ifcx) | De [architectuur](https://github.com/OpenAEC-Foundation/ifcx/tree/main/architecture) en de Rust-bibliotheek `ifcx-core` voor lezen, schrijven en laagcompositie. |
| [ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema) | Gedeelde domeinbegrippen en applicatiespecifieke definities, samen uitgegeven als [`openaec.ifcx`](https://github.com/OpenAEC-Foundation/ifcx-schema/releases). |
| **ifcx-explorer** (deze repository) | Het referentiegebouw, de viewer en de koppelingen met Studio’s waarmee we de afspraken in de praktijk toetsen. |

## Het referentieproject

**In uitvoering** · Bjorn Fidder werkt aan de aansluiting van Planner, Calc en Pile Plan op het gedeelde IFCX-schema. De [roadmap](docs/reference/roadmap.md) beschrijft wat je al kunt toetsen en welke afspraken nog openstaan.

De pakketviewer opent het **volledige referentiegebouw**: 2.848 bouwdelen op vier niveaus, met 37 bronruimten, installaties, materiaalopbouwen, fundering en zes sonderingen. Zes IFCCAD-bronbladen, hoeveelheden, voorbeeldbegroting, werkpakketten en berekeningen verwijzen naar diezelfde bouwdelen.

De bediening ondersteunt Nederlands en Engels. Standaard volgt de viewer de eerste ondersteunde browsertaal (anders Engels). **Instellingen** in de header groepeert taal en de vijf Blueprint-thema’s in één paneel. Taal biedt Automatisch, Nederlands en English; handmatige keuzes worden lokaal onthouden. Taalwissels behouden model, filters, selectie en Studio-frames. De referentieschool en de zes tekeningstitels hebben Engelse weergavenamen. Originele namen, gegevens en koppelingen in het IFCX-pakket blijven behouden. Calc volgt de keuze via zijn bestaande taal-API; de andere ingebouwde Studio’s hebben hun eigen taalinstellingen.

De constructieve voorbeeldweergave gebruikt nu funderingsbalken 1, 14, 16 en 19 uit het Beatrixdossier: bronbelastingen per traject, gekoppelde palen, krachten, verplaatsingen en 45 buigontwerprijen. [Herkomst, inventarisatie en grenzen](docs/reference/structural-output.md). De oude entreeberekening is uit het actuele pakket verwijderd.

Onder **Berekeningen** opent `CalcSheet-berekening openen` een lokaal CalcSheet-projectbestand (`.ifccalculation` of `.ifcx`) naast het pakket. Bij een geselecteerd bouwdeel toont de viewer de gekoppelde toetsing uit `ocss::blad::uitkomst`: norm, maatgevende UC (dimensieloos), invoer met eenheden en de status. Alleen `voldoet` geldt als voldoet; `geen_oordeel` en `niet_doorgerekend` heten *niet getoetst*. De koppeling loopt via `ocss::blad::elementen` (het IFCX-pad van het bouwdeel) of `ocss::element.toetsingen[].ref`. De uitkomst is de opgeslagen CalcSheet-uitkomst; de viewer rekent niet en schrijft niets terug. Opnieuw laden van een gewijzigd bestand toont de nieuwe uitkomst. De test `viewer/tests/calcsheet-check.test.ts` gebruikt funderingsbalk `/elements/0900886be4fa5a0fab2c5a3b2c6282be` uit het referentiemodel.

De berekeningenweergave bevat daarnaast **11 daglichttoetsen en 23 ventilatieregels**, gekoppeld aan ruimten en de bestaande OCS-tekeningen. Broninvoer en resultaten blijven alleen-lezen; kleine projectverschillen staan de demonstratie niet in de weg. Zie [daglicht, ventilatie en ruimtekoppelingen](docs/reference/daylight-ventilation.md).

Alle **37 ruimten** zijn bovendien met afgeleide relaties verbonden aan bestaande 3D-onderdelen. Ruimteselectie markeert een afgeleid ruimtevlak en de omringende onderdelen; gedeelde vloeren blijven neutraal en houden hun relaties. De getoonde oppervlakte blijft een bronwaarde; Focus en Isoleren werken op dezelfde groep. Vanuit een onderdeel kun je de verbonden ruimten en berekeningen openen. Zie [ruimten en gebouwonderdelen](docs/reference/room-components.md).

## Gedeelde IFCX-kern

De Explorer gebruikt de Rust-parser en het documentmodel van `ifcx-core`.
De [Inspector](compat/inspector-wasm/Cargo.toml) gebruikt revisie `9495134`.
De [Cargo-configuratie van de pakketviewer](Cargo.toml) verwijst naar [commit `ed94ae8`](https://github.com/OpenAEC-Foundation/ifcx/commit/ed94ae82e759d3d58ab7a6f7e10b1cbc4eb2992b).
De kern bewaart onbekende IFCX-velden en ondersteunt `null` in relaties.

Hier ontwikkelen we het experimentele pakketprofiel (`ifcx-project`), de generator
(`ifcx-reference`), de WASM-pakketbrug en de viewer.
Zie [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) voor de herkomst en licenties
van de meegeleverde codec- en CAD-afhankelijkheden.

Begroting, Planning en Fundering openen nu ook echte ingebouwde Calc-, Planner- en Pile Plan-panelen met native geconverteerde projecten. De panelen laden bij eerste gebruik en behouden documenten en bewerkingen bij tabwissels. Verbonden hoeveelheden, kostenposten, activiteiten en nieuwe palen selecteren nu het bijbehorende native gegeven in het paneel. Zie [ingebouwde Studio’s](docs/reference/embedded-studios.md) en [losse webapps en testaannamen](integrations/README.md).

## De klassieke Beatrix-viewer bouwen

Vereist: Rust, `wasm-pack`, de target `wasm32-unknown-unknown`, Node 22.12+ en pnpm. De browser moet WebGL ondersteunen.

```sh
wasm-pack build crates/ifcx-wasm --target web --release
cd viewer
pnpm install --frozen-lockfile
pnpm prepare:assets
pnpm dev
```

Open [de pakketviewer](http://127.0.0.1:5173/beatrix.html). Het voorbeeldpakket wordt meegeleverd. `Pakket openen` controleert een lokaal `.ifcx.zip`-pakket met dezelfde Rust-loader als de CLI. Gegevens worden niet geüpload. Na installatie/bouw worden alle fonts, logo's, code, schema's en voorbeeldgegevens lokaal geleverd.

Selecteer een onderdeel in 3D of in de projectboom. Filter op bronverdieping, categorie of naam; maak een horizontale snede of toon de palen. Focus en isoleren werken ook op samenstellingen. Tekenbladkeuze, begrotingsregels, werkpakketten, ruimtestaat, systeemleden en sonderingen staan in de domeinpanelen. Het grote pakket wordt in een aparte worker gecontroleerd; de eerste controle van het uitgebreide tekenpakket kan enkele minuten duren. De viewer ondersteunt dit experimentele referentieprofiel.

**Alles in beeld** kadert de zichtbare onderdelen vanuit je huidige kijkrichting. Het huisje bij de aanzichtkubus herstelt het vaste startaanzicht. Tekenbladen worden bij het openen opgehaald en blijven daarna in dezelfde Studio-werkruimte beschikbaar.

De standaardset bevat zes compacte bronbladen in **Open CAD Studio**: begane grond (BP-21), eerste verdieping (BP-22), dak (BP-23), palenplan (PP-21), constructieve plattegronden (CP-21) en doorsneden (BDS-21). Ze behouden oorspronkelijke gebouwlijnen, maatobjecten, teksten en modelkoppelingen voor de gekozen 2D-vensters; isometrieën en aparte renvooien blijven in de volledige bronvariant. Alle bronbladen delen één blijvende Studio-werkruimte; tekst-/maatbewerkingen en geopende documenten blijven tijdens bladwissels behouden. Bewerkingen worden niet automatisch naar IFCX teruggeschreven. Zie [compacte tekenbladen, archief en grenzen](docs/reference/connected-drawings.md). Het exacte grote voorbeeld is bewaard in [het volledige bronarchief](examples/archives/full-source-drawings/reference-school.ifcx.zip).

Het pakket wordt één keer ingelezen en volledig gecontroleerd op integriteit, schema's, verwijzingen en compositie. De bronworker bewaart daarna de gecontroleerde bestanden; de viewer ontvangt de projectgegevens en kleine tekenbeschrijvingen. Tekenbytes worden pas bij eerste gebruik opgevraagd. OCS valideert en importeert de IFCX-tekening één keer en levert zelf de bron-ID’s, echte CAD-objectnummers, papierlay-outs en importmeldingen terug. Er is geen afzonderlijke Explorer-proefimport meer in het tekenpaneel. De traditionele stateless WASM-functie blijft beschikbaar voor bestaande afnemers.

De vormgeving is gebaseerd op het gedeelde webpakket van OpenAEC-Blueprint: Licht, Donker, Blueprint en twee hoogcontrastthema's. Kies rechtsboven een thema; die keuze wordt lokaal onthouden. Ook de 3D-achtergrond, raster en selectiekleur volgen de Blueprint-tokens. Gedeelde componenten en fonts zijn met bronvermelding lokaal meegeleverd.

## Website-overdracht

De repo-specifieke bouwcommando’s, uitvoermappen, hostingvereisten en open publicatiepunten staan in [publication/README.md](publication/README.md). `pnpm build:site` maakt een schone website en uploadarchief; `pnpm verify:site` controleert de uitgiftebestanden. `pnpm check:publication` houdt de nog open licentie-/bronleveringspunten zichtbaar. De bouw publiceert niets.

## Toekomstige publicatie: vooraf verwerkt voorbeeld

Voorgenomen vervolgstap voor het publiceren van de website; deze route is nog niet geïmplementeerd. Doel is dat bezoekers het meegeleverde referentiegebouw snel kunnen bekijken, doordat het uitpakken, controleren en samenstellen van het IFCX-pakket al tijdens de websitebouw gebeurt.

De publicatiebouw moet hetzelfde pakket met dezelfde integriteits-, schema-, verwijzings-, compositie- en stale-controles verwerken als de huidige loader. Daaruit worden compacte webgegevens afgeleid: geometrie voor de eerste modelweergave, objectidentiteiten, belangrijkste eigenschappen en de benodigde relatie-indexen. De volledige huidige browserprojectie bevat ook veel CAD-detailgegevens; die integraal vooraf als één groot JSON-bestand meesturen zou het overdrachtsprobleem behouden. De beoogde webweergave verdeelt de gegevens daarom naar gebruik:

- Het compacte gebouwmodel en de belangrijkste eigenschappen laden eerst.
- Tekeningen, berekeningen en overige detailgegevens worden pas opgehaald wanneer nodig. De oorspronkelijke gecontroleerde IFCX-tekenbytes blijven beschikbaar voor de bestaande eenmalige import en validatie in OCS; Studio start bij het eerste tekengebruik en behoudt zijn geopende documenten.
- Versiegebonden bestanden kunnen via browsercache en eventueel een CDN worden hergebruikt. Een lokale projectcache voor volgende bezoeken moet gekoppeld zijn aan de pakketchecksum en de versies van profiel en webexport, zodat oude en nieuwe projectgegevens niet vermengen.
- Het oorspronkelijke `.ifcx.zip`-pakket blijft beschikbaar voor downloaden en openen in andere applicaties. Zelf gekozen lokale pakketten blijven de bestaande volledige laad- en controleroute gebruiken.

Deze webgegevens zijn een afgeleide van hetzelfde IFCX-project. Object-ID's, model-/CAD-koppelingen en bronchecksums moeten behouden blijven. Bij een gewijzigde bron of exporter wordt de webuitvoer opnieuw gegenereerd en als één samenhangende versie gepubliceerd. De statische tekenbronnen moeten ook zonder een actieve pakketworker opvraagbaar zijn; dit vraagt bij implementatie een bronvoorziening naast de huidige workerroute. Publicatie gebruikt uitsluitend de gecureerde referentiegegevens; de oorspronkelijke dossierstukken blijven buiten de website.

Downloaden, gegevens in de browser opbouwen en tekenen blijven nodig; een onmiddellijk zichtbaar model betekent geen gegarandeerd laadtijdloze website of direct geopende CAD-omgeving. Meet bij uitwerking de eerste bruikbare modelweergave, de eerste CAD-opening en herhaalbezoeken met en zonder cache. Vergelijk daarbij modelaantallen, bronversies en selecties in beide richtingen met het oorspronkelijke pakket. De huidige [laadverificatie](docs/reference/efficient-loading-verification.json) is de uitgangsmeting.

## Pakket genereren en controleren

Uitvoer staat in `examples/reference-school/`, met het bijbehorende `reference-school.ifcx.zip`-pakket. Grote IFCX-documenten zijn compacte JSON. Bestaande bestemmingen worden niet overschreven. De gebouwgenerator gebruikt een gecureerde openbare seed; originele projectdocumenten zijn niet nodig.

```sh
cargo run --release -p ifcx-reference -- generate-building path/to/new-project
# generate is eveneens een alias voor het volledige referentiegebouw.
cargo run -p ifcx-reference -- validate path/to/new-project
cargo run -p ifcx-reference -- package path/to/new-project path/to/new-project.ifcx.zip
cargo run -p ifcx-reference -- validate path/to/new-project.ifcx.zip
```

De generator levert dezelfde bytes bij herhaling. De ZIP heeft een vaste bestandsvolgorde en tijdstempels. Manifestchecksums dekken de exacte IFCX-bytes; afleidingen slaan bovendien de fingerprint van hun invoernodes op.

## Verificatie

```sh
cargo test --release --workspace -- --test-threads=1
python -m unittest discover -s tools/building_import -v
cd viewer
pnpm test
pnpm build
```

De viewertests laden het echte pakket via de gebouwde WASM-module. Voer dus eerst de stappen onder Bekijken uit. De optionele [IFCCAD-readerproef](compat/ifccad-check/README.md) toetst dezelfde tekening onafhankelijk.

## Afspraken en dekking

- [Pakketcontract en loadergrenzen](docs/reference/package-contract.md)
- [Volledig gebouw: dekking en applicatiekoppelingen](docs/reference/building-coverage.md)
- [Gebouwbronnen en curatie](docs/reference/building-sources.md)
- [Gebouwverificatie en beperkingen](docs/reference/building-verification.md)
- [Laadoptimalisatie: meetresultaten en native verificatie](docs/reference/efficient-loading-verification.json)
- [Beganegrondtekening en ingesloten Open CAD Studio](docs/reference/ground-drawing.md)
- [Inhoud, herkomst, dekking en vervolgstappen](docs/reference/slice-coverage.md)
- [Modelleerprincipes voor gedeelde objecten en verwijzingen](https://github.com/OpenAEC-Foundation/ifcx/blob/main/architecture/modelling-principles.md)
- [Bronnen en overgenomen assets](THIRD_PARTY_NOTICES.md)

De IFCX-envelop volgt het onderzochte IFC5-alpha-checkpoint. De container en `openaec::`-betekenissen zijn OpenAEC-voorstellen. Bronresultaten zijn getranscribeerd, niet herberekend. Kosten en planningsdatums zijn expliciet fictief. Originele projectdocumenten worden niet meegeleverd.

## Licentie

De eigen Explorer-code en bijbehorende documentatie zijn beschikbaar onder
**MIT OR LGPL-3.0-or-later**, naar keuze van de gebruiker. Zie [LICENSE](LICENSE),
[MIT](LICENSE-MIT), [LGPL3](LICENSE-LGPL-3.0) en de bijbehorende
[GPL3-tekst](COPYING-GPL-3.0).

Meegeleverde Studio's, externe broncode, schema's, fonts en Blueprint-materialen
houden hun eigen licenties. Deze verklaring wijzigt die rechten niet.
Zie [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Het oorspronkelijke private projectdossier maakt geen deel uit van deze licentieverlening.
