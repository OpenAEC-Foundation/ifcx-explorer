# Verificatie volledig referentiegebouw · 27 oktober 2026

Deze fase volgt op de zelfstandige entreecasus. De resultaten en het toen uitgestelde isoleren-punt in `verification.md` beschrijven de eerdere fase; pakketwissel zet de isoleren-status nu terug.

De aantallen en contourproeven hieronder beschrijven de oorspronkelijke gebouwfase. De actuele BP-21-inhoud en volledige pakketverificatie staan in [ground-drawing.md](ground-drawing.md).

## Gegevens en reproductie

De seed is tegen de broninventaris gecontroleerd: 2.848 elementen, 2.746 meshes, 102 samenstellingen, vier niveaus, 37 ruimteannotaties, 71 palen en zes CPT-profielen. Geen onverklaarde geometrie-uitval. De Python-curatiecontroles testen stabiele ID's, technische veldallowlist, volume van een verplaatste gesloten kubus, ontbrekend volume bij open vorm, ruimteannotaties, GEF-hoeveelheidscodes en expliciete paalclassificatie. Zes tests slagen.

De vier Rust-gebouwtests controleren inventaris/semantiek, fundering en echte CPT-meetreeksen, domeindekking zonder dubbele begrotingsposten, en exacte herhaalbaarheid inclusief map/ZIP-equivalentie. Het volledige pakket laadt met **23 documenten, 11.045 nodes, 39.132 relaties en nul loaderwaarschuwingen**. De afzonderlijke domeinmelding over de afwijkende hoogte van CPT4 staat in het dekkingsregister; nul loaderwaarschuwingen betekent geen foutloze broninhoud.

Twee gerichte tests toetsen echte driehoeksdoorsneden en verbonden polylijnen met behoud van takken/gesloten contouren. De eerste tekenuitvoer was leesbaar in de viewer, maar de onafhankelijke IFCCAD-reader wees de tekening-ID en ontbrekende vlakplaatsing af. Correcte `/cad/dN`-identiteiten en expliciete XY-identiteitsplaatsingen herstellen dit. Alle zes bestanden openen nu: **474 / 562 / 50 / 148 / 90 / 1** entiteiten, met exact behoud van de oorspronkelijke documentbytes. Deze leesproef is geen volledige CAD-edit-/encode-roundtrip.

## Viewer en uitvoer

De release-WASM wordt in een worker geladen; de worker stopt na het doorgeven van de gecontroleerde projectie. Verbonden IFCCAD-contouren verminderen het aantal nodes van ruim 125.000 tot circa 11.000 zonder de snijlijnen weg te laten. Eerste browserlading op de ontwikkelmachine: circa 8–22 seconden, afhankelijk van overige belasting. Het gecomprimeerde pakket is 13.540.467 bytes.

Tweeëntwintig frontendtests controleren onder meer het echte entreepakket via WASM, veilige numerieke SVG-invoer, eindpunttypen, nieuwe gebouw-/registervelden, rechte IFCCAD-polylijnen, plaatsingsgrenzen, stabiele selectie, generieke hoeveelheidseenheden, vijf Blueprint-thema's en hashes van gedeelde assets. Een ontbrekende ZIP die door de ontwikkelserver als HTML wordt teruggegeven, krijgt nu een beschikbaarheidsmelding in plaats van een misleidende ZIP-parserfout.

De browserproeven controleren het volledige gebouw en het kleine voorbeeld, filters, horizontale snede, koppeling tekening→bouwdeel→begroting/planning, 37 ruimterecords, 63 systemen, zes CPT-keuzes, de afwijking van CPT4 en het gekwalificeerde bronraamwerk. Pakketwissel reset isoleren; een ongeldige ZIP laat het vorige project en de selectie staan. Ook lokaal openen van het grote pakket, HTML-fallback, vijf thema's en 375 px mobiel zonder horizontale pagina-overloop zijn gecontroleerd.

De productiebouw slaagt. De bundel bevat Three.js en heeft een niet-blokkerende Vite-melding over de omvang van één JavaScriptchunk. Er is geen externe font-/model-/schemadienst nodig tijdens gebruik.

## Betekenis en resterende grenzen

- Dit is volledige dekking van het beschikbare fysieke bronmodel, geen volledige dekking van IFC4/IFC5 of alle projectdocumenten.
- Brontechniek is zichtbaar onderscheiden van aanvullende voorbeeldkosten, -datums en eigengewichtformules. Bron-UC's zijn geen herberekende normtoets van het gebouw.
- Geometrie is getesselleerd; sluitingscontrole is geen volledige geometrische geldigheids- of normatieve meetcontrole. Bronplaatsingen zijn al in meshpunten verwerkt.
- Exacte ruimtegrenzen, CPT-XY en een bewezen IFC/NAP-transformatie ontbreken. Deze feiten blijven expliciet onbekend.
- De viewer ondersteunt rechte IFCCAD-contouren in het XY-identiteitsvlak. Andere CAD-plaatsingen en actieve USD-plaatsing worden geweigerd om een verkeerde positie te voorkomen. Geen algemene CAD-/IFCX-viewer.
- De bronbestanden blijven privé. De gecureerde technische seed en gereproduceerde IFCX-documenten zijn de openbare referentie-invoer/-uitvoer.
- Werk blijft lokaal in de beheerde ontwikkelwerkmap; er is geen push, merge of publicatie uitgevoerd.

## Review

Een onafhankelijke reviewer beoordeelde de volledige fase van `b8de4a2` tot `130aeb6`. Er waren geen Critical-bevindingen. Eén Important-bevinding en één Minor-bevinding zijn in één herstelronde aangepakt:

- **Present maar leeg domeinrecord:** `openaec::system: null` kon door de pakketloader behouden blijven en later een paneelfout geven. De viewer controleert nu de aanwezigheid én de objectvorm van alle gebruikte nieuwe domeinrecords vóór projectvervanging. Een echt opnieuw verzegeld ZIP-regressiepakket faalde eerst en wordt nu tijdig afgewezen. Null/false-varianten van systemen, palen, sonderingen, fundering, uiterlijk, dekking, tekeningverwijzing en begrenzing worden ook getest. Onbekende niet-geconsumeerde attributen blijven behouden.
- **Selectie boven een snede:** een nieuw gekozen dakobject kan volledig boven de actieve snijhoogte liggen. De viewer schakelt de snede uit wanneer gevalideerde object-/kindbegrenzingen aantonen dat de selectie anders geheel verborgen blijft. Een snede die nog een deel van het object toont blijft actief.

De frontendtests en productiebouw zijn na herstel opnieuw uitgevoerd. De Rust-workspace telt 38 geslaagde tests en één geslaagde doctest. Er is geen tweede reviewcyclus uitgevoerd.

## Los entreevoorbeeld verwijderd

Op verzoek is het losse entree-raamwerk uit de viewerkeuze, voorbeeldmap en openbare viewerbestanden verwijderd. De viewer opent het volledige gebouw en kan dat na het openen van een eigen pakket opnieuw laden. Beide CLI-generatiecommando’s leveren nu het volledige gebouw. De kleine historische gegevens staan uitsluitend bij de regressietestfixtures; de tests zijn niet afhankelijk van een meegeleverd los entreevoorbeeld.

## Diepteweergave en tekencodering

Het flikkeren op dak- en gevelvlakken is gereproduceerd met twee vlakken op 1 mm afstand bij een kijkafstand op gebouwschaal. De standaarddieptebuffer liet 6.337 van 6.400 gemeten middenpixels onterecht door het achtervlak bepalen. Met de logarithmische dieptebuffer zijn dat nul pixels. De ontwikkelcontrole op `/tests/depth-regression.html` gebruikt de echte Scene-renderer en herhaalt deze proef op drie kijkafstanden. Zie ook de [Three.js-uitleg over cameradiepte](https://threejs.org/manual/en/cameras.html).

Bij de verwijdering van het losse voorbeeld ontstond bovendien een UTF-8/Windows-1252-verwisseling in de UI-tekst. De oorspronkelijke UTF-8-tekst is hersteld en de verwijdering opnieuw toegepast met expliciete UTF-8-invoer en -uitvoer. De browsercontrole toetst Nederlandse accenten, objectsymbolen, scheidingstekens en de afwezigheid van de foutieve tekenreeksen. Ook laden, draaien en zoomen van het volledige gebouw zijn opnieuw gecontroleerd.

## Gekoppelde beganegrondtekening

De nieuwere tekenfase voegt native maten, teksten en arceringen toe en sluit Open CAD Studio aan. De historische aantallen en alleen-lijnweergave hierboven horen bij de voorgaande fase. Actuele inhoud, pakketgrootte, bronpinnen en verificatie staan in [ground-drawing.md](ground-drawing.md).
