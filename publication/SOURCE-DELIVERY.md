# Bronnen en wijzigingen

Dit supplement levert de lokale wijzigingen, bouwgegevens en verwijzingen naar de exacte openbare bronversies van de ingebouwde native apps. De controle van 30 oktober 2026 staat in [source-review.json](source-review.json). De upstreambestanden zijn zonder authenticatie opgehaald; alle patches passen en de vastgelegde lockfilechecksums komen overeen. De Studio-bouw gebruikte CRLF-checkouts; die regeleinden zijn bij de checksumcontrole gereproduceerd. Dit is een controle van bronbeschikbaarheid, geen nieuwe bouw van alle native runtimes en geen afzonderlijk volledig bronarchief.

- Open CAD Studio: https://github.com/HakanSeven12/OpenCADStudio/tree/aedf475c97463213bd654ae96da8454eb0d7aac9 ; lokale wijzigingen, Document-pin, Cargo-lock en bouwopdracht staan in `ocs/`.
- OpenCADDocument: https://github.com/HakanSeven12/opencaddocument/tree/8e2d60952880066365caba6597762f89999400dd ; lokale patch in `ocs/document.patch`.
- Calc, Planner, Pile Plan: repositories/commits in [studios/pins.json](studios/pins.json). De patches, gemeenschappelijke `embedded-receiver.ts` en appmanifesten met bron-/lockfile-/assetchecksums staan ernaast. De exact vastgezette Pile Plan-revisie is inmiddels ook openbaar beschikbaar.
- IFCX-kern: https://github.com/OpenAEC-Foundation/ifcx-rs/tree/35df7389708b8ef7671b38be208118291f8a81fd ; de private compatibiliteitsbranch blijft een externe bouwafhankelijkheid van de eigen viewer. Deze crate en de eigen WASM-pakketbrug declareren `MIT OR LGPL-3.0-or-later`; zij zijn afzonderlijke modules en geen onderdeel van de GPL Open CAD Studio-build. De repository en oorspronkelijke privédossiers worden niet via deze website gepubliceerd.
- Blueprint: https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/tree/cff396557c54271815d1de208b2737805ccd98db ; webbestanden/hashes in `/blueprint/source.json`.

De licenties blijven bij hun onderdelen; de volledige bronvermelding staat één niveau hoger in `THIRD_PARTY_NOTICES.md`. Calc heeft een volledige meegeleverde MIT-distributietekst in `/legal/licenses/calc-LICENSE`. De copyrightvermelding `OpenAEC Foundation and contributors` is door de projectgebruiker opgegeven; de bronrevisie verklaart al MIT. `/legal/source-supplement/studios/calc-license-origin.json` legt de herkomst vast. Het oorspronkelijke upstreamcommit bevat geen LICENSE-bestand; deze toevoeging is als aanvulling vastgelegd.

## Native apps opnieuw bouwen

Download dit supplement en gebruik schone checkouts van de bovenstaande exacte commits. Pas uitsluitend de meegeleverde patches toe. De overige dependencies worden door de meegeleverde/upstream lockfiles vastgezet; de openbare Git-revisies staan ook in `source-review.json`. Herhaal de broncontrole bij wijzigingen aan een pin, patch of runtime.

### Open CAD Studio en Document

Maak naast elkaar checkouts `native-source` (OpenCADStudio) en `document-source` (OpenCADDocument). Pas `ocs/ocs.patch` respectievelijk `ocs/document.patch` toe met `git apply`. De Studio-patch verwijst naar `../document-source`. Gebruik `ocs/Cargo.lock`; de hash en volledige bouwgegevens staan in `ocs/build.json`.

Installeer Rust met target `wasm32-unknown-unknown`, Trunk en `wasm-bindgen-cli` versie `0.2.108`. Bouw vanuit `native-source`:

```sh
NO_COLOR=true trunk build --release --public-url /ocs/app/
```

Bouw zowel de app als de parserworker, met protocol 6. Lever de lokale `ocs-bridge.mjs`, `ocs-selection.mjs` en `ocs-messages.mjs` mee. De site verwijdert analytics, ontwikkel-WebSocket, PWA-manifest en serviceworkerregistratie uit de inbeddings-HTML. Het video-placeholderbestand en de oorspronkelijke iconbron zijn beschreven in `ocs/video-placeholder-source.json`.

### Calc, Planner en Pile Plan

Gebruik Node `24.19.0` en de repositories/commits uit `studios/pins.json`. Pas per checkout de bijbehorende `studios/<app>.patch` toe. Kopieer voor Planner `studios/embedded-receiver.ts` naar `src/ifcx-embedded-receiver.ts`; voor Pile Plan naar `apps/pile-plan-studio/src/ifcx-embedded-receiver.ts`. Calc heeft de aangepaste geïsoleerde loader in zijn patch.

Voer `npm ci` uit in de appmap (repositoryroot voor Calc en Planner, `apps/pile-plan-studio` voor Pile Plan). Voor Pile Plan: bouw eerst zijn Rust/WASM-kern met `npm run build:wasm`, waarvoor `wasm-pack` en `wasm32-unknown-unknown` nodig zijn. Bouw daarna met de lokale Vite uit de vastgezette dependencies:

```sh
# Calc, vanuit de repositoryroot:
node node_modules/vite/bin/vite.js build --base ./ --config vite.frame.config.ts
# Planner, vanuit de repositoryroot:
node node_modules/vite/bin/vite.js build --base ./ --mode platform
# Pile Plan, vanuit apps/pile-plan-studio:
node node_modules/vite/bin/vite.js build --base ./
```

Calc levert daarnaast `src/lib/isolated.ts` als `isolated.js`: transpileer dit bestand met TypeScript naar ES2022, module ESNext, zonder bundeling. Verwijder externe HTTP(S)-script-tags uit de gegenereerde inbeddings-HTML zoals in de geleverde website. De apps worden gehost onder `/studios/calc/`, `/studios/planner/` en `/studios/pile/`; bronwijzigingen en runtimechecksums staan in de gelijknamige JSON-manifesten naast de patches.
