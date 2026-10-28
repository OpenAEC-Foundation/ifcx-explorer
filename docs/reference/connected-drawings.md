# Verbonden technische tekenbladen

Naast de gecureerde BP-21-plattegrond bevat de referentie drie volledige technische bladen uit de DWG-bronnen: PP-21, CP-21 en BDS-21. Alle oorspronkelijke Model-space-inhoud, afhankelijke blokken en niet-standaard papier-vensters blijven behouden. Oorspronkelijke papierobjecten en titelblokken zijn vervangen door eigen OpenAEC-bladopmaak; originele DWG/PDF-bestanden en contactgegevens blijven buiten de repository.

| Blad | Eigen IFCX-root | Tekenvensters | Lineaire maten | Hoekmaten | Unieke gekoppelde bouwdelen |
|---|---|---:|---:|---:|---:|
| PP-21 · Palenplan | `/cad/d7` | 2 | 47 | 0 | 75 |
| CP-21 · Constructietekening | `/cad/d8` | 14 | 257 | 2 | 196 |
| BDS-21 · Doorsneden deel 1 | `/cad/d9` | 5 | 76 | 1 | 1.073 |

De bladen bevatten ook technische legenda's, details en isometrieën. Elk venster behoudt de oorspronkelijke schaal en onderlinge plaatsing. Het eigen papierformaat omsluit alle vensters; CP-21 gebruikt daardoor een aangepast formaat van 1.462 × 900 mm. Dit is een technische bronuitwerking, geen kopie van de oorspronkelijke papieropmaak of een nieuwe constructieve goedkeuring.

## Modelrelaties

Alleen plaatsingen met een unieke gedeelde authoring-identiteit krijgen een fysieke modelkoppeling. Herbruikbare blokdefinities krijgen geen eigen fysieke identiteit. Herhaalde weergaven van hetzelfde bouwdeel blijven aparte tekenobjecten met dezelfde modelverwijzing. Numerieke CAD-bronhandles uit verschillende DWG's worden gescheiden door de tekenroot.

Bij PP-21 zijn de kracht- en nummerlabels van de 36 nieuwe palen gecontroleerd met dezelfde globale bronregistratie als de bestaande Pile Plan-invoer. Een wijziging van kracht, paalnummer of identiteit wordt afgewezen. De 35 bestaande palen behouden hun status. De fictieve draagkracht en indicatieve CPT-registratie blijven expliciet als testgegevens gemarkeerd. Een modelkoppeling van een doorsnede bewijst geen ruimtelijke doorsnede-/wereldregistratie; die wordt niet verzonnen.

Iedere seed heeft een vastgelegde SHA-256 en een expliciet beoordeelde modelbaseline. Normaal genereren kan een gewijzigde seed, gewijzigd of ontbrekend gekoppeld bouwdeel niet opnieuw goedkeuren. `review_source_drawings` is uitsluitend een afzonderlijke authoringstap en weigert bestaande baselines te overschrijven. De generator bewaart afleidingsrelaties voor latere stale-controle.

## Conversiegrenzen

Vier CP-21-splines en 1.664 BDS-21-splines behouden hun oorspronkelijke parameters; de zichtbare CAD-geometrie gebruikt adaptief bemonsterde polylijnen met een koordcriterium van 0,05 mm. Dit is geen gecertificeerde maximale curve-afwijking. De twee CP-21- en één BDS-21-hoekmaat behouden hun oorspronkelijke maatbeeld als blokplaatsing en exacte hoekparameters, inclusief beide meetpunten, hoekpunt en definitiepunt in oorspronkelijke millimeters. De DWG-radialen worden correct naar graden vertaald; native parametrisch hoekmaatbewerken is nog niet beschikbaar. Eén BDS-21-arcering gebruikt de expliciete alternatieve converter met een aansluitmarge van 0,25 mm.

Tekst gebruikt Arial met behoud van de oorspronkelijke fontmetadata. Exacte oorspronkelijke typografie is niet gegarandeerd. Alle conversiemeldingen en herstelacties staan in de bronrapporten bij de seeds en in het IFCX-bestand. Geen onbekend technisch bronobject wordt stilzwijgend weggelaten.

## Open CAD Studio

De vier rijke tekenbladen openen rechtstreeks als IFCX via de gepinde OpenCADDocument-route. Studio start één keer per geopend project. Elk tekenblad wordt bij eerste gebruik als een apart native document in dezelfde werkruimte geopend. Wisselen behoudt het document, de zoomstand, papierlay-out en sessiebewerkingen. Alleen de actieve, volledig geopende sessie mag selecties naar het gebouw doorgeven; oude worker-/document-/selectieberichten worden afgeschermd. Terugkeer activeert het bestaande document zonder herimport; bewerkingen en andere geopende tabs blijven behouden. Native tabkeuze volgt ook de tekenbladkeuze van de viewer. Een handmatig gesloten document wordt bij heropenen opnieuw uit de gecontroleerde bron ingelezen. Een nieuw project start een nieuwe werkruimte.

BDS-21 bevat circa 61 MB ongecomprimeerde IFCX-brondata. Deze bytes worden pas opgevraagd wanneer het blad wordt geopend. De native validatie, conversie en bron-/CAD-koppelingen komen uit één daadwerkelijke OCS-import; de eerdere aparte Explorer-controle vervalt. Een importbevestiging noemt zowel het werkelijk geopende document-ID als de exacte bronhash. Handmatig sluiten en heropenen levert een nieuwe bevestiging en koppeling op. Een ontbrekend of ongeldig importrapport kan geen andere actieve CAD-tab in de broncache vastleggen. Studio-opdrachten hebben een wachttijd van vier minuten. Geheugengebruik neemt toe per bezocht rijk blad; bewerkingen worden niet automatisch naar het projectpakket teruggeschreven.

De vijf bestaande lichte modeldoorsneden blijven beschikbaar. De viewer toont per bronblad zijn eigen vensteraantal, maten en modeldekking. De model-/begrotings-/plannings-/Pile Plan-identiteiten blijven ongewijzigd.

Een bekend authoringrestpunt betreft de losse `.report.json`-bestanden: herstelverwijzingen gebruiken nog de d1-namespace. De bronrapporten in de IFCX-documenten bevatten wel de juiste d8-/d9-paden; runtime-selecties gebruiken die losse rapportbestanden niet.

De PDF-bron kan afwijkende plotkleuren en ingekleurde isometrieën bevatten. De native CAD-weergave toont de beschikbare DWG-laagkleuren en draad-/vlakgeometrie; exacte PDF-rendergetrouwheid is niet aangetoond.

Historische controle vóór de laadoptimalisatie: 33 Rust-, 60 viewer- en 25 curatietests geslaagd. Alle vier rijke bladen zijn in de echte native viewer geopend; selectie in beide richtingen, behouden document-/papierlay-outs en ontbreken van applicatie-excepties/externe aanvragen zijn gecontroleerd. Eerste BDS-21-opening duurde in deze proef circa 4 minuten en 48 seconden, inclusief native controle en Studio-import. Bronmodel, hoeveelheden, begroting, planning en Pile Plan-invoer zijn byte voor byte ongewijzigd. Pakket: 26 documenten, 106.176 nodes, 423.146 relaties, nul loaderwaarschuwingen; 150.588.977 IFCX-bytes en een ZIP van 20.110.859 bytes.


De huidige laadroute gebruikt een releasebuild van OCS met lokaal vastgelegde bronpatches. Pakketcontroles blijven volledig: bronovereenstemming wordt tijdens het oorspronkelijke inlezen/componeren vastgelegd; alleen botsende nodepaden hoeven daarbij canonieke fingerprints te vergelijken. De bronworker houdt na de eenmalige overdracht geen tweede projectobject vast en levert tekenbestanden op verzoek. Een afgewezen nieuw pakket laat het vorige project en diens bronworker beschikbaar. De native runtime en bron-/buildregistratie staan in `viewer/vendor/ocs/manifest.json` en `native-source/build.json`.

Meetresultaten, native import-/selectieproeven en hun beperkingen staan in [de laadverificatie](efficient-loading-verification.json). De timings zijn lokale indicaties; de volledige geïntegreerde proef had een tragere pakketopening dan de afzonderlijke pakketmeting.

Direct openen vereist ook volledige brondekking van de samengestelde tekening. Nieuwe nodes binnen de tekennamespace of nieuwe CAD-nodes met dezelfde `openaec::drawingRef` maken de oude losse bron ongeschikt, ook wanneer geen bestaande node is gewijzigd. Andere modelgegevens en losse OpenAEC-annotaties blijven toegestaan. Zo kan native validatie van een oudere deelbron geen nieuw samengestelde CAD-inhoud verbergen.
