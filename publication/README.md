# Website-overdracht: IFCX Explorer

Repository: `OpenAEC-Foundation/ifcx-explorer`. Beoogde website: https://ifcx-explorer.open-aec.com/.

## Bouwcommando's

Tooling: Node24, pnpm11.25.0, Python3.12+, Rust met target `wasm32-unknown-unknown`, wasm-pack0.15.0 en `tar`. CI haalt de gepinde revisie van `OpenAEC-Foundation/ifcx` op via publieke HTTPS.

Vanuit de repositoryroot:

```sh
rustup target add wasm32-unknown-unknown
cd viewer
pnpm install --frozen-lockfile
pnpm build:site
pnpm test
pnpm verify:site
pnpm verify:source
pnpm check:publication
```

**Bouw vóór de tests:** `build:site` genereert de WASM- en publieke assets die de tests nodig hebben. De OCS-, Calc-, Planner- en Pile Plan-runtimes worden uit vastgezette assets meegeleverd.

## Vaste schemaregel voor iedere Explorer-release

`pnpm build:site` selecteert bij de start de twee hoogste stabiele
versienummers uit [ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema/releases).
De [selectie](../viewer/scripts/schema-releases.mjs) vergelijkt jaar, week
en patch numeriek. Concepten en prereleases tellen niet mee. De bouw
haalt het originele `openaec.ifcx` voor beide versies op en controleert
de bron-URI, bestandsgrootte, SHA-256 en schemaheader. Als deze stap
mislukt, stopt de bouw. De selectie valt nooit stilzwijgend terug op een
oudere versie. De vaste versie voor de voorbeelden en IFC/USD-selecties
blijft ook beschikbaar. De afzonderlijke pins voor de referentieschool
en de Studio’s blijven hun eigen acceptatieproces volgen.

`release-manifest.json` en `release-report.json` vermelden onder
`schemaReleases` per versie de bron, het pad, de grootte en SHA-256.
`pnpm verify:site` controleert de opgenomen bestanden tegen deze gegevens.
Voor de bouw is toegang tot de publieke GitHub-API en releasebestanden nodig.
De [lichte viewer](../docs/reference/losse-ifcx.md#hoe-de-proef-het-schema-gebruikt)
haalt overige versies alleen op als een geopend bestand ernaar verwijst.
Sta daarvoor in de browser verbindingen toe met `https://api.github.com`
en `https://raw.githubusercontent.com`.

## Uitvoer voor de workflow

| Pad | Gebruik |
| --- | --- |
| `viewer/release/site/` | Te publiceren webroot; dit is de publicatie-uitvoer, niet `viewer/dist/`. |
| `viewer/release/ifcx-website.tar.gz` | Dezelfde website als uploadarchief. |
| `viewer/release/release-report.json` | Commit, dirty-status, omvang, archivehash en open publicatiepunten. |
| `viewer/release/ifcx-source.tar.gz` | Bronpakket; staat ook in de webroot als `/legal/ifcx-source.tar.gz`. |
| `viewer/release/source-report.json` | Omvang en checksum van die bron-download. |
| `viewer/release/SHA256SUMS` | Checksums van website- en bronarchief. |

`verify:site` controleert de webmap én de uitgepakte archiefinhoud. De deploy gebruikt een schone commit (`dirty:false`) en een geslaagde `check:publication`. Het voorbeeldgebouw wordt meegebouwd; het oorspronkelijke Beatrixdossier is niet nodig.

## Bijzonderheden van deze website

- Publiceren op **de root van een hostname**: pakket- en CAD-URL's gebruiken rootpaden. Een subpad zoals `/ifcx/` is momenteel niet ondersteund.
- Statische website met frames en workers op dezelfde origin. De Studio-runtimes staan onder `/ocs/` en `/studios/`.
- De bron-download is circa417MB en wordt alleen bij een bewuste download opgehaald. Grootste runtimebestand: circa83MB (OCS-WASM). Actuele webroot- en archiefgroottes staan in `release-report.json`; bestanden in `/release-manifest.json`.
- `.wasm` moet `application/wasm` krijgen en `.js`/`.mjs` JavaScript. Ontbrekende assets moeten404 opleveren, geen HTML-fallback. Eigen headers moeten frames, workers en de gebruikte blob-URL's toelaten.
- Vaste pakket-/loader-/brugpaden moeten herbevestigd worden. Cache niet heel `/ocs/` of `/studios/` als immutable: die bevatten ook vaste bestandsnamen.
- `build:site` negeert lokale `.env.local` en selecteert alleen de gecontroleerde assetinventarissen. `/legal/` bevat de bronvermelding en het bron-/patchsupplement.
- `build:site` verwerkt het vaste voorbeeld vooraf met de bestaande IFCX-lezer. De browser gebruikt `/reference-startup.json` en gecomprimeerde, inhoudsgeadresseerde bestanden onder `/reference/`. Bij ontbrekende of beschadigde startgegevens valt hij terug op het IFCX-pakket; eigen uploads blijven de volledige pakketcontrole gebruiken.

## Publicatiecontrole

De Calc-licentievermelding is afgehandeld: de actuele upstream LGPL-tekst, bijbehorende GPL-tekst en product-/Blueprintnotices worden meegeleverd, met herkomst en checksums in `viewer/vendor/studios/calc-license-origin.json`. De controle heropent dit punt als tekst, herkomst of bronrevisie niet meer overeenkomen.

**Bronlevering is afgehandeld:** het gecontroleerde bronpakket wordt samen met de website gepubliceerd. `check:publication` controleert de bron-/runtimefingerprints en archiefdelen en heropent dit punt bij wijzigingen of ontbrekende bestanden. Inhoud en bouwgegevens staan in `SOURCE-DELIVERY.md`; verificatie in `docs/reference/source-delivery-verification.json`.

De workflow kan de volledige gecontroleerde webroot publiceren zodra de build schoon is (`dirty:false`) en de uitgiftecontroles slagen. De bron-download hoort bij diezelfde uitgifte.

## Hosting en automatische deployment

De hosting is ingericht op <https://ifcx-explorer.open-aec.com/>. Een push naar `main` of een handmatige start van `.github/workflows/deploy.yml` bouwt en test de website en publiceert het gecontroleerde archief. De workflow gebruikt de huidige repositorycontext van `OpenAEC-Foundation/ifcx-explorer`. Domein en webroot zijn expliciet vastgelegd en worden niet uit een oude repositorynaam afgeleid.

DNS verwijst naar `167.235.54.105`; HTTP verwijst permanent door naar HTTPS. Tot de eerste geslaagde deployment geeft de server een tijdelijke HTTP503-melding. De deployjob vervangt die serverconfiguratie automatisch door `deploy/nginx.conf` en activeert de gebouwde website. Bij falende tests wordt niets gepubliceerd. Zodra de applicatiefixes op `main` staan en alle controles slagen, is geen verdere DNS- of serveraanpassing nodig.

De eigen bouw- en deployworkflow draagt een gecontroleerd bouwarchief over aan de deployjob. Die job ontvangt de organisatie-secret `DEPLOY_SSH_KEY`. Host, poort, gebruiker en de SSH-hostsleutels voor de publicatieserver staan in repositoryvariabelen.

`deploy/nginx.conf` gebruikt het bestaande wildcardcertificaat van `open-aec.com`, correcte WASM/MJS-typen, herbevestiging van vaste assetnamen en echte 404-antwoorden. De workflow uploadt naar een nieuwe commitmap, wisselt daarna de webroot-symlink en verwijdert de vorige uitgifte na een geslaagde HTTP-controle. De server bewaart geen repository, brondossiers of bouwsleutels in de webroot.

## Repo-specifieke acceptatie

Voer `integrations/verify-embedded-studios.mjs` vanuit de checkout uit met `IFCX_VIEWER_URL` naar de uiteindelijke testwebsite. `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER` en eventueel `STUDIO_TEST_OUTPUT` staan beschreven in [de inbouwdocumentatie](../docs/reference/embedded-studios.md). Deze controle test echte native imports, bewerkingen/exports, gebouwselecties, behoud van Studio-sessies, OCS en pakketvervanging.

Controleer ook alle zes tekenbladen en de pakketdownload. De lokale verificatieresultaten staan in [het publicatieregister](../docs/reference/publication-handoff-verification.json).

De generatortest vergelijkt het oude entree-testvoorbeeld byte voor byte, inclusief afleidingshashes. De ronde kolom gebruikt vaste, gecontroleerde coördinaten in `crates/ifcx-reference/src/entrance-column-section.json`: platformafhankelijke sinus/cosinusafronding mag die hashes niet veranderen. CI-run `41048223105` strandde vóór deployment op deze vergelijking (`begroting/staal.ifcx`, verwijzing naar `/quantities/column-mass`). De test slaagt inmiddels ook op de Linux-runner in workflow41059731423.

## Voorbereide start en tekeningen

Na de eerste gebouwweergave start OCS op de achtergrond. De begane grond komt eerst, daarna de overige vijf tekeningen, één voor één. Import gebeurt uitsluitend via de bestaande OpenCADDocument-route en de bevestigde native importkoppelingen. De viewer toont de voortgang onderaan. Achtergrondimport pauzeert als het tekenpaneel zichtbaar is of de browsertab verborgen is. Een handmatige tekeningkeuze krijgt voorrang op nog niet begonnen werk; een lopende native import mag eerst veilig afronden. Geopende documenten blijven in dezelfde OCS-werkruimte. Een ander geaccepteerd pakket ruimt het oude werk op.

De voorbereide modelweergave is 19,7 MB en de zes losse tekenbronnen samen 6,6 MB, plus een klein manifest. `.bin` bevat gzip-data met SHA-256 en een begrensde uitgepakte grootte; deze extensie voorkomt automatisch HTTP-uitpakken vóór de integriteitscontrole. De bestaande IFCX-download blijft ongewijzigd. Er is geen extra serverproces nodig.

Lokale ontwikkeling: na `prepare:assets` eenmaal `pnpm prepare:reference` uitvoeren en na een gewijzigd voorbeeld opnieuw uitvoeren. De publicatiebouw doet dit automatisch. `?startup=legacy&cad-preload=off` is de vergelijkingsroute; `?cad-preload=off` gebruikt het voorbereide model zonder achtergrondimport. Dit zijn meetopties, geen alternatieve gegevensbestanden.

Metingen: `integrations/measure-startup.mjs`, browserregressies: `integrations/verify-prepared-startup.mjs`. Gebruik dezelfde Playwright-/browserinstellingen als de bestaande integratietests. Resultaten en beperkingen staan in `docs/reference/startup-performance.json`. In twee lokale productiemetingen daalde de eerste modelweergave gemiddeld van 20,7 s naar 2,6 s; privégeheugen van 3,49 GB naar 2,09 GB. In één native proef waren alle zes tekeningen na 47,1 s vanaf paginastart voorbereid; wisselen duurde daarna 0,3–1,1 s. Met zes documenten voorbereid was circa 3,90 GB privégeheugen in gebruik, na zichtbaar doorlopen circa 4,40 GB. Dit zijn browserprocesmetingen met software-rendering op deze machine, geen universele wachttijden of gegarandeerde geheugentoppen.
