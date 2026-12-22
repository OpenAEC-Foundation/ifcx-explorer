# OpenAEC IFCX Explorer: bronpakket

De website biedt `/legal/ifcx-source.tar.gz` aan, met de bijbehorende omvang en SHA-256 in `/legal/source-report.json`. Deze download wordt samen met dezelfde website-uitgifte gepubliceerd. Er is geen GitHub-login nodig. Het pakket bevat geen Git-geschiedenis, toegangssleutels, lokale omgevingsbestanden of oorspronkelijke Beatrixdocumenten.

## Inhoud

- `sources/native-source/`: Open CAD Studio op `aedf475c97463213bd654ae96da8454eb0d7aac9`, met onze vastgelegde OCS-patch en exacte Cargo.lock.
- `sources/document-source/`: OpenCADDocument op `8e2d60952880066365caba6597762f89999400dd`, met de native importkoppelingen uit onze Document-patch.
- `sources/calc/`, `sources/planner/`, `sources/pile/`: de exacte revisies uit `reference/integrations/pins.json`, met toegepaste patches en de gedeelde frame-ontvanger. Calc bevat de upstream LGPL-3.0-only-licentie, de bijbehorende GPL-tekst en product-/Blueprintnotices. De exacte herkomst staat in de referentiebron.
- `reference/`: broncode van deze viewer en WASM-brug, lockfiles, integratie-/bouwscripts, licenties, Blueprint-webassets en het gecureerde openbare voorbeeld. Oorspronkelijke dossierstukken en de grote tekeningenarchieven zijn uitgesloten. De private `ifcx-core`-revisie staat als bron in `reference/cargo-vendor/` en vereist hiervoor geen private GitHub-toegang.
- `cargo-vendor/` binnen OCS, Pile en de referentie: afzonderlijke exacte Rust-afhankelijkheden en bronvervangingsconfiguraties. Dit bewaart ook verschillende revisies van bibliotheken met hetzelfde versienummer.
- `npm/`: de browserbibliotheken als originele npm-pakketten uit de drie native lockfiles, met integriteitscontrole en downloadherkomst in `npm/index.json`. Ingebundelde dependencies blijven in hun bovenliggende tarball. Dit zijn de gepubliceerde npm-pakketten; niet iedere upstreambibliotheek publiceert daarin zijn oorspronkelijke TypeScript/C++-ontwikkelboom.
- `sources/7z-wasm/` en `sources/7zip/`: de 7z-wasm-bron op `521d2cf93f5964f4e77b01049e19f1b29305c454`, zijn Emscripten-patch/bouwscripts en de officiële 7-Zip 24.09-bron. De oude downloadlink in upstreams Dockerfile bestaat niet meer; de bron is hier lokaal opgenomen vanaf de officiële GitHub-release.
- `SOURCE-MANIFEST.json`: bronrevisies en bestandsinventaris met SHA-256, gekoppeld aan de native bronarchiefhash en de viewercommit.

De licenties blijven per onderdeel gelden. Zie `reference/THIRD_PARTY_NOTICES.md`, de LICENSE-bestanden in de bronbomen en de licentieteksten binnen de npm-pakketten. Het bronpakket wijzigt die licenties niet.

## Bouwen en aanpassen

Pak uit naar een korte map, vooral onder Windows; de Rust-afhankelijkheden bevatten lange paden. Algemeen benodigde bouwtools: Node24, npm, pnpm11.25.0, Python3.12+, Rust met `wasm32-unknown-unknown`, wasm-pack0.15.0, Trunk, wasm-bindgen-cli0.2.108 voor OCS, een POSIX-shell en tar. Compilers en SDK's zijn algemene externe bouwtools; zij worden niet als uitvoerbare tooling meegeleverd.

De bronbomen zijn al gepatcht; pas de patches niet opnieuw toe. De originele patches en bouwmanifesten staan in `reference/viewer/vendor/ocs/native-source/` en `reference/integrations/embedded/`.

Rust-bronnen worden door de aanwezige `.cargo/config.toml` uit de lokale `cargo-vendor/` gelezen. Controleer bijvoorbeeld vanuit `sources/native-source`, `sources/pile` en `reference`:

```sh
cargo metadata --locked --offline --filter-platform wasm32-unknown-unknown --format-version 1
```

Bouw OCS vanuit `sources/native-source` met `NO_COLOR=true trunk build --release --public-url /ocs/app/`; de post-buildhook bouwt ook de parserworker. Gebruik wasm-bindgen0.2.108 voor beide. Houd app en parserworker samen. De Document-patch verwijst naar de naastliggende `document-source`.

Installeer per native JS-app de lockfile met `npm ci`. De bijgesloten npm-tarballs kunnen vooraf in een aparte npm-cache worden gezet met `reference/publication/restore-npm.py`; gebruik daarna `npm ci --cache <cachepad>` om ontbrekende algemene bouwtools volgens de lockfile op te halen. Algemene ontwikkeltools en optionele native platformbinaries zijn uitgesloten; npm kan die volgens de lockfiles ophalen. Een volledig offline npm-installatie met alle compilers en platformvarianten is geen eigenschap van dit bronpakket.

Voor Calc: bouw `vite.frame.config.ts` met Vite en transpileer `src/lib/isolated.ts` zoals `reference/integrations/build-embedded-studios.mjs` doet. Planner: `vite build --mode platform --base ./`. Pile: bouw eerst `apps/pile-plan-studio` met zijn bestaande `build:wasm`-script en daarna `vite build --base ./`. Native browseruitvoer is dus opnieuw uit de meegeleverde eigen bronnen te bouwen; de npm-pakketten leveren de gepinde bibliotheken.

Voor de meegeleverde 7-Zip-bron is er een werkende alternatieve bouwroute vanuit de root van het uitgepakte pakket (Docker vereist):

```sh
docker build -f reference/publication/7z-source.Dockerfile -t ifcx-7z-source .
docker create --name ifcx-7z-export ifcx-7z-source
mkdir rebuilt-7z
docker cp ifcx-7z-export:/app/7zz.wasm ./rebuilt-7z/7zz.wasm
docker cp ifcx-7z-export:/app/7zz.es6.js ./rebuilt-7z/7zz.es6.js
docker rm ifcx-7z-export
```

Deze Dockerfile gebruikt Emscripten4.0.10 en de al meegeleverde 7-Zip-bron. Hij leest `build-es6.env` zonder shell-evaluatie en voert met die exacte upstreamwaarden de Emscripten-patch en make-opdracht uit. De nieuwe JavaScript-module en WASM horen bij elkaar en worden samen geëxporteerd. Gebruik hiervoor niet de ongewijzigde upstream `./build`: die verwijst naar de verdwenen download en installeert een bewegende SDK-versie. Bit-identieke compileruitvoer wordt niet beloofd; de bronnen en wijzigingen horen bij de gedistribueerde module.

De oorspronkelijke integratiescripts beschrijven daarnaast de HTML-opruiming, geïsoleerde Calc-loader en verpakking van de app-assets. De oude Explorer Document-WASM is alleen lokaal beschikbaar voor compatibiliteitstests en wordt niet met de publieke website of dit bronpakket verspreid. De actieve CAD-route gebruikt OCS zelf.

Voor de referentie-WASM: `wasm-pack build crates/ifcx-wasm --target web --release -- --locked` vanuit `reference`. De eigen viewerbron staat onder `reference/viewer/src`. De reguliere websitebouw blijft in de beheerderscheckout: `pnpm build:site`; die combineert vastgezette runtime-assets, bronpakket en uitgiftecontroles. Het bronpakket bevat bewust geen duplicaat van alle voorgebouwde Studio-runtimes.

## Beheer en verificatie

`publication/build-source-bundle.py collect` verzamelt opnieuw uit de vastgezette native checkouts en Cargo-vendorbomen. De lokale werkmap is `.studio-dev/source-delivery` (optioneel `IFCX_SOURCE_WORK`); die wordt niet gepubliceerd. Bereid per context `vendor-ocs`, `vendor-reference`, `vendor-pile` voor met `cargo vendor --locked --versioned-dirs --manifest-path <Cargo.toml> <werkmap>/vendor-<context>` en bewaar de uitgegeven configuratie als `config-<context>.toml`. De native checkouts en 7-Zip-bron moeten op de genoemde pins beschikbaar zijn. `publication/source-delivery/manifest.json` en zijn gzipdelen zijn de gecontroleerde transportvorm in de repository. `build:site` maakt daarvan samen met de actuele viewerbron één normale download. CI hoeft de native bronverzameling niet opnieuw te doen.

Is in `Cargo.lock` alleen het adres van een Git-bron gewijzigd en niet de revisie, dan is opnieuw verzamelen niet nodig: `source-release.py` schrijft het adres uit `Cargo.lock` in de meegeleverde Cargo-configuratie. Vergelijk dan `cargo vendor --locked --versioned-dirs` met `reference/cargo-vendor/` uit het archief, en leg de nieuwe hash van `Cargo.lock` en de uitkomst vast in `manifest.json`. Bij elke andere wijziging van `Cargo.lock` verzamel je opnieuw.

`pnpm verify:source` controleert de uitgepakte volledige broninventaris en lost de drie Rust-bouwbomen offline op met een lege Cargo-home. `pnpm verify:site` controleert ook de bron-download en het websitearchief. `check:publication` heropent bronlevering bij ontbrekende/beschadigde delen, gewijzigde runtime-manifesten, pins, patches, receiver of Cargo-lockfiles. Een afgevinkte tekstmelding alleen is onvoldoende.

De aanvullende onafhankelijke controle van openbare upstreamrevisies en lockfiles staat in `source-review.json`, meegeleverd onder `/legal/source-supplement/source-review.json`. Het bronpakket levert de benodigde bronnen daarnaast direct vanaf dezelfde website.
