# IFCX Explorer

IFCX Explorer opent lokale IFCX-bestanden als lagen. Selecteer een object in de
lijst, tabel, tekening of 3D-weergave en volg de eigenschappen terug naar het
bestand, het type of de instantie. Je bestanden blijven op je computer.

## Snel beginnen

Installeer Rust met het doel `wasm32-unknown-unknown`, `wasm-pack`, Node
22.12+, Python 3.12+ en pnpm. Start in `viewer/` met `pnpm install --frozen-lockfile` en
`pnpm dev:inspect`. De eerste start bouwt [ifcx-core voor de browser](docs/reference/inspector-api.md#browserkern).
Open [de Explorer](http://127.0.0.1:5173/). De bestaande link `/inspect.html` blijft werken.

[Probeer de voorbeelden](docs/reference/losse-ifcx.md) of sleep meerdere
bestanden in het venster. Alleen de 3D-weergave heeft WebGL 2 nodig.

De Explorer opent standaard **Beatrix** in 3D. Het pakket bevat
het 3D-model, de plattegrond van de begane grond, een fictief palenplan, de voorbeeldplanning en
de begroting met fictieve tarieven. De oude link `/beatrix.html` opent hetzelfde voorbeeld.
Met `/?example=voorbeeld.ifcx` open je direct het kleine wandvoorbeeld.
De [roadmap](docs/reference/roadmap.md) beschrijft de volgende stappen.

## IFCX binnen OpenAEC

| Repository | Verantwoordelijkheid |
| --- | --- |
| [ifcx](https://github.com/OpenAEC-Foundation/ifcx) | De [architectuur](https://github.com/OpenAEC-Foundation/ifcx/tree/main/architecture) en de Rust-bibliotheek `ifcx-core` voor lezen, schrijven en laagcompositie. |
| [ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema) | Gedeelde domeinbegrippen en applicatiespecifieke definities, samen uitgegeven als [`openaec.ifcx`](https://github.com/OpenAEC-Foundation/ifcx-schema/releases). |
| **ifcx-explorer** (deze repository) | Het referentiegebouw, de viewer en de koppelingen met Studio’s waarmee we de afspraken in de praktijk toetsen. |

## Oorspronkelijk referentieproject en regressietests

**In uitvoering** · Bjorn Fidder werkt aan de aansluiting van Planner, Calc en Pile Plan op het gedeelde IFCX-schema. De [roadmap](docs/reference/roadmap.md) beschrijft wat je al kunt toetsen en welke afspraken nog openstaan.

De lokale testomgeving voor het oorspronkelijke pakket opent het **volledige referentiegebouw**: 2.848 bouwdelen op vier niveaus, met 37 bronruimten, installaties, materiaalopbouwen, fundering en zes sonderingen. Zes IFCCAD-bronbladen, hoeveelheden, voorbeeldbegroting, werkpakketten en berekeningen verwijzen naar diezelfde bouwdelen.

De bediening ondersteunt Nederlands en Engels. Standaard volgt de viewer de eerste ondersteunde browsertaal (anders Engels). **Instellingen** in de header groepeert taal en de vijf Blueprint-thema’s in één paneel. Taal biedt Automatisch, Nederlands en English; handmatige keuzes worden lokaal onthouden. Taalwissels behouden model, filters, selectie en Studio-frames. De referentieschool en de zes tekeningstitels hebben Engelse weergavenamen. Originele namen, gegevens en koppelingen in het IFCX-pakket blijven behouden. Calc volgt de keuze via zijn bestaande taal-API; de andere ingebouwde Studio’s hebben hun eigen taalinstellingen.

De constructieve voorbeeldweergave gebruikt nu funderingsbalken 1, 14, 16 en 19 uit het Beatrixdossier: bronbelastingen per traject, gekoppelde palen, krachten, verplaatsingen en 45 buigontwerprijen. [Herkomst, inventarisatie en grenzen](docs/reference/structural-output.md). De oude entreeberekening is uit het actuele pakket verwijderd.

Onder **Berekeningen** opent `CalcSheet-berekening openen` een lokaal CalcSheet-projectbestand (`.ifccalculation` of `.ifcx`) naast het pakket. Bij een geselecteerd bouwdeel toont de viewer de gekoppelde toetsing uit `ocss::blad::uitkomst`: norm, maatgevende UC (dimensieloos), invoer met eenheden en de status. Alleen `voldoet` geldt als voldoet; `geen_oordeel` en `niet_doorgerekend` heten *niet getoetst*. De koppeling loopt via `ocss::blad::elementen` (het IFCX-pad van het bouwdeel) of `ocss::element.toetsingen[].ref`. De uitkomst is de opgeslagen CalcSheet-uitkomst; de viewer rekent niet en schrijft niets terug. Opnieuw laden van een gewijzigd bestand toont de nieuwe uitkomst. De test `viewer/tests/calcsheet-check.test.ts` gebruikt funderingsbalk `/elements/0900886be4fa5a0fab2c5a3b2c6282be` uit het referentiemodel.

De berekeningenweergave bevat daarnaast **11 daglichttoetsen en 23 ventilatieregels**, gekoppeld aan ruimten en de bestaande OCS-tekeningen. Broninvoer en resultaten blijven alleen-lezen; kleine projectverschillen staan de demonstratie niet in de weg. Zie [daglicht, ventilatie en ruimtekoppelingen](docs/reference/daylight-ventilation.md).

Alle **37 ruimten** zijn bovendien met afgeleide relaties verbonden aan bestaande 3D-onderdelen. Ruimteselectie markeert een afgeleid ruimtevlak en de omringende onderdelen; gedeelde vloeren blijven neutraal en houden hun relaties. De getoonde oppervlakte blijft een bronwaarde; Focus en Isoleren werken op dezelfde groep. Vanuit een onderdeel kun je de verbonden ruimten en berekeningen openen. Zie [ruimten en gebouwonderdelen](docs/reference/room-components.md).

## Gedeelde IFCX-kern

De Explorer gebruikt de Rust-parser en het documentmodel van `ifcx-core`.
De [Inspector](compat/inspector-wasm/Cargo.toml) gebruikt `ifcx-core` en
`ifcx-storage` uit [dezelfde revisie](https://github.com/OpenAEC-Foundation/ifcx/tree/f3a53143ce0c95eb2307407d58996f3b1d2cd79f).
Zie [Beatrix met sections](docs/reference/roadmap.md#sections-in-één-ifcx-bestand) voor de lokale proef.
De [Cargo-configuratie van de pakketviewer](Cargo.toml) verwijst naar [commit `ed94ae8`](https://github.com/OpenAEC-Foundation/ifcx/commit/ed94ae82e759d3d58ab7a6f7e10b1cbc4eb2992b).
De kern bewaart onbekende IFCX-velden en ondersteunt `null` in relaties.

Hier ontwikkelen we het experimentele pakketprofiel (`ifcx-project`), de generator
(`ifcx-reference`), de WASM-pakketbrug en de viewer.
Zie [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) voor de herkomst en licenties
van de meegeleverde codec- en CAD-afhankelijkheden.

Begroting, Planning en Fundering openen nu ook echte ingebouwde Calc-, Planner- en Pile Plan-panelen met native geconverteerde projecten. De panelen laden bij eerste gebruik en behouden documenten en bewerkingen bij tabwissels. Verbonden hoeveelheden, kostenposten, activiteiten en nieuwe palen selecteren nu het bijbehorende native gegeven in het paneel. Zie [ingebouwde Studio’s](docs/reference/embedded-studios.md) en [losse webapps en testaannamen](integrations/README.md).

## Lokale regressietests voor de oude pakketviewer

Vereist: Rust, `wasm-pack`, de target `wasm32-unknown-unknown`, Node 22.12+ en pnpm. De browser moet WebGL ondersteunen.

```sh
wasm-pack build crates/ifcx-wasm --target web --release
cd viewer
pnpm install --frozen-lockfile
pnpm prepare:assets
pnpm dev
```

Open [de lokale testpagina](http://127.0.0.1:5173/tests/package-harness.html). Deze pagina blijft buiten de website. Het voorbeeldpakket wordt meegeleverd. `Pakket openen` controleert een lokaal `.ifcx.zip`-pakket met dezelfde Rust-loader als de CLI. Gegevens worden niet geüpload. Na installatie/bouw worden alle fonts, logo's, code, schema's en voorbeeldgegevens lokaal geleverd.

Selecteer een onderdeel in 3D of in de projectboom. Filter op bronverdieping, categorie of naam; maak een horizontale snede of toon de palen. Focus en isoleren werken ook op samenstellingen. Tekenbladkeuze, begrotingsregels, werkpakketten, ruimtestaat, systeemleden en sonderingen staan in de domeinpanelen. Het grote pakket wordt in een aparte worker gecontroleerd; de eerste controle van het uitgebreide tekenpakket kan enkele minuten duren. De viewer ondersteunt dit experimentele referentieprofiel.

**Alles in beeld** kadert de zichtbare onderdelen vanuit je huidige kijkrichting. Het huisje bij de aanzichtkubus herstelt het vaste startaanzicht. Tekenbladen worden bij het openen opgehaald en blijven daarna in dezelfde Studio-werkruimte beschikbaar.

De standaardset bevat zes compacte bronbladen in **Open CAD Studio**: begane grond (BP-21), eerste verdieping (BP-22), dak (BP-23), palenplan (PP-21), constructieve plattegronden (CP-21) en doorsneden (BDS-21). Ze behouden oorspronkelijke gebouwlijnen, maatobjecten, teksten en modelkoppelingen voor de gekozen 2D-vensters; isometrieën en aparte renvooien blijven in de volledige bronvariant. Alle bronbladen delen één blijvende Studio-werkruimte; tekst-/maatbewerkingen en geopende documenten blijven tijdens bladwissels behouden. Bewerkingen worden niet automatisch naar IFCX teruggeschreven. Zie [compacte tekenbladen, archief en grenzen](docs/reference/connected-drawings.md). Het exacte grote voorbeeld is bewaard in [het volledige bronarchief](examples/archives/full-source-drawings/reference-school.ifcx.zip).

Het pakket wordt één keer ingelezen en volledig gecontroleerd op integriteit, schema's, verwijzingen en compositie. De bronworker bewaart daarna de gecontroleerde bestanden; de viewer ontvangt de projectgegevens en kleine tekenbeschrijvingen. Tekenbytes worden pas bij eerste gebruik opgevraagd. OCS valideert en importeert de IFCX-tekening één keer en levert zelf de bron-ID’s, echte CAD-objectnummers, papierlay-outs en importmeldingen terug. Er is geen afzonderlijke Explorer-proefimport meer in het tekenpaneel. De traditionele stateless WASM-functie blijft beschikbaar voor bestaande afnemers.

De vormgeving is gebaseerd op het gedeelde webpakket van OpenAEC-Blueprint: Licht, Donker, Blueprint en twee hoogcontrastthema's. Kies rechtsboven een thema; die keuze wordt lokaal onthouden. Ook de 3D-achtergrond, raster en selectiekleur volgen de Blueprint-tokens. Gedeelde componenten en fonts zijn met bronvermelding lokaal meegeleverd.

## Website-overdracht

De repo-specifieke bouwcommando’s, uitvoermappen, hostingvereisten en open publicatiepunten staan in [publication/README.md](publication/README.md). `pnpm build:site` maakt een schone website en uploadarchief; `pnpm verify:site` controleert de uitgiftebestanden. `pnpm check:publication` houdt de nog open licentie-/bronleveringspunten zichtbaar. De bouw publiceert niets.

## Beatrix als projectpakket

[De generator](viewer/scripts/beatrix.py) leest `examples/reference-school.ifcx.zip`
en de [gecontroleerde aanvullingen](docs/reference/beatrix-work.md). Hij maakt
`viewer/generated/beatrix/beatrix.ifcx.zip` met manifest, offline schema en negen gegevenslagen.
[De sections-generator](viewer/scripts/beatrix_sections.py) maakt hiervan het standaardvoorbeeld
`Beatrix.ifcx` met tien sections. De ZIP blijft beschikbaar onder **Voorbeelden**.
Het oorspronkelijke archief blijft ongewijzigd. Zie [gebruik en grenzen](docs/reference/losse-ifcx.md#beatrix).

## Oorspronkelijk pakket genereren en controleren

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
