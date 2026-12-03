# Voorbereiding openbare IFCX Explorer-repository

Controle gestart op 2 december 2026 en afgerond op 3 december 2026, gebaseerd op remote main
c3e312adc2c4ef420ec6bffd7df460e2e1338df2.
De repository is tijdens deze taak privé gebleven. Er is niets gepusht,
geen geschiedenis herschreven en geen deployment of budgetwijziging uitgevoerd.

## Conclusie

Binnen de beschreven controle is geen concrete vertrouwelijkheids- of geheimenblokkade
gevonden voor openbaarmaking. De voorbereide licentiewijzigingen moeten eerst worden
geïntegreerd. De repo blijft privé totdat openbaarmaking expliciet wordt uitgevoerd.
De hieronder genoemde upstream-testuitzonderingen blijven zichtbaar in het bewijs.

## Licentie

De bestaande Cargo-verklaring MIT OR LGPL-3.0-or-later is uitgewerkt in
[LICENSE](../../../LICENSE), [MIT](../../../LICENSE-MIT),
[LGPL3](../../../LICENSE-LGPL-3.0) en [GPL3](../../../COPYING-GPL-3.0).
De GNU-teksten zijn byte voor byte overgenomen uit de reeds vastgezette,
meegeleverde officiële licentieteksten. Checksums staan in
[license-text-hashes.json](license-text-hashes.json).

De verklaring betreft eigen Explorer-code en bijbehorende documentatie.
Studio's, externe broncode, schema's, fonts en Blueprint-materialen houden
hun eigen licenties. Het oorspronkelijke private projectdossier wordt hiermee
niet voor verspreiding gelicentieerd.

De vier bestanden worden geselecteerd voor het bronpakket en opgenomen in de
website onder legal/licenses/. De bestaande juridische pagina verwijst ernaar.
De gerichte controles zijn toegevoegd aan de bestaande workflow.

## Gecontroleerde inhoud

| Onderdeel | Bereik |
| --- | --- |
| Git-geheimenscan | Gitleaks 8.30.1, 60 bereikbare commits, circa 450 MB diffinhoud; waarden afgeschermd |
| Git-objecten | 2.089 unieke bestandsobjecten, 2,84 GB, inclusief oudere en lokale taakrefs |
| Archieven | 69 unieke samengestelde groepen, inclusief zes versies van het bronpakket |
| Uitgepakte inhoud | Circa 13,81 GB bladinhoud; herhaalde bytes herkend met SHA-256, zonder verlies van bronattributie |
| Projectgegevens | Gecurateerde JSON/IFCX/gzip/ZIP-varianten en historische voorbeeldarchieven |
| GitHub-meta-informatie | Vier issues/PR's; geen issuecommentaren, releases of behouden Actions-artefacten |
| Workflowlogs | Zestien logs opgehaald en met Gitleaks gecontroleerd; 1,28 MB tekst, nul meldingen |

De lijst met publieke refs laat interne lokale branchnamen weg. De lokale invoer-SHA's
staan geanonimiseerd in archive-results.json; de onverkorte invoerlijst blijft lokaal bewaard.

De twee Gitleaks-meldingen zijn vaste UUID-sessietokens in nagebootste unittests,
geen externe-servicecredentials. De afzonderlijke beoordeling staat in
[git-secret-triage.json](git-secret-triage.json).

Er zijn geen Beatrix-bron-PDF's, oorspronkelijke project-IFC/DWG's of
project-e-mailadressen gevonden binnen deze controles. De 328 archiefmeldingen
betreffen upstream-materiaal: Planner-voorbeeldmodellen, PDF/XLSX-testbestanden,
Calc-briefpapier, een openbaar smol-voorbeeldcertificaat en een herhaald
placeholder-token in de camera-controls-handleiding. De placeholder is op
exacte SHA-256 geverifieerd. Volledige bestandsnamen en hashes staan in
[archive-results.json](archive-results.json).

## Aanvullende padcontrole

De onafhankelijke review vond een gemiste configuratienaam direct bovenin een archief.
Dat randgeval is met een falende test bevestigd en hersteld. De aanvullende
historische padcontrole is op 3 december voltooid: dezelfde 69 archiefgroepen en
13,81 GB bladinhoud, zonder nieuwe vertrouwelijke paden. De extra documentmeldingen
zijn interne Office-leden van dezelfde eerder beoordeelde documenten. De dertig
onleesbare upstream-testgevallen zijn ongewijzigd. Zie [padcontrole](archive-path-results.json).
De oorspronkelijke inhoudsscan en deze aanvulling hebben afzonderlijke scannerhashes.

De workflowlogscan is eveneens op 3 december voltooid: nul meldingen in zestien logs.

## Expliciete uitzonderingen

Vier versleutelde leden van het upstream 7z-wasm-testarchief konden niet
inhoudelijk worden gelezen. Daarnaast bevat flate2 een bewust ongeldig
gzip-testbestand. Deze vijf unieke uitzonderingen komen in zes historische
bronpakketten terug: dertig meldingen in totaal. De rest van ieder bronpakket
is wel doorlopen. Ze zijn als bekende upstream-testfixtures beoordeeld,
niet stilzwijgend als succesvol gelezen aangemerkt.

Er is geen OCR uitgevoerd en geen volledige handmatige inhoudscontrole van
alle binaire voorbeeldbestanden. Patrooncontroles geven geen garantie dat
iedere mogelijke vertrouwelijke waarde afwezig is. De scope omvat bereikbare,
opgehaalde Git-refs; geen onbereikbare serverobjecten, reflogs of externe systemen.

## Verificatie en workflow

Gerichte lokale controles: elf archiefaudittests, twee licentieselectietests,
zes bestaande bronveiligheidstests en acht Node-bronleveringstests.
Daarnaast zijn JavaScript-syntaxis en de Git-diff gecontroleerd.
De Rust- en Studio-runtimecode is niet gewijzigd; er is geen nieuwe volledige
website- of Rust-build uitgevoerd en er is geen nieuwe compiler-cache gemaakt.

De laatste GitHub-workflow, run 45643512278 van 25 november 2026, faalde voordat enige bouwstap
startte. GitHub meldde: "The job was not started because an Actions budget is
preventing further use." Deployment is daarom overgeslagen. Dit bewijst geen
code- of testfout.

De workflow gebruikt ubuntu-latest, alleen push naar main of een handmatige
start, en contents: read. Standaard GitHub-hosted runners zijn voor openbare
repositories gratis; grotere runners en opslag hebben andere voorwaarden.
Een nieuwe workflow is in deze taak niet gestart; of het budget na die run nog blokkeert is daarmee niet opnieuw vastgesteld.

## Bewijs en herhalen

- [Samenvatting, uitzonderingen en status](summary.json)
- [Volledig archiefresultaat](archive-results.json)
- [Herkomst van het placeholder-token](upstream-placeholder-triage.json)
- [Inventaris workflowlogs](workflow-log-inventory.json)
- [Geheimenscan workflowlogs: nul meldingen](workflow-log-secret-findings.json)
- [Behouden werkmappen en refs](retained-work.json)

Herhaal de alleen-lezen archiefcontrole vanuit de repositoryroot met
python publication/audit-repository.py --output <lokaal-rapport.json>.
Voer deze omvangrijke opdracht via de gedeelde build-slot-runner uit.
De scanner extraheert geen volledige caches; tijdelijke archiefbestanden
worden na iedere groep gesloten en verwijderd.

Gitleaks is tijdelijk uit de officiële v8.30.1-release opgehaald en tegen het
bijbehorende checksum-bestand gecontroleerd. De Git-scan gebruikte
git --log-opts="--all --full-history", volledige redactie en decodering tot
drie niveaus. Workflowlogs krijgen daarnaast archiefdoorloop tot vier niveaus.
Het tijdelijke uitvoerbare bestand en de logkopieën zijn na controle verwijderd.

Voor een latere zichtbaarheidswijziging moeten de voorbereide licentiewijzigingen
eerst worden geïntegreerd. Controleer bij nieuwe commits of bronpakketten de
betreffende nieuwe inhoud opnieuw. Openbaarmaking zelf blijft een afzonderlijke,
expliciete handeling.

Bronnen:
[GitHub: zichtbaarheidswijziging](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility),
[GitHub: Actions-verbruik](https://docs.github.com/en/billing/concepts/product-billing/github-actions),
[Gitleaks](https://github.com/gitleaks/gitleaks),
[smol-voorbeeld](https://github.com/smol-rs/smol/blob/v2.0.2/examples/tls-server.rs).
