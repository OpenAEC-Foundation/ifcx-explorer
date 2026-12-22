# Ingebouwde project-Studio's

Begroting, Planning en Fundering openen respectievelijk Calc, Planner en Pile Plan als echte applicatiepanelen. Elke Studio start bij het eerste gebruik en blijft daarna bestaan bij domeinwissels. **Vergroten** biedt ruimte voor het volledige lint, tabellen en native dialoogvensters. **Studiobestand opslaan** exporteert het actuele native document, inclusief sessiebewerkingen. Het IFCX-pakket wordt niet automatisch aangepast.

De knoppen **Hoeveelheid**, **Kostenpost** en **Activiteiten** bij een geselecteerd bouwdeel openen nu de juiste ingebouwde Studio en selecteren de gekoppelde begrotingsregel of activiteit. Hoeveelheid activeert de hoeveelheidcel; Kostenpost de omschrijving van dezelfde post. Nieuwe en bestaande palen hebben ook **Paal in Pile Plan**. Nieuwe palen selecteren het PP-21-belastingspunt; bestaande palen selecteren hun afzonderlijke contextobject, met status **Bestaand**, belasting **Onbekend** en draagkracht **Onbekend**. De Studio brengt de selectie in beeld en houdt bestaande bewerkingen vast. Ontbreekt een gegeven na een native bewerking, dan verschijnt een melding in plaats van een andere regel te kiezen.

**Gekoppelde referentiegegevens** blijft de tweede weergave voor hoeveelheden, kostenregels, werkpakketten en sonderingen. Er is geen externe Studio-openknop meer. De selectiebrug werkt van gebouwkoppeling naar Studio; terugselectie vanuit deze drie Studio’s is nog geen onderdeel hiervan. Open CAD Studio houdt zijn bestaande selectiebrug.

Een geaccepteerd vervangend IFCX-project sluit de oude native sessies; een afgewezen pakket laat ze intact. Download het actuele Studiobestand om bewerkingen buiten de sessie te bewaren. Laadfouten tonen een knop om opnieuw te proberen. De oorspronkelijke native download blijft beschikbaar naast de export van de bewerkte Studio-sessie.

## Gedeeld schema

De [roadmap](roadmap.md) beschrijft wie aan de aansluiting werkt en welke keuzes openstaan.
De referentieschool importeert de ongewijzigde release
[openaec.ifcx v2026.52.1](../../crates/ifcx-reference/schemas/openaec.ifcx) en draagt die mee,
zodat het pakket offline opent. De versie staat alleen in de import. De definities die
alleen Explorer gebruikt, staan daar onder `openaec::explorer`.

De viewer controleert de velden die de panelen gebruiken met een kleine
[offline selectie](../../crates/ifcx-reference/schemas/studios.json) uit dezelfde release.
Daarna controleert hij onder meer of een volgorderelatie twee activiteiten verbindt en een
kaartweergave naar een plan verwijst. Onder **Instellingen** staat de schemaversie van
Explorer. **IFCX-gegevens** toont de versie die het geopende pakket zelf noemt.

Download voor een broncontrole het bestand
[openaec.ifcx uit v2026.52.1](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v2026.52.1/openaec.ifcx).
Voer vanuit de repository uit met het pad naar dit bestand.

```sh
python tools/studio_schema.py --check pad/naar/openaec.ifcx
```

Bij een nieuwe release controleer je de wijzigingen met de domeineigenaren.
Pas de versie en de gepubliceerde SHA-256 aan in het [script](../../tools/studio_schema.py)
en het adres in `building.rs`, en voer hetzelfde commando zonder `--check` uit. Vergelijk de
definities, de gegenereerde voorbeeldbestanden en de native overdracht. Een release met
gewijzigde velden kan aanpassingen in de adapters en nieuwe voorbeelden vereisen.

## IFCX-namen voor Studio-gegevens

Gedeelde gegevens volgen `openaec::<domein>::<begrip>`. De referentieschool schrijft activiteiten als `openaec::planning::activity`, de volgorde als `openaec::planning::sequence`, begrotingsposten als `openaec::cost::estimateItem`, nieuwe palen als `openaec::foundation::pile` met hun belastingspunt, en sonderingsplaatsen als `openaec::cpt`. De invoer voor het palenplan heet `openaec::explorer::pilePlanInput` en de meetwaarden van een sondering `openaec::explorer::cptProfile`. `openaec::foundation::pilePlan` is de planvariant van Pile Plan Studio. Hoeveelheden blijven gedeelde modelgegevens onder `openaec::quantity`. Bestaande IFC- en IFCCAD-schema's hebben hun eigen namespaces.

De Explorer leest ook de namen en velden van v2026.52.0 en ouder: `openaec::activity` en activiteiten met `predecessor`, `openaec::estimate`, `openaec::cost`, `openaec::cost::costItem`, `openaec::pile`, `openaec::sounding`, `openaec::pilePlanInput`, `openaec::foundation::pilePlanInput` en palenplaninvoer onder `openaec::foundation::pilePlan`. Een object kan één spelling per attribuut bevatten. De generator schrijft de nieuwe spelling. Het pad van een object blijft zijn identiteit.

Voor projectspecifieke Studio-instellingen is `openaec::<app>::<begrip>` bedoeld, bijvoorbeeld `openaec::ops::ganttView` voor een opgeslagen Planner-weergave. De referentieschool bewaart de kaartweergave van Pile Plan onder `openaec::opps::planView`, als apart object met een verwijzing naar het palenplan. De 36 paalkeuzes en hun bron- en testgegevens blijven bij het gedeelde plan. Persoonlijke voorkeuren blijven bij de gebruiker. De adapters gebruiken de native uitwisselingsformaten van de Studio's.

## Native toepassingen

- Calc: upstream isolated loader en frame, met Nederlandse taal en thema. Het startpaneel is standaard dicht in de embedded build. Native import/export blijft de gewone `.ifcCalc` reader/writer.
- Planner: bestaande platformbuild, aangevuld met de oudervensterbrug en native planning-IFC reader/writer. De ingebouwde host slaat het welkomstscherm over en start geen demo-/herstelproject of auto-save herstelopslag. Handmatig geopende native functies blijven beschikbaar binnen dit profiel.
- Pile Plan: bestaande native IFCPP reader en echte AppSession. Export leest de actuele reducer-state en gebruikt de native writer. De 36 bronbelastingen, 6 indicatieve CPT-posities, 108 fictieve draagkrachten en alle 36 gekozen palen blijven behouden. De testmarkering blijft naast het paneel zichtbaar. De CPT-namen in de IFCPP-overdracht bevatten uitsluitend het nummer; de toelichting over indicatieve plaatsing blijft in de metadata. Muiswielzoom op het native kaartvlak gebruikt een annuleerbare listener, zodat het bovenliggende IFCX-venster niet meescrolt.

De panelen volgen licht/donker; Calc gebruikt voor Blueprint zijn blauwe thema en voor hoog contrast zijn eigen hoogcontrastthema. De andere twee gebruiken licht of donker passend bij het hostthema. Originele apprekenkernen zijn niet vervangen door eigen viewers.

## Vastgezette assets

`viewer/vendor/studios/{calc,planner,pile}.json` registreert bronrepository, commit, integratiepatch, checksums van patches/ontvanger/lockfiles en alle verpakte bestanden. De gzipdelen worden vóór uitpakken en elk bestand vóór plaatsing gecontroleerd. `viewer/scripts/prepare-studios.mjs` schrijft uitsluitend de gecontroleerde inventaris naar het genegeerde `viewer/public/studios/` en verwijdert oude bestanden binnen die appmap. De normale `prepare:assets` voert dit mee uit. Er zijn geen lokale Studio-servers nodig voor de ingebouwde route; de statische productiebuild bevat dezelfde frames.

Bronrevisies staan in `integrations/pins.json`; inbouwpatches staan in `integrations/embedded/`. Gebruik voor herbouwen afzonderlijke checkouts onder `.studio-dev/embedded-sources/{calc,planner,pile}` op de exacte revisies, installeer hun vastgezette Node-afhankelijkheden en zorg dat de meegeleverde Pile Plan WASM beschikbaar is. Voer daarna `node integrations/build-embedded-studios.mjs` uit. Voor een reeds voorbereide geïsoleerde bronmap kan `IFCX_STUDIO_SOURCE_ROOT` worden ingesteld; gebruik de gewone lokale appservers niet als bouwkopie. De bouwhelper weigert een afwijkende revisie of conflicterende patch en reset geen bronwerk. Bronprofiel/lockfiles en gemaakte assets worden gecontroleerd, niet de herhaalbaarheid op iedere willekeurige Node/toolchain.

De meegeleverde Calc-versie heeft een volledige MIT-distributietekst met `Copyright (c) 2026 OpenAEC Foundation and contributors`. Calc verklaart MIT in de vastgezette README en het embed-pakket; de copyrightvermelding is op 29 oktober 2026 door de projectgebruiker opgegeven. De oorspronkelijke revisie bevat geen LICENSE-bestand: deze vermelding is een gedocumenteerde aanvulling, geen overgenomen upstreambestand. `calc-license-origin.json` legt bronrevisie, declaraties en checksums vast. De bouwroute bewaart de tekst en de publicatiecontrole controleert tekst en herkomst. Het afzonderlijke bronleveringspunt blijft open.

## Verificatie

De browsercontrole gebruikt echte native imports, UI-bewerkingen en exports vanuit de statische productiebuild; geen ontwikkelmodule of vervangen Studio. Verwachte begininhoud: 2.703 begrotingsposten / EUR 397.443,12; 22 activiteiten / 5 afhankelijkheden / 2.703 bouwdeelverwijzingen; 36 belastingen / 6 CPT's / 108 draagkrachten / 36 gekozen configuraties. Controleer daarnaast het behoud van een echte bewerking en dezelfde iframe-instantie na tabwissels, en het verschil tussen afgewezen en geaccepteerde pakketvervanging.

De uitgevoerde controles staan in [het verificatieregister](embedded-studios-verification.json). Herhalen: start de productiepreview en voer `integrations/verify-embedded-studios.mjs` uit met `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER`, `IFCX_VIEWER_URL` en eventueel `STUDIO_TEST_OUTPUT`. De standaard testuitvoer staat onder het genegeerde `.studio-dev/embedded-verification/`.

De selectie-uitbreiding is apart vastgelegd in [het selectieverificatieregister](native-linked-selection-verification.json), inclusief native begrotingstakken en terugkeren uit Planners IFC-weergave.

## Bestaande palen

De 35 bestaande modelpalen worden als contextlaag binnen de native Pile Plan-viewer getoond en blijven buiten berekeningen en optimalisatie. De 36 nieuwe belastingspunten, 108 fictieve draagkrachten en hun paalkeuzes blijven behouden. B-01..B-35 zijn afgeleide weergavenamen; de oorspronkelijke IFCX-objectpaden blijven de gekoppelde identiteit. XY is het midden van de bronmeshbegrenzing in wereldcoördinaten, omgezet van m naar mm. De kaart toont bestaande palen als neutrale cirkels met een kruisje. Alleen de geselecteerde bestaande paal krijgt een label en toont zijn status en onbekende waarden in de compacte strook onder de kaart. Het eigenschappenpaneel start binnen de Explorer ingeklapt en opent via **Paalopties** in het lint.

De bestaande IFCPP5-structuur bewaart deze objecten in `metadata.external_references` met `entity: IfcPile` en een JSON-omschrijving met namespace `openaec:existing-pile:1`. Belasting en draagkracht zijn expliciet `null`. De Rust-reader/writer bewaart die verwijzingen bij export/heropenen. De aangepaste native interface tekent/selecteert ze als context, zonder extra belastingspunten of nulwaarden te introduceren. Tijdens actieve sonderings- of vergrendelingsbewerkingen is contextselectie geblokkeerd. De selectie is tijdelijke sessiestatus; de contextgegevens zijn projectinhoud.

Verificatie: `integrations/verify-existing-piles.mjs` controleert alle 35 markers, modelselectie, onbekende waarden, wisselen naar een nieuwe paal, lichte/donkere weergave en export/heropenen in een tweede echte Studio-instantie. Resultaten staan in `docs/reference/existing-piles-verification.json`.
