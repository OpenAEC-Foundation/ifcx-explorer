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

**Bouw vóór de tests:** `build:site` genereert de WASM- en publieke assets die de tests nodig hebben. De omgeving voor de lokale regressietests bevat ook OCS, Calc, Planner en Pile Plan. De webapp gebruikt alleen de Inspector.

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

- Publiceer de site op de root van een hostname. De oude link `/beatrix.html` opent `/?example=beatrix`.
- De startpagina laadt het Beatrix-model pas na een keuze. `verify:site` controleert de hash van het gegenereerde IFCX-pakket, de enkele WASM-module en de afwezigheid van de oude opstartbestanden en Studio-runtimes.
- Serveer `.wasm` als `application/wasm` en `.js` en `.mjs` als JavaScript. Ontbrekende bestanden moeten HTTP 404 opleveren. Gebruik HTTPS voor de integriteitscontrole van het pakket in de browser.
- De actuele bestandsgroottes staan in `release-report.json` en de inventaris staat in `/release-manifest.json`. Onder `/legal/` staan de licenties en het volledige bronpakket inclusief de lokale proeven. De browser haalt het bronpakket alleen bij een bewuste download op.

## Publicatiecontrole

De Calc-licentievermelding is afgehandeld: de actuele upstream LGPL-tekst, bijbehorende GPL-tekst en product-/Blueprintnotices worden meegeleverd, met herkomst en checksums in `viewer/vendor/studios/calc-license-origin.json`. De controle heropent dit punt als tekst, herkomst of bronrevisie niet meer overeenkomen.

**Bronlevering is afgehandeld:** het gecontroleerde bronpakket wordt samen met de website gepubliceerd. `check:publication` controleert de bron-/runtimefingerprints en archiefdelen en heropent dit punt bij wijzigingen of ontbrekende bestanden. Inhoud en bouwgegevens staan in `SOURCE-DELIVERY.md`; verificatie in `docs/reference/source-delivery-verification.json`.

De workflow kan de volledige gecontroleerde webroot publiceren zodra de build schoon is (`dirty:false`) en de uitgiftecontroles slagen. De bron-download hoort bij diezelfde uitgifte.

## Hosting en handmatige publicatie

Iedere push naar `main` bouwt en test de website. De gecontroleerde bestanden
blijven zeven dagen beschikbaar in GitHub Actions. De publieke site op
<https://ifcx-explorer.open-aec.com/> blijft bij een push ongewijzigd.

Publiceer alleen na een expliciet verzoek. Kies in GitHub Actions **IFCX Explorer
website → Run workflow**, selecteer `main` en vink **Publish the verified website
to production from main** aan. De [workflow](../.github/workflows/deploy.yml)
bouwt en test deze versie opnieuw. Alleen bij succes publiceert de deployjob
het gecontroleerde archief. Zonder vinkje of op een andere branch slaat de
workflow die stap over. Deze workflow maakt geen Git-tag of GitHub-release.

DNS verwijst naar `167.235.54.105`; HTTP verwijst permanent door naar HTTPS. Tot de eerste geslaagde deployment geeft de server een tijdelijke HTTP503-melding. De deployjob vervangt die serverconfiguratie automatisch door `deploy/nginx.conf` en activeert de gebouwde website. Bij falende tests wordt niets gepubliceerd. Zodra de applicatiefixes op `main` staan en alle controles slagen, is geen verdere DNS- of serveraanpassing nodig.

De eigen bouw- en deployworkflow draagt een gecontroleerd bouwarchief over aan de deployjob. Die job ontvangt de organisatie-secret `DEPLOY_SSH_KEY`. Host, poort, gebruiker en de SSH-hostsleutels voor de publicatieserver staan in repositoryvariabelen.

`deploy/nginx.conf` gebruikt het bestaande wildcardcertificaat van `open-aec.com`, correcte WASM/MJS-typen, herbevestiging van vaste assetnamen en echte 404-antwoorden. De workflow uploadt naar een nieuwe commitmap, wisselt daarna de webroot-symlink en verwijdert de vorige uitgifte na een geslaagde HTTP-controle. De server bewaart geen repository, brondossiers of bouwsleutels in de webroot.

## Repo-specifieke acceptatie

Controleer dat Hello Wall zonder download van het gebouw opent. Open daarna
`/beatrix.html`, kies een niveau, selecteer een bouwdeel, download het pakket
en open het opnieuw. Zie [Beatrix](../docs/reference/losse-ifcx.md#beatrix).

## Historische metingen voor het oorspronkelijke pakket

De volgende proef geldt alleen voor de [lokale testomgeving](../integrations/README.md).
De publicatiebouw levert deze opstartroute niet meer.

Na de eerste gebouwweergave start OCS op de achtergrond. De begane grond komt eerst, daarna de overige vijf tekeningen, één voor één. Import gebeurt uitsluitend via de bestaande OpenCADDocument-route en de bevestigde native importkoppelingen. De viewer toont de voortgang onderaan. Achtergrondimport pauzeert als het tekenpaneel zichtbaar is of de browsertab verborgen is. Een handmatige tekeningkeuze krijgt voorrang op nog niet begonnen werk; een lopende native import mag eerst veilig afronden. Geopende documenten blijven in dezelfde OCS-werkruimte. Een ander geaccepteerd pakket ruimt het oude werk op.

De voorbereide modelweergave is 19,7 MB en de zes losse tekenbronnen samen 6,6 MB, plus een klein manifest. `.bin` bevat gzip-data met SHA-256 en een begrensde uitgepakte grootte; deze extensie voorkomt automatisch HTTP-uitpakken vóór de integriteitscontrole. De bestaande IFCX-download blijft ongewijzigd. Er is geen extra serverproces nodig.

Lokale ontwikkeling: na `prepare:assets` eenmaal `pnpm prepare:reference` uitvoeren en na een gewijzigd voorbeeld opnieuw uitvoeren. `?startup=legacy&cad-preload=off` is de vergelijkingsroute; `?cad-preload=off` gebruikt het voorbereide model zonder achtergrondimport. Dit zijn meetopties, geen alternatieve gegevensbestanden.

Metingen: `integrations/measure-startup.mjs`, browserregressies: `integrations/verify-prepared-startup.mjs`. Gebruik dezelfde Playwright-/browserinstellingen als de bestaande integratietests. Resultaten en beperkingen staan in `docs/reference/startup-performance.json`. In twee lokale productiemetingen daalde de eerste modelweergave gemiddeld van 20,7 s naar 2,6 s; privégeheugen van 3,49 GB naar 2,09 GB. In één native proef waren alle zes tekeningen na 47,1 s vanaf paginastart voorbereid; wisselen duurde daarna 0,3–1,1 s. Met zes documenten voorbereid was circa 3,90 GB privégeheugen in gebruik, na zichtbaar doorlopen circa 4,40 GB. Dit zijn browserprocesmetingen met software-rendering op deze machine, geen universele wachttijden of gegarandeerde geheugentoppen.
