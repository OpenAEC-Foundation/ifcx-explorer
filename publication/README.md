# Overdracht website IFCX-referentie

De collega zet de GitHub-workflow, hosting, HTTPS en koppeling bij TransIP op. De repository blijft private. Er zijn geen live diensten, DNS-records of sleutels gewijzigd.

## Bouwroute voor de workflow

Gebruik een schone vastgezette checkout. Vereist: Node24 (getest24.19.0), pnpm11.25.0, Rust (getest1.98.0), wasm-pack0.15.0 en `tar`. Geef CI leestoegang tot de private repository en gepinde private `ifcx-rs`-dependency; alle git-dependencies staan in `Cargo.lock`. Gebruik tijdelijke CI-authenticatie volgens de organisatieafspraken, geen sleutels in bronbestanden. Cache Cargo/pnpm. De native Studio's hoeven niet opnieuw uit hun repositories te worden gebouwd: de gepinde assets zitten hier al in.

```sh
rustup target add wasm32-unknown-unknown
cd viewer
pnpm install --frozen-lockfile
pnpm build:site
pnpm test
pnpm verify:site
pnpm check:publication
```

`verify:site` controleert alle websitebestanden, totale omvang en het archief tegen de vastgelegde hashes/inventaris. Dit werkt ook voor een kandidaat met open uitgiftepunten.

`build:site` bouwt WASM opnieuw met `--locked`, controleert assets, voert TypeScript uit en bouwt Vite in een aparte map. Lokale `.env.local` wordt niet gebruikt. Alleen vastgelegde inventarissen gaan mee; oude runtimes en niet-geselecteerde ontwikkelbestanden blijven erbuiten. Geen Beatrixdossier of oorspronkelijke DWG/PDF nodig. De ontwikkelviewer en normale `viewer/dist` blijven intact. OCS krijgt lokale generieke hulpafbeeldingen, zodat tutorialkaarten geen YouTube-miniaturen automatisch ophalen.

## Uitvoer

| Bestand/map | Doel |
| --- | --- |
| `viewer/release/site/` | Inhoud die de volledige webroot wordt. Upload uitsluitend deze inhoud. |
| `viewer/release/ifcx-website.tar.gz` | Dezelfde website als uploadarchief; uitpakken in de webroot. |
| `viewer/release/release-report.json` | Commit, dirty-status, omvang, archivehash en open publicatiepunten. |
| `viewer/release/SHA256SUMS` | Controle van het overgedragen archief. |
| `/release-manifest.json` | SHA-256 en omvang per websitebestand, zichzelf uitgezonderd. |
| `/legal/` | Bronvermelding, licenties, bronpins en wijzigingspatches. |

Bewaar het geteste archief en rapport als workflowartifact; promote precies datzelfde artifact. Publiceer atomair of via een nieuwe releasemap, zodat appversies niet mengen. Bewaar de vorige versie voor rollback. Een dirty checkout kan als kandidaat worden gebouwd, maar de daadwerkelijke workflowrelease moet `dirty:false` hebben.

## Open punten vóór openbare uitgifte

OpenAEC/de betreffende appbeheerders handelen de onderstaande uitgiftepunten af. De collega kan ondertussen de workflow, testhosting en DNS voorbereiden; de deploy-job blijft daarvan gescheiden.

Een build is een **publicatiekandidaat**, geen stilzwijgend goedgekeurde openbare release. `check:publication` geeft momenteel twee concrete blokkades uit `release-gates.json`:

1. **Calc-licentie:** laat de beheerder de volledige juiste MIT-tekst/bronvermelding leveren voor de gepinde versie. Sla die op als `viewer/vendor/studios/calc-LICENSE`, leg de herkomst vast en werk de gate bij. Verzin geen copyrightregel.
2. **Bronlevering:** controleer/regel openbare beschikbaarheid van de exacte benodigde broncode en bouwgegevens van de native apps en wijzigingen. Het supplement bevat pins/patches, maar is nog geen gecontroleerde volledige bronlevering. Zie `SOURCE-DELIVERY.md`.

Pas `resolved` en `evidence` alleen aan wanneer het punt is afgehandeld. Maak de deploy-job afhankelijk van een geslaagde `check:publication`; kandidaten bouwen/bewaren mag ondertussen wel. De automatische controle vervangt geen volledige licentiebeoordeling.

## Hosting

- Serveer op **de root van een eigen hostname**, niet onder `/ifcx/`: bestaande pakket-/CAD-URL's zijn rootpaden. Naam en hosting worden met de collega gekozen; niets is geregistreerd.
- Kies hosting die losse bestanden van ten minste circa83MB kan serveren (de huidige OCS-WASM). Het uploadarchief is circa106MB en de volledige website circa257MB. Zie de bytegroottes in `release-manifest.json` voor de actuele versie; een platform met kleinere bestandslimieten past niet zonder aanvullende inrichting.
- Statische hosting volstaat. Geen Node-server, database, accounts of lokale Studio-servers nodig. Frames/workers blijven op dezelfde origin. Eigen projectbestanden worden in de browser verwerkt.
- Richt HTTPS in. Serveer `.wasm` als `application/wasm` en `.js`/`.mjs` als JavaScript. Ontbrekende assets moeten404 geven, geen HTML-fallback.
- Activeer gzip/Brotli waar ondersteund, ook voor WASM/JSON. De host verzorgt transportcompressie.
- Herbevestig `index.html`, `release-manifest.json`, `reference-school.ifcx.zip` en vaste loaders/brugbestanden (`Cache-Control: no-cache`). Alleen bestanden met een inhoudshash in de naam mogen lang immutable worden gecachet. Cache niet blind alle `/ocs/` of `/studios/` als immutable.
- Generieke frame/blob/worker-verboden kunnen de Studio's breken; test eventuele eigen headers op echte imports. Een minimale Nginx-configuratie staat in `nginx.conf.example`. TLS komt van de gekozen hosting.

Het vooraf verwerken van het model voor sneller laden is gedocumenteerd in de hoofd-README en blijft een latere optimalisatie.

## TransIP

TransIP beheert hier DNS; webhosting mag daar of elders staan. Richt eerst hosting/hostname/HTTPS in en neem daarna de door die hosting opgegeven recordwaarden over. IP-adressen en recordwaarden worden niet verzonnen.

- Externe platformhosting: CNAME van het gekozen subdomein naar het doel van de hosting; eventuele TXT-verificatie volgens die hosting.
- Eigen webserver/TransIP-webhosting: A-record en alleen AAAA als de hosting dat IPv6-adres daadwerkelijk aanbiedt.
- Behoud mailrecords en andere diensten. Rootdomeinen en subdomeinen hebben verschillende recordregels. DNS alleen regelt geen hosting of TLS.
- Controleer daarna DNS, certificaat en HTTP→HTTPS-doorverwijzing.

Officiële uitleg: [CNAME instellen](https://www.transip.nl/knowledgebase/407-een-cname-record-instellen) en [DNS aanpassen](https://transip.nl/knowledgebase/305-dns-nameservers-aanpassen-via-controlepaneel/). Definitieve hostname en records kiest de collega.

## Acceptatie vóór publiek omschakelen

Gebruik een tijdelijke HTTPS-hostname met precies het te promoveren artifact. Voer `integrations/verify-embedded-studios.mjs` vanuit de checkout uit met `IFCX_VIEWER_URL` naar die hostname en `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER` en eventueel `STUDIO_TEST_OUTPUT` volgens de inbouwdocumentatie. Het programma controleert native imports/bewerkingen/exports, gekoppelde selecties, framebehoud, OCS en pakketvervanging; alleen een homepage200 is onvoldoende.

Controleer daarnaast alle zes tekenbladen, pakketdownload, herhaalbezoek met cache en minstens één andere ondersteunde browser. Controleer archivehash, `publicReleaseReady`, `dirty:false` en commit. Bewaar rapport/browseruitvoer bij het artifact. Publieke DNS pas daarna omschakelen.
