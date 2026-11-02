# Daglicht en ventilatie

De berekeningenweergave bevat nu naast de vier constructieve rapporten 11 daglichttoetsen (21 raamgroepen) en 23 ventilatieregels. De technische gegevens komen uit ABB-21 van 27 oktober 2023, PDF-pagina's 6-11. Alle zes pagina's zijn gerenderd en visueel gecontroleerd. De oorspronkelijke PDF blijft privé.

`analysis/building-physics.ifcx` bevat experimentele `openaec::environmentalReport`-records en een `openaec::ventilationBalance`. De gecureerde generatorinvoer staat in `crates/ifcx-reference/data/environmental.json`. Ieder record bewaart domein, datum, bronpagina, oorspronkelijke ruimtenaam/-nummer, oppervlakte en relevante invoer/uitvoer. Een `reports`-relatie koppelt de ruimte-identiteit; de bestaande CAD-bindings bieden navigatie naar de echte OCS-tekening. Dit zijn ruimteregisteridentiteiten, geen verzonnen geometrische IfcSpace-grenzen of individuele raamkoppelingen.

Daglicht toont benodigde/equivalente oppervlakte, het oorspronkelijke oordeel en optioneel de raamgroepen met aantal, b/h, Ad, Cu, Cb en Ae. De bron noemt Bouwbesluit/NEN2057, 5%, LTA0,7 en CLTA1,0; er wordt geen nieuwe normtoets uitgevoerd. Exacte bronwaarden blijven behouden, ook 8,36 als totaal waar afgeronde deelwaarden samen 8,37 zijn. Kleine afwijkingen worden op verzoek van de gebruiker niet prominent als fout gepresenteerd.

Ventilatie toont bronfunctie, opgegeven bezetting en benodigd debiet in dm³/s. Lege bezettingsvelden blijven onbekend. De benodigde bronvloertotalen 1050 en1105 dm³/s staan los van de opgetelde afgeronde regels (1050,1 en1105,1). Geleverde capaciteit of een sluitende toevoer-/afvoerbalans is hiermee niet aangetoond.

## Ruimtekoppelingen

30 van de34 berekeningsrecords zijn gekoppeld aan19 unieke huidige ruimten. Kleine oppervlakteverschillen blijven zichtbaar als gegevens, zonder extra waarschuwing. De beganegrondventilatie gebruikt broncodes01-11: die zijn via functie/naam en oppervlakte gecorreleerd aan huidige ruimten0.10,0.19,0.20,0.11,0.12,0.18,0.15,0.13,0.16,0.17. Dit is een expliciete correspondentie, geen geverifieerde volledige ruimtelijke dekking.

Bij0.11 noemt de bron Kleuteropvang waar het huidige register Groepsruimte6a/Aula noemt. Bij1.16 is de huidige leerpleinoppervlakte61,81m² tegenover bron30,15m² daglicht /29,6m² ventilatie. Deze duidelijk andere functie/omvang blijft toegelicht; het bronresultaat wordt niet uitgebreid naar de hele huidige ruimte.

Vier ventilatieregels blijven ongekoppeld: BG07 (gecombineerd voorportaal/toiletten),1.10 en1.12 (onzekere gecombineerde sanitaire dekking),1.17 (niet aanwezig in het huidige register). Ze blijven volledig bekijkbaar zonder een willekeurig modelobject te selecteren.

## Bediening en verificatie

Berekeningen heeft de keuzes Constructie, Daglicht en Ventilatie. Een bronruimteregel opent detail en selecteert de gekoppelde huidige ruimte. Vanuit het ruimteregister opent Rekenrapport dezelfde context. De tekeningsactie gebruikt bestaande OCS-import en native selectiebevestiging. Geen extra solver of bewerkingsinterface.

Tests bewaken bronankers, ontbrekende bezetting, onzekere koppelingen, afwijkende afgeronde totalen, selectie van ruimte/CAD-annotatie, typevalidatie, HTML-escaping en NL/EN. Browser- en volledige suite-uitkomsten worden vastgelegd in de verificatienotitie bij afronding. De paaldraagkrachtberekening via Geotechniek Studio blijft geparkeerd, evenals native export naar Structural Calculation Studio.

De [verificatie](daylight-ventilation-verification.json) bevat pakketidentiteit, native OCS-bevestigingen, inventaris en controles. Uitgevoerd: volledige Rust-releasewerkruimte,143 viewertests,6 Python-curatietests, TypeScript en productiebuild. De browser controleert BP-21/BP-22 met geselecteerde ruimten, broninvoer, onbekende bezetting, losse rapporten, NL/EN en licht/donker; onafhankelijke review heeft geen resterende belangrijke bevindingen. Alleen lokaal uitgewerkt en opgeslagen.
