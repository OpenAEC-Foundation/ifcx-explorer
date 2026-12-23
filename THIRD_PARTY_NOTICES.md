# Bronvermelding

De eigen Explorer-code en documentatie gebruiken de dubbele licentie in LICENSE.
De hieronder genoemde externe onderdelen behouden hun afzonderlijke licenties;
het kiezen van MIT voor Explorer wijzigt bijvoorbeeld de GPL-/LGPL-verplichtingen
van meegeleverde Studio's niet.

## Alpha-schema's

De schema's worden ongewijzigd als vaste bytes meegeleverd in `crates/ifcx-reference/schemas/` en in het gegenereerde voorbeeld. Het manifest bevat hun SHA-256.

- buildingSMART IFC core v5a: <https://ifcx.dev/@standards.buildingsmart.org/ifc/core/ifc@v5a.ifcx>, ID `ifc`.
- OpenUSD v1 voor IFCX: <https://ifcx.dev/@openusd.org/usd@v1.ifcx>, ID `usd`.
- IFCCAD-profiel 0.1.0: <https://github.com/OpenAEC-Foundation/ifccad/blob/2c7a4569804bff090b6cb1d894281bbe3f0b143c/schemas/ifccad/ifccad-profile-0.1.0.ifcx>, Mozilla Public License 2.0; tekst in `licenses/IFCCAD-MPL-2.0.txt`. Geen wijzigingen in het overgenomen schema.

De IFC5-ontwikkeling is onderzocht op <https://github.com/buildingSMART/IFC5-development/tree/1a63082ada967c683cfacee2005f8f749c8e1b79>. De nieuwe viewer is eigen code met Three.js; er is geen code uit de officiële IFC5-viewer gekopieerd.

## Gedeeld OpenAEC-schema

[openaec.ifcx](crates/ifcx-reference/schemas/openaec.ifcx) is het ongewijzigde
[OpenAEC IFCX-schema v2026.52.1](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.1),
uitgegeven door OpenAEC Foundation onder de [Mozilla Public License 2.0](licenses/IFCCAD-MPL-2.0.txt).
[studios.json](crates/ifcx-reference/schemas/studios.json) is een selectie daaruit voor de viewer.
De selectie behoudt de oorspronkelijke definities en voegt bron, versie, checksum
en licentie toe. Het [selectiescript](tools/studio_schema.py) maakt deze bron reproduceerbaar.

De losse viewer levert ook ongewijzigde bestanden `openaec.ifcx` uit de
[schemareleases van OpenAEC Foundation](https://github.com/OpenAEC-Foundation/ifcx-schema/releases)
mee onder dezelfde MPL-2.0. Het uitgiftemanifest vermeldt per bestand de
bron-URI, versie en SHA-256. Voor de IFC- en USD-definities gelden de
oorspronkelijke licenties zoals vermeld bij de alphaschema’s.

Het Beatrix-voorbeeld bevat daarnaast een eigen offline kopie van het
[OpenAEC-ontwikkelschema op 0f9eaa8](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/0f9eaa8e56edf621ea531cda90ea3a54fb7f3ce7)
van OpenAEC Foundation onder de [Mozilla Public License 2.0](licenses/IFCCAD-MPL-2.0.txt).
Het via `scripts/harmonize.py` samengestelde bestand staat in
`examples/beatrix/openaec.ifcx` in het bronpakket. Het geldt alleen voor
dit voorbeeld. De oorspronkelijke licenties van de alphaschema’s blijven van toepassing.

De schemavergelijking bevat ook het ongewijzigde
[wandvoorbeeld van v2026.52.1](https://github.com/OpenAEC-Foundation/ifcx-schema/blob/v2026.52.1/examples/voorbeeld.ifcx)
als `viewer/src/inspect/samples/voorbeeld-2026.52.1.ifcx` onder MPL-2.0.

## OpenAEC-Blueprint

De viewer gebruikt het gedeelde webpakket uit **OpenAEC Foundation, OpenAEC-Blueprint**, commit `cff396557c54271815d1de208b2737805ccd98db`:
<https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/tree/cff396557c54271815d1de208b2737805ccd98db/web>.

`viewer/public/blueprint/` bevat de ongewijzigde tokens 0.4, component-CSS, font-CSS en fonts; `source.json` vermeldt elk oorspronkelijk pad en SHA-256. De ontwerpmaterialen/webbestanden vallen onder CC BY-SA 4.0; de meegeleverde licentietekst staat in die map. De Rust UI-bibliotheek uit dat project is niet overgenomen. Het eigen `viewer/src/blueprint.css` verbindt de viewerindeling met de gedeelde tokens.

De header en favicon gebruiken het ongewijzigde officiële transparante OpenAEC-bouwbloksymbool uit `style-book/brandbook/assets/logo/png/openaec-symbol-transparent-3x.png` van dezelfde Blueprint-revisie. Herkomst en SHA-256 staan in `viewer/public/blueprint/source.json`. Het woordmerk gebruikt de gebundelde Space Grotesk. De eigen OA-lettertegel is verwijderd.

Inter, Inter AEC, Space Grotesk, JetBrains Mono, Noto Sans en Noto Sans Symbols worden lokaal uit het Blueprint-fontpakket geladen. Hun OFL-licenties staan naast de fonts. Er zijn geen Google Fonts-aanvragen. B2-iconen of onderzoeksiconen uit Blueprint zijn niet overgenomen. Three.js, Vite en overige codeafhankelijkheden behouden hun eigen pakketlicenties; versies staan in de lockfiles.

## CAD-paneel en conversie

Open CAD Studio (versie 2026.43, GPL-3.0) is lokaal als release gebouwd vanaf `aedf475c97463213bd654ae96da8454eb0d7aac9`, met een vastgelegde lokale patch. Die patch voert de werkelijke IFCX-importkoppelingen en meldingen door de parserworker naar de succesvolle opening en bindt het resultaat aan het native document-ID. Studio-bron: <https://github.com/HakanSeven12/OpenCADStudio/tree/aedf475c97463213bd654ae96da8454eb0d7aac9>.

De native Document-dependency blijft op `8e2d60952880066365caba6597762f89999400dd` (MPL-2.0), codec `68530d95` en IFCCAD-core `14e6562`. Een lokale Document-patch maakt de al tijdens import opgebouwde bron-/handlekoppelingen beschikbaar; de bestaande conversie wordt niet opnieuw uitgevoerd. De patches, exacte Cargo-lock en buildinstructies staan onder `viewer/vendor/ocs/native-source/`. Het assetmanifest bewaart bronverklaringen, buildprofiel en SHA-256 van alle gecomprimeerde delen en uitgepakte bestanden. De inbeddings-HTML verwijdert analytics, ontwikkel-WebSocket, serviceworkerregistratie en PWA-manifest en laadt de lokale bridge. Dit is een eigen build met lokale wijzigingen, geen ongewijzigde upstreamrelease.

De aanvullende Explorer Document-WASM is een ongewijzigde bestaande lokale ontwikkelsnapshot, gebaseerd op `f80d7bd84389b9dff5c01befa3e4bccc87f10ee8` (MPL-2.0), met de in het manifest vastgelegde afhankelijkheden. De typed-API-patch en routesource staan onder `viewer/vendor/ocs/document-source`. Deze snapshot blijft beschikbaar voor compatibiliteits- en importregressietests; het tekenpaneel laadt deze runtime niet meer.

De drie IFCCAD-bridgemodules en oorspronkelijke regressietests zijn gebaseerd op `OpenAEC-Foundation/ifccad` op `2c7a4569804bff090b6cb1d894281bbe3f0b143c` (MPL-2.0). Lokale wijzigingen ondersteunen één blijvende CAD-werkruimte, native documenten met eigen importkoppelingen en gecontroleerde tab-/selectiewissels. De aangepaste bronbestanden en hashes staan onder `viewer/vendor/ocs`. Het standaard maatstijlbestand van de authoringconverter houdt zijn bestaande herkomst; aanpassingen staan in `crates/ifcx-reference/data/dimension-style.NOTICE.md`.

`vendor/opencadcodec` bevat acadrust 0.6.6 op `bd10efc2c54dfe1e6288c5f10486dce9be0d7f32` (MPL-2.0), met uitsluitend de gepubliceerde IFCCAD-patch voor polylinebreedten. De patch, oorspronkelijke bron, tests en licenties zijn opgenomen. Deze compatibiliteitspatch is nodig voor de gepinde converter; lokale externe repositories zijn niet gewijzigd.

## Projectgegevens

Gecureerde feitelijke gegevens zijn gebaseerd op de privé aangeleverde constructieve bijlage. Het oorspronkelijke document, contactgegevens, handtekeningen, scans en andere oorspronkelijke projectbestanden zijn niet opgenomen. Planning en tarieven zijn eigen fictieve voorbeelden. Bron, afleiding en voorbeeldstatus staan in de IFCX-data en het dekkingsrapport.

## BP-21 authoring import

`vendor/opencaddocument` contains OpenCADDocument source at `8e2d60952880066365caba6597762f89999400dd` (MPL-2.0), with the recorded typed IFCCAD API patch already used by the Explorer runtime. Source, patch, license and provenance are included. The separate `compat/bp21-import` authoring utility pins its dependencies in its own lockfile. The BP-21 technical seed derives from private DWG facts; original files, title block and contact data are excluded. Font styles substitute Arial and retain original font names as metadata; no original font files were copied.

## Externe IFCX-kern

De referentie gebruikt `ifcx-core` als externe Cargo git-afhankelijkheid van `OpenAEC-Foundation/ifcx`, commit `ed94ae82e759d3d58ab7a6f7e10b1cbc4eb2992b` op de publieke `main` (MIT OR LGPL-3.0-or-later volgens de upstream crate). De parser-/documentkern is niet in deze repository gekopieerd. De lockfile legt de exacte bron vast.

De standaardlezer [inspector-wasm](compat/inspector-wasm/Cargo.toml)
gebruikt `ifcx-core`, `ifcx-save` en `ifcx-storage` uit [f3a5314](https://github.com/OpenAEC-Foundation/ifcx/tree/f3a53143ce0c95eb2307407d58996f3b1d2cd79f)
(MIT OR LGPL-3.0-or-later). De websitebundel bevat de WASM-lezer. De adapter heeft een eigen Cargo.lock.

## Losse IFCX-bestanden

`viewer/src/inspect/samples/` bevat ongewijzigde bestanden uit
[OpenAEC ifcx-schema v2026.52.0](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.0).
De releasebijlage `openaec.ifcx` en de twee [voorbeelden](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/54e260a/examples)
zijn als bronbestanden meegeleverd. Zie [MPL-2.0](licenses/IFCCAD-MPL-2.0.txt)
en de [bronvermelding van ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/54e260a#licentie).
De IFCCAD-definities en het huis komen uit IFCCAD. De bijdragen van buildingSMART
en OpenUSD behouden hun eigen licenties.

## Ingebouwde Calc, Planner en Pile Plan

De oorspronkelijke bronrevisies staan in `integrations/pins.json`. Gecontroleerde statische app-assets, licentieteksten/declaraties en bron-/patch-/bestandschecksums staan in `viewer/vendor/studios/`. Calc gebruikt zijn eigen geïsoleerde loader/frame met een beperkte selectiebrug; Planner gebruikt zijn platformprofiel en een beperkte opstart/import/export-patch; Pile Plan krijgt een parent-frame-brug naar de native reader/writer en actuele AppSession. Patches en ontvanger staan onder `integrations/embedded/` en `integrations/embedded-receiver.ts`. Appberekeningen blijven upstream-code. De actuele Calc-revisie declareert LGPL-3.0-only en levert LICENSE, COPYING en NOTICE.md. Deze teksten en hun bronchecksums staan onder viewer/vendor/studios; de exacte upstreambron met onze selectiepatch wordt met de website meegeleverd. Eerdere MIT-bevestigingen gelden uitsluitend voor historische revisies. Licenties van overige componenten worden hierdoor niet gewijzigd. De eigen Explorer-licentie verandert de licenties van deze onderdelen niet; bronlevering en uitgiftecontroles blijven van toepassing.

## Hulpafbeeldingen in de website-uitgifte

De publicatiebouw gebruikt het ongewijzigde OCS-appicoon `site/icon-192.png` van dezelfde vastgezette OCS-revisie als generieke lokale afbeelding voor tutorialkaarten. Herkomst en SHA-256 staan in `publication/assets/source.json`. Er worden geen YouTube-miniaturen gekopieerd of automatisch opgehaald. De native videokoppelingen blijven beschikbaar voor een bewuste klik.


Open Calc Studio: the current pinned build is LGPL-3.0-only. Upstream LICENSE, COPYING and NOTICE.md are distributed under legal/licenses; source, local frame-selection modifications and build inputs are included in legal/ifcx-source.tar.gz. Previous MIT notices refer only to historical pinned versions.
