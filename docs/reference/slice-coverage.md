> Historisch: dit document beschrijft de eerste codec-testcasus. Het entreevoorbeeld en zijn rekengegevens zijn verwijderd uit het actuele gebouwpakket. Zie [constructieve bronuitvoer](structural-output.md) voor de huidige Beatrix-uitwerking.

# Entree-raamwerk: inhoud en dekking

Dit is de eerste verticale slice van het grotere gebouwvoorbeeld: 13 IFCX-documenten, 42 nodes en 86 geïndexeerde relaties. De documenten zijn als leesbare map én deterministische ZIP beschikbaar. De ongewijzigde casus laadt met nul meldingen.

## Herkomst

De gecureerde constructieve gegevens komen uit **2044-CB-21 Constructieberekening Bijlage A**, paragraaf 5.4, Staal boven entree. Gebruikte PDF-pagina's: 88 (knopen, staven, profielen), 90 (permanente belastingen), 94–96 (resultaten en controles). XFrame2D 2024.2.01; bronrapportdatum 31 oktober 2023. De originele PDF en andere Beatrixgebouw-stukken blijven buiten de repository en het pakket. De bronregistratie bevat alleen documentnaam, paginaverwijzingen en status.

| Onderdeel | Concrete inhoud | Status |
|---|---|---|
| Analytische knopen | (5200,-2700), (0,0), (2700,0), (4700,0), (5200,0) mm in bron-X/Z | Bron; verticale steun bij knoop 3 afgeleid uit diagram |
| Analytische staven | 1: n1–n5, 2700 mm; 2: n2–n4, 4700 mm; 3: n4–n5, 500 mm | Bron |
| Fysieke ligger | Eén object, 5200 mm, gekoppeld aan staven 2 en 3 | Expliciete groeperingsaanname |
| Fysieke kolom | Eén object, 2700 mm, gekoppeld aan staaf 1 | Afgeleid uit bronstaaf |
| Profielen | S235; L300X100X15 en Ø76×4, bronmassa/doorsnede/traagheid | Bron; geen herberekening van profielgegevens |
| Vorm | Geëxtrudeerd hoekprofiel zonder afrondingen; holle buis met 32 facetten | Afgeleide meshbenadering, geen BRep |
| IFCCAD | Twee lijnsegmenten, model-layout, laag en lijnpatroon | Afgeleide schematische tekening |
| Belastingen | Elf permanente bronrecords: eigen gewicht, q- en puntlasten | Transcriptie; niet compleet solverinvoercontract |
| Controles | Ligger UC 0,28 (buiging), kolom UC 0,26 (knik), combinatie 1.2 | Geregistreerde bronresultaten, niet herberekend |
| Resultaten | Reactie n3 33,816 kN; moment staaf 2 -19,499 kNm; verplaatsing n4 -3,0 mm | Geregistreerde bronresultaten |
| Hoeveelheden | Ligger 5,2 × 45,3 = 235,56 kg; kolom 2,7 × 7,0 = 18,90 kg | Afgeleid, fysieke objecten eenmaal geteld |
| Begroting | 5 EUR/kg: 1.177,80 + 94,50 = 1.272,30 EUR | Fictief all-in voorbeeldtarief |
| Planning | Werkvoorbereiding 29–31 oktober en montage 2–4 november 2026, einddatums exclusief | Fictief voorbeeld; montage volgt voorbereiding |

De afgeleide massa is opzettelijk reproduceerbaar uit de overgenomen profielmassa's. Ze is geen kopie van de afgeronde samenvatting "250 kg" in het bronrapport. De modelweergave verschuift bron-Z met +2700 mm en zet millimeters om naar meters, met Z omhoog. Broncoördinaten blijven afzonderlijk bewaard.

## Relatie met applicaties en IFCX-alpha

| Applicatie / ambitie | Aangetoond in deze slice | Nog uit te werken |
|---|---|---|
| Open BIM Studio | IFC Beam/Column-classificatie en USD-mesh | Ruimtelijke gebouwstructuur, ruimten, overige bouwdelen, installaties, materialen en eigenschappen |
| Open CAD Studio / IFCCAD | Huidige IFCCAD-reader opent beide lijnobjecten; vreemde context blijft in oorspronkelijke bytes behouden | Brede CAD-dekking, doorsneden, maatvoering, Paper-layouts, bewerkbare koppellaag |
| Open Planner Studio | Activiteiten, afhankelijkheid, objectlinks en datums | Kalender, voortgang, resources, 4D-animatie, applicatie-import |
| Open Calc Studio | Herleidbare hoeveelheid, tarief, bedrag en objectlink | Volledige begrotingsstructuur, recepturen, BTW, live applicatie-import |
| Structural Calculations Studio | Gekoppelde broncontrole en formule/versie-invoer | Uitvoerbare normtoetsen en eigen berekeningsdocumentcontract |
| Open FEM Studio | Knopen, staven, bronprofielen, belastingen en geregistreerde resultaten | Solverinvoer, lokale assen, volledige vrijheidsgraden, verbindingen en herberekening |
| Open Pile Plan Studio | Expliciet afwezig | Funderings-/palenplan zodra geschikte brongegevens worden gecureerd |

Het gebruik van `bsi::ifc::class` en `usd::usdgeom::mesh` is gebaseerd op de officiële gepinde alpha-schema's. `openaec::member`, hoeveelheden, relaties en domeinrecords zijn experimentele mappings. Hun betekenis kan al in IFC4 bestaan; ze zijn geen bewering dat buildingSMART deze onderwerpen niet gaat ondersteunen. Het pakket wordt niet gepresenteerd als rechtstreeks importeerbaar in al deze applicaties.

## Aangetoonde interoperabiliteit

De tekening is geopend met `ifccad` op commit `2c7a4569804bff090b6cb1d894281bbe3f0b143c`: twee modelentiteiten en exact behoud van `source_bytes()`. Extra attributen staan in `openaec::`; de gesloten bestaande `ifccad::`-objecten worden niet uitgebreid. De gepinde profielbeschrijving vraagt RGB voor de laagkleur, terwijl de reader ook Foreground ondersteunt; deze casus gebruikt het gezamenlijke RGB-subset en laat entiteitappearance erven.

Dit bewijst lezen en behoud van de oorspronkelijke bron. De CAD-projectie opnieuw encoderen is een ander proces en kan vreemde context verliezen; er is geen onbeperkte edit-roundtripgarantie. Zie de [reproduceerbare readerproef](../../compat/ifccad-check/README.md).

## Volgende uitbreiding

Eerst een samenhangende bouwlaag met ruimten, gevel, constructie en installatie uitbreiden, met een dekkingsmatrix per betekenis: bron, IFC4-equivalent, alpha-voorbeeld/schema, OpenAEC-voorstel, consumer en onafhankelijke verwachte uitkomst. Daarna tekenbladen en doorsneden, begrotingsstructuur en werkpakketten; vervolgens uitvoerbare constructieve/FEM-berekeningen en waar aanwezig funderingsinformatie. Het model blijft het navigatiecentrum; elke nieuwe discipline gebruikt gedeelde objectidentiteiten en expliciete eigendom van gegevens.
