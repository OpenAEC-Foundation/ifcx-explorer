# Begane grond BP-21 en gekoppeld CAD-paneel

Dit document beschrijft de volledige broncuratie. De standaardviewer gebruikt nu [de compacte variant](connected-drawings.md); historische brontellingen en volledige metadata hieronder blijven via het archief beschikbaar.

De begane grond is een gecureerde IFCX-weergave van het oorspronkelijke BP-21-plattegrondvenster uit de bijbehorende DWG, revisie B van 21 februari 2024. De eerdere gegenereerde modeldoorsnede met buitenmaten is vervangen. Het oorspronkelijke PDF-/DWG-bestand, titelblok, contactgegevens, afzonderlijke isometrie en legenda-viewport zijn niet opgenomen. BG-01 is een eigen A0-papierlay-out met het oorspronkelijke plattegrondvenster op 1:50; het is geen kopie van het volledige oorspronkelijke blad.

## Broninhoud en identiteit

De curatie behoudt 18.065 CAD-bronentiteiten, inclusief afhankelijke blokdefinities. Daarin zitten alle 116 oorspronkelijke DIMENSION-objecten, 12 stramienassen, 398 MText-objecten, 331 arceringen, 526 blokinvoegingen en 587 splines. De native import levert 2.779 selectiekoppelingen: 2.778 objecten in Model en één papiervenster. Geometrie binnen herbruikbare blokdefinities wordt niet als een afzonderlijke fysieke plaatsing aan het gebouw gekoppeld.

De oorspronkelijke maatpunten, ongeronde meetwaarden, eventuele tekstoverschrijvingen, stijlen en beeldgeometrie blijven beschikbaar. De maat 6.600 mm tussen de oorspronkelijke ankers en de verwijzing naar stramienen A/B zijn regressiecontroles. Dit zijn bronmaten, geen opnieuw uit de getesselleerde IFC-mesh afgeleide uitvoeringsmaten. De viewer toont oorspronkelijke ruimteteksten op hun bronpositie; twintig ruimtegroepen verwijzen naar het ruimteregister. Ruimtegrenzen en -volumes zijn niet verzonnen.

1.172 tekenobjecten verwijzen via unieke gedeelde authoring-identiteiten naar 398 unieke fysieke bouwdelen. Dubbele/ambigue bronidentiteiten worden niet gebruikt. 33 maatobjecten verwijzen via exacte maatpunten naar stramienen; tien hebben een aantoonbare bouwdeelkoppeling via een uniek bronmaatpunt op een reeds door identiteit gekoppelde wandlijn. Deze tellingen zijn verschillende soorten koppelingen en mogen niet worden opgeteld als unieke bouwdelen. Overige objecten behouden een eigen selecteerbare IFCX-identiteit en expliciete bronstatus, zonder geraden koppeling naar het dichtstbijzijnde modelobject.

De CAD-geometrie blijft in oorspronkelijke DWG-millimeters en -oriëntatie. De registratie naar IFC-wereldmeters is `x = -DWG.y / 1000`, `y = DWG.x / 1000`. Zeventien onafhankelijk over het plan verspreide gedeelde panelen controleren deze registratie; de maximale residuafstand is circa 1,03 × 10⁻⁹ mm, ruim binnen de vereiste 0,01 mm. Dit bewijst de XY-registratie voor deze bronset, geen algemene plaatsingsgarantie voor andere revisies of alle individuele bouwdelen.

## Conversiegrenzen

OpenCADDocument is de primaire native converter. De 1.070 oorspronkelijke conversiemeldingen blijven in het bronrapport staan, waaronder niet meegenomen Revit-XDATA, inactieve tekstachtergronden en de aanvankelijk ontbrekende 587 splines en twee arceringen. Die geometrie is expliciet hersteld:

- De 587 broncurven behouden graad, knopen, controlepunten en gewichten als bronmetadata. De CAD-weergave gebruikt adaptief bemonsterde polylijnen met een koordcriterium van 0,05 mm. Dit is geen gecertificeerde maximale Hausdorff-afstand voor willekeurige splines.
- Twee arceringen gebruiken de gepinde alternatieve IFCCAD-converter met een expliciete aansluitmarge van 0,25 mm voor een brononderbreking van circa 0,12 mm. Dit is zichtbaar vastgelegd per object.
- Tekststijlen gebruiken expliciet Arial als weergavefont. De oorspronkelijke fontnamen blijven metadata; oorspronkelijke fontbestanden worden niet verspreid. Exacte oorspronkelijke typografie wordt niet gegarandeerd.

Een kleine compatibiliteitsregel in de projectlezer accepteert de gesloten native kleurvariant `Foreground` waar het gepinde IFCCAD-profiel nog uitsluitend een RGB-record beschrijft. Andere of gemengde kleurvarianten worden afgewezen. De gepubliceerde schemabytes blijven ongewijzigd. Dit is geen claim van volledige IFC5- of toekomstige IFCCAD-conformiteit.

## Open CAD Studio

Het paneel vraagt de gecontroleerde bytes van `drawings/ground.ifcx` pas bij het openen op uit de blijvende bronworker. De pakketlezer heeft de checksum en exacte overeenstemming met de uiteindelijke projectcompositie al gecontroleerd. OCS leest, valideert en importeert de tekening één keer. Het paneel gebruikt uitsluitend de `actualStudioIfcxImport`-koppelingen uit die daadwerkelijke import, gebonden aan de bron-SHA-256 en het geopende native document-ID. Het huidige pakket bevat geen oude DXF-previewcache en er is geen automatische DXF-terugval.

De host controleert de gegevens die hij zelf verwerkt. Rijke CAD-geometrie, waaronder lokale maatbeeldcoördinaten, bloktransformaties en boogarceringen, wordt door de gepinde native reader binnen OCS gecontroleerd. De afzonderlijke Explorer Document-worker wordt niet door het tekenpaneel gestart. De standaardset bevat uitsluitend de zes native OCS-bronbladen; de oude lichte contourvoorbeelden zijn verwijderd. Een integratietest opent het volledige ZIP-pakket via WASM en de hostcontrole.

Een zelfstandig tekenbestand is alleen beschikbaar wanneer zijn nodes overeenkomen met het samengestelde project. Het vaste `bp21-bindings.json` bewaart de beoordeelde tekeningseedhash en 398 model-fingerprints. Genereren weigert een gewijzigde tekeningseed, een gewijzigd/ontbrekend gekoppeld bouwdeel of een nieuwe onbeoordeelde koppeling met `BP21_MODEL_REVISION`. Het uitgangspunt wordt dus niet automatisch naar de nieuwste invoer verschoven. Na expliciete bron-/modelhercontrole kan een nieuwe beoordeelde set worden vastgelegd. Modelkoppelingen bewaren daarnaast fingerprints via kleine gedeelde bindingnodes. Een gewijzigd bouwdeel maakt de binding en gekoppelde CAD-objecten `STALE_DERIVATION`; openen vraagt dan om hercontrole/regeneratie. Dit herberekent oorspronkelijke bronmaten niet automatisch.

Studio start lokaal bij het eerste openen van het tekenpaneel. De iframe- en documentsessie blijven bestaan tijdens selectie- en domeinwissels. Modelselectie selecteert een gekoppelde CAD-plaatsing; een bekende enkelvoudige CAD-selectie selecteert het tekenobject en, waar aantoonbaar gekoppeld, het bouwdeel. Ruimte 0.03 selecteert haar eigen brontekst. Onbekende, meervoudige en verkeerde document-/lay-outselecties vervangen de modelselectie niet. De gekozen BG-01-papierlay-out blijft behouden bij terugkeer. CAD-bewerkingen blijven in de sessie en herschrijven het projectpakket niet.

De native route kwalificeert de import en selectiemapping. Algemene rendergetrouwheid en migratiegrenzen blijven door de Document-API als `unassessed` aangegeven. Het volledige oorspronkelijke blad is geen pixelvergelijkingsreferentie voor de eigen BG-01-papieropmaak.

## Reproductie en herkomst

De openbare generator gebruikt de deterministische technische seed `crates/ifcx-reference/data/bp21.ifcx.gz`; privébronnen zijn voor genereren, bouwen en testen niet nodig. De privé-hercuratiestappen staan in `tools/drawing_import/README.md`. Het bronrapport bewaart de SHA-256 van de DWG en de gebruikte venstergrenzen, niet het oorspronkelijke bestand.

- Open CAD Studio: bronverklaarde commit `aedf475c97463213bd654ae96da8454eb0d7aac9`, GPL-3.0, runtime 2026.43.
- Explorer Document-WASM: bestaande lokale build vanuit IFCCAD `f80d7bd84389b9dff5c01befa3e4bccc87f10ee8`, OpenCADDocument `8e2d60952880066365caba6597762f89999400dd`, codec `68530d95` en native core `14e6562`. Routesource en typed-API-patch staan onder `viewer/vendor/ocs/document-source`.
- De authoringhelper gebruikt dezelfde OpenCADDocument-bron en typed-API-patch onder `vendor/opencaddocument`. De aparte Cargo-lockfile pint zijn afhankelijkheden.
- DWG-inspectie en de aanvullende arceringsconverter gebruiken IFCCAD `2c7a4569804bff090b6cb1d894281bbe3f0b143c` en codec `bd10efc2c54dfe1e6288c5f10486dce9be0d7f32`, met de gedocumenteerde polylinebreedtepatch. De drie iframe-/selectiebridgemodules blijven op deze IFCCAD-pin.

De bestaande prebuilt Studio-/Document-runtime is hergebruikt; dit is geen onafhankelijk herbouwde upstreamrelease. `viewer/vendor/ocs/manifest.json` bewaart bronverklaringen en hashes. `prepare.mjs` controleert en pakt de lokaal gebundelde bestanden uit. Tijdens gebruik is geen externe CAD-dienst nodig. De host volgt OpenAEC Blueprint; het tekenprogramma behoudt zijn Studio-interface.

## Verificatie

De volledige Rust-workspace slaagt na de reviewfix met 46 controles inclusief één doctest. Acht Python-curatiecontroles toetsen vensterselectie, blokafhankelijkheden, ambigue identiteiten, registratie, exacte bronmaatpunten, tekst, curveprojectie en het verbod op fysieke identiteiten binnen herbruikbare definities. Alle 47 viewertests, typecontrole, assetcontrole en productiebouw slagen. De pakkettest controleert de echte BP-21-inhoud en de nieuwe integratietest voorkomt de gemelde fout op `openaec::annotation.unit`.

De echte Studio-browserproef controleert `ground.ifcx`, beide selectierichtingen, ruimte 0.03, behoud van documentsessie en BG-01, nul ontbrekende fonts, nul applicatie-excepties en nul externe aanvragen. Model- en papierweergave zijn visueel bekeken. Dit bewijst geen uitvoeringsgeschiktheid of uitputtende rendergetrouwheid.

Actuele pakketcontrole: 23 documenten, 29.636 nodes, 111.880 relaties en nul loaderwaarschuwingen; ZIP 14.265.573 bytes. De toename komt vooral van oorspronkelijke CAD-blokken en maatbeeldgeometrie. De Vite-melding over één grote JavaScriptchunk blijft niet-blokkerend.


Eén onafhankelijke read-only review vond één Important-punt: genereren kon de oude tekening opnieuw als actueel merken bij gewijzigd model met dezelfde IDs. Een falende regressie bevestigde dit; de vaste beoordeelde bindingbaseline voorkomt dit nu. Een tweede controle vergelijkt ongewijzigde regeneratie met het gepubliceerde tekenbestand, byte voor byte.

Bekend klein authoringrestpunt: de DWG-SHA en revisie in de assembler zijn voor deze bronset vastgelegd en worden niet opnieuw uit het oorspronkelijke bestand berekend. Bij hercuratie van andere bronbestanden moeten deze herkomstgegevens expliciet worden gecontroleerd en bijgewerkt; de huidige bronchecksum is afzonderlijk tegen de oorspronkelijke DWG gecontroleerd. Exacte oorspronkelijke typografie, gecertificeerde spline-/arceringsfoutgrenzen, onafhankelijke herbouw van de opaque prebuilt runtime en volledige PDF-bladgetrouwheid vallen buiten de aangetoonde dekking.


## Compacte standaardvariant

De standaard-ZIP gebruikt sinds de compacte demonstratieset een geselecteerde BP-21-seed, met alle 116 oorspronkelijke lineaire maten, de 12 stramienassen, 20 gekoppelde ruimten en 398 gekoppelde bouwdelen behouden. Eén identieke tekst is verwijderd en vijf losse teksten zijn verplaatst. Volledige curveparameters en uitgebreide bronrapporten blijven in het ongewijzigde grote bronarchief; de zichtbare brongeometrie en maatwaarden blijven gelijk. De historische tellingen hierboven beschrijven de volledige uitwerking. Zie [de compacte set](connected-drawings.md) voor actuele omvang, wijzigingen en de nieuwe verdiepings-/dakbladen.
