# IFCX → Planner, Calc en Pile Plan Studio

De lokale testpagina voor het oorspronkelijke pakket opent drie zelfstandige lokale webapps met een native projectbestand. Gebruik de knoppen op **Planning**, **Begroting** en **Fundering** op http://127.0.0.1:5173/tests/package-harness.html. Een geslaagde overdracht wordt pas gemeld nadat de app de native invoer heeft geladen. De downloadknop levert hetzelfde bestand voor handmatige import. Een ontbrekende lokale server, geblokkeerd tabblad of mislukte import levert een zichtbare foutmelding.

| App | Lokale webapp | Native project | Overgedragen inhoud |
|---|---|---|---|
| Open Planner Studio | http://127.0.0.1:5177/ | `.ifc`, IFC4X3_ADD2 | 22 activiteiten, 5 afhankelijkheden, 2.703 bouwdeelverwijzingen |
| Open Calc Studio | http://127.0.0.1:5175/ | `.ifcCalc` 2.2.0 | 2.703 posten, € 397.443,12 directe voorbeeldkosten |
| Open Pile Plan Studio | http://127.0.0.1:5176/ | `.ifcpp`, schema 5 | 36 nieuwe palen/belastingen, 35 bestaande contextpalen, 6 indicatieve CPT-posities, 108 fictieve draagkrachten |

Poort 5174 is gereserveerd voor een al actieve, afzonderlijke Pile Plan-werkmap. Deze integratie laat die server intact.

## Lokale apps herstellen of starten

Vanuit de IFCX-werkmap, met Node/npm en Git op PATH:

```powershell
.\integrations\start-studios.ps1 -Start
```

Het script controleert de bronrevisies in `pins.json`, past de kleine app-patches toe en kopieert dezelfde overdrachtsontvanger naar elke app. Ontbrekende afhankelijkheden worden geïnstalleerd. `-Install` vernieuwt de afhankelijkheden vanuit de vastgelegde lockfiles. De appkopieën en logs staan onder de genegeerde map `.studio-dev`; de oorspronkelijke repositories blijven onaangeroerd. Het script reset geen bestaande wijzigingen. Een bezette poort wordt gemeld en het proces blijft intact.

De Pile Plan-revisie is op dit moment alleen in de lokale repository aanwezig. Geef zo nodig `-PileSource 'C:\pad\naar\Pile Plan Studio'` mee. Voor een nieuwe Pile Plan-kopie bouwt het script de Rust/WASM-kern; daarvoor zijn `wasm-pack` en het target `wasm32-unknown-unknown` nodig. De reeds geteste lokale kopie heeft die runtime beschikbaar. De viewer wordt met zijn bestaande ontwikkelcommando gestart. Publieke appwebsites hebben deze ontvanger nog niet; dit werk publiceert niets.

Als een vaste poort door een andere werksessie wordt gebruikt, laat die server intact. Start de betreffende bestaande app op een vrije poort en stel in het genegeerde `viewer/.env.local` bijvoorbeeld `VITE_IFCX_CALC_URL=http://127.0.0.1:5185/` in. Ook `VITE_IFCX_PLANNER_URL` en `VITE_IFCX_PILE_URL` zijn beschikbaar. De viewer gebruikt die URL voor zowel het nieuwe tabblad als de exacte overdrachtsorigin. Zonder lokale instelling blijven de bovenstaande vaste poorten gelden. Herstart de viewer na het aanpassen van deze lokale instellingen.

## Gegevens en betekenis

**Planner.** De activiteiten en datums zijn voorbeelden. Het IFC bevat uitsluitend planning: deze Planner-versie weigert gebouwproducten om gegevensverlies bij opslaan te voorkomen. De relatie met het gebouw blijft daarom in de native taakomschrijving staan, met projectidentiteit, IFCX-pad en fysieke objectpaden. Native taakidentiteiten blijven stabiel. De activiteiten zijn handmatig gepland op een kalender van kalenderdagen; start en eindgrens om 00:00 bewaren de exclusieve IFCX-einddatum. Afhankelijkheden blijven aanwezig, maar verschuiven deze vastgezette voorbeeldvensters niet vanzelf.

**Calc.** De hoeveelheden blijven gelijk, elke prijsbare fysieke bladcomponent komt eenmaal mee. Alle tarieven zijn fictief. De native prijs staat in `normUnitPrice`. IFCX rondt bedragen per post op centen af, terwijl Calc verder rekent met ongeronde producten. Daarom is de effectieve native prijs het afgeronde IFCX-postbedrag gedeeld door de ongewijzigde hoeveelheid. De oorspronkelijke nominale prijs, hoeveelheid, afgerond bedrag en afrondingsregel blijven in `notes` bewaard. Daardoor blijven elke post en het totaal gelijk na native herberekening en opslaan/heropenen. `directCostsOnly` voorkomt onbedoelde opslagen en btw. Een eventueel door de reader toegevoegde lege lage-btw-regel verandert het totaal niet. De kostenpost heeft een eigen IFC GUID; het bouwdeel staat afzonderlijk in de IFCX-verwijzing.

**Pile Plan.** PP-21 levert 36 belastingen van 132–378 kN. De DWG-paalobjecten zijn via gedeelde auteursidentiteiten aan de fysieke IFCX-palen gekoppeld. Belastingslabels worden alleen aanvaard wanneer één constante labelverschuiving alle 36 objecten uniek paart. Alle 36 bron-/modelposities bevestigen dezelfde rotatie en translatie binnen 0,01 mm. De 35 bestaande palen blijven buiten de nieuwe belastinglocaties, maar komen als gekoppelde contextlaag mee: status bestaand, belasting onbekend en draagkracht onbekend.

De zes CPT-posities zijn gedigitaliseerd uit de relatieve opzet van ST-2, met een indicatieve schaal en een **aangenomen modelanker**. Ze zijn geen ingemeten model- of RD-coördinaten. De oorspronkelijke GEF-profielen blijven in IFCX behouden; de IFCPP-route gebruikt de locaties en draagkrachttabel, geen nieuw uit de GEF afgeleid funderingsadvies. De definitieve geotechnische draagkrachttabel is niet teruggevonden.

Op expliciet verzoek zijn de draagkrachten fictief en zo gekozen dat de bestaande paalkeuzes in de test voldoen. De deterministische curve gebruikt bij Ø219 mm en −20 m NAP 1,15 maal de hoogste bronbelasting als basis, neemt met 28 kN per meter diepte toe en varieert beperkt per CPT; grotere diameters krijgen meer draagkracht. Dit is een testformule, geen geotechnische methode. De matrix bevat 6 CPT's × 3 diameters × 6 puntniveaus. Paalkopniveau −2 m NAP en 500 EUR/m³ paalkosten zijn aanvullende expliciete testaannamen. De echte Rust/WASM-kern beoordeelt alle 36 gekozen configuraties als `valid`; benutting circa 35–82%.

Het IFCX-domein `/ground/pile-plan-integration` bewaart de bronbelastingen, objectrelaties, registratiestatus en fictieve waarden. Per draagkracht staat `synthetic-integration-test`; per CPT-positie `indicative-registration-test`. IFCPP bewaart bronstatus en fictieve betekenis in projectmetadata, importlog en externe verwijzingen. De gekozen palen bewaren hun fysieke IFCX-identiteit in `external_references`. De geopende app toont permanent de testmarkering. Het originele geotechnische advies wordt niet nagebootst of opgenomen.

## Overdracht en controle

De overdracht gebruikt uitsluitend een verse token, bronorigin en versie in de URL-fragmenten. Het project zelf gaat via `postMessage` nadat de ontvanger gereed is. Beide zijden controleren exacte origin, venster, token, app en versie. Er is één import per ontvanger. Afbreken en verlopen worden ook naar het tabblad gestuurd; de laadroute controleert dit opnieuw vóór het native project wordt vastgelegd en vóór de bevestiging. Een laadbevestiging is vereist; na 60 seconden volgt een foutstatus met downloadmogelijkheid. Er wordt niets teruggeschreven naar IFCX en er is geen upload naar een publieke server. De Pile Plan-handoff opent een afzonderlijke sessie zonder het gewone browserherstel te overschrijven.

De native rondgang is reproduceerbaar met `integrations/verify-studios.mjs` en Playwright. Optioneel: `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER`, `STUDIO_TEST_OUTPUT`. Het script opent de drie apps via de echte viewerknoppen, controleert hun laadbevestigingen, gebruikt de echte native readers/writers en controleert bedragen, datums, objectidentiteiten en de geldigheid van alle 36 paalkeuzes. Browserfouten maken de controle ongeldig. De gewone Python-curation-, Rust- en viewertests blijven aanvullend van toepassing.
