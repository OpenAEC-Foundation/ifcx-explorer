# Compacte verbonden tekenbladen

De standaardviewer en `examples/reference-school.ifcx.zip` gebruiken een compacte demonstratieset. De gebouwlijnen en oorspronkelijke bronmaten blijven behouden voor de gekozen 2D-vensters. Isometrieën, aparte renvooien en losse constructiedetails zijn buiten de selectie gehouden. Teksten en maatobjecten blijven native CAD-objecten boven op dezelfde gebouwidentiteiten.

| Blad | IFCX-root / bestand | Gekozen bronvensters | Lineaire maten | Hoekmaten | Gekoppelde bouwdelen |
|---|---|---|---:|---:|---:|
| BP-21 · Begane grond | `/cad/d1` · `ground.ifcx` | 2 | 116 | 0 | 398 |
| BP-22 · Eerste verdieping | `/cad/d2` · `first.ifcx` | 2 | 113 | 0 | 375 |
| BP-23 · Dak | `/cad/d3` · `roof.ifcx` | 2 | 17 | 0 | 39 |
| PP-21 · Palenplan | `/cad/d7` · `pp21.ifcx` | 3 | 44 | 0 | 75 |
| CP-21 · Constructieve plattegronden | `/cad/d8` · `cp21.ifcx` | 4, 5, 6, 7 | 229 | 2 | 189 |
| BDS-21 · Doorsneden A–B–C | `/cad/d9` · `bds21.ifcx` | 2, 3, 5 | 76 | 1 | 669 |

De eerste verdieping en het dak vervangen de eerdere lichte snijcontourbladen op dezelfde bestaande teken-ID's. De oude contourbladen Bovenste dakniveau, Doorsnede X en Doorsnede Y zijn uit de standaardset verwijderd. Alleen de zes bronbladen met native OCS-integratie blijven over. De bronbladen krijgen een eigen compacte A0-opmaak; oorspronkelijke plotschalen worden behouden waar ze passen, anders wordt de papierschaal aangepast. Model-space-lijnen en bronmaatwaarden veranderen daarbij niet. Broncoördinaten bewijzen geen registratie met de wereldcoördinaten van het gebouw.

## Volledige variant bewaren

Het volledige pakket vóór deze vereenvoudiging is exact opgeslagen in [het bronarchief](../../examples/archives/full-source-drawings/reference-school.ifcx.zip), met [een hash-/herkomstregister](../../examples/archives/full-source-drawings/manifest.json). De oorspronkelijke grote BP-21/PP-21/CP-21/BDS-21-seeds blijven eveneens ongewijzigd in `crates/ifcx-reference/data/`. Het nog niet gepubliceerde volledige BP-22-bronblad is als gecureerde seed afzonderlijk bewaard; het bestaande BP-22-werk blijft intact. Voor BP-23 bevat het archief de nieuw gecureerde hoofdplattegrond, geen kopie van de gehele DWG.

De oude ZIP is 20.110.859 bytes, SHA-256 `a41db56ce003c1fa13335e38c8cf31353abca2eed81f7123fcf9a31ca24ff406`. Het archief wordt niet aan de standaard-ZIP of browserbestanden toegevoegd. Originele private PDF/DWG/IFC-stukken blijven buiten de repository. De oude ZIP kan nog via Pakket openen worden bekeken.

## Bronselectie en modelkoppelingen

`tools/drawing_import/compact.py` selecteert originele vensters, behoudt hun geometrie en maatdefinities, en bewaart alle benodigde blokken, stijlen en maatbeelden. Ongebruikte afhankelijkheden verdwijnen. Herhaalde auditmetadata en uitgebreide curveparameters zijn terug te vinden in de volledige bronvariant; de zichtbare geometrie wordt niet opnieuw vereenvoudigd. De profielen, compacte seeds, vastgelegde model-/ruimtebaselines en wijzigingsrapporten staan in `crates/ifcx-reference/data/demo/`.

Alleen aantoonbare gedeelde authoring-identiteiten geven een fysieke modelkoppeling. Herbruikbare blokdefinities krijgen geen eigen fysieke identiteit. Ruimtelabels verwijzen naar 20 bestaande beganegrondruimten en 17 bestaande verdiepingsruimten; er worden geen nieuwe ruimtebegrenzingen verzonnen. Gewone regeneratie weigert gewijzigde seeds en gewijzigde of ontbrekende gekoppelde gebouw- of ruimtenodes. De afzonderlijke `review_source_drawings`-authoringstap bewaart baselines met create-new en overschrijft bestaande beoordelingen niet.

PP-21 behoudt de gecontroleerde kracht-/nummerlabels van de 36 nieuwe palen en de status van 35 bestaande palen. De fictieve draagkrachtwaarden van de Pile Plan-demonstratie en de indicatieve CPT-registratie blijven expliciet testgegevens. Model, materiaal-/ruimteregister, hoeveelheden, begroting, planning en Pile Plan-invoer zijn byte voor byte gelijk aan het archief.

## Vanuit een bouwdeel naar het gekoppelde gegeven

**Tekening** in de selectie-inspecteur groepeert CAD-objecten per tekenblad. Bij meerdere bladen klap je de rij open en kies je het gewenste blad; bij één blad opent de knop het direct. Ook **Bladen bij selectie** in het tekenpaneel biedt deze keuze. De native import van het gekozen document bepaalt de selecteerbare objecten. De viewer markeert de gekoppelde geometrie samen in één CAD-ruimte en zoomt bij een expliciete bladkoppeling naar die selectie. Klikken op een afzonderlijk CAD-object behoudt de precieze selectie en de bestaande koppeling naar het gebouw.

Een gewone hertekening van de viewer of terugkeer naar een geopend CAD-document forceert geen nieuwe zoom. De geladen Studio en geopende documenten blijven behouden. Een ontbrekende selecteerbare native koppeling geeft een melding.

**Hoeveelheid** en **Kostenpost** openen de begrotingspagina waarop de bijbehorende regel staat, brengen die in beeld en geven de hoeveelheidscel respectievelijk kostenregel focus. Het fysieke bouwdeel blijft geselecteerd. Een hoeveelheid zonder kostenpost voor dat bouwdeel blijft afzonderlijk zichtbaar; een post voor een ander bouwdeel verbergt die hoeveelheid niet. De tarieven en totalen veranderen niet door deze navigatie.

De [selectieverificatie](linked-selection-verification.json) registreert de native controle van dezelfde paal op PP-21 en CP-21, de begrotingsnavigatie en de drie Studio-overdrachten.

## Tekstopschoning en CAD-bewerkingen

De selectie verwijdert 27 identieke, samenvallende teksten met gelijke opmaak en koppelingen. Twaalf losse annotaties zijn beperkt verplaatst om tekstbotsingen te vermijden; inhoud en modelverwijzing blijven gelijk. Verschillende gekoppelde nummers worden behouden. Zichtbare teksten in geneste blokken en maatbeelden tellen mee als obstakels; deze gedeelde definities worden niet voor één tekstverplaatsing aangepast. Alle verwijderingen/verplaatsingen staan met bronpad, oorspronkelijke plaatsing en reden in de rapporten. `demoEdit` markeert verplaatste annotaties in IFCX.

De automatische tekstkaders zijn een conservatieve schatting; lettervormen en regelafbreking kunnen per native font verschillen. Een geometrische overlapcontrole is geen garantie op perfecte typografie. Beoordeel de native weergave op bruikbare zoom, vooral bij samengestelde maatbeelden en kleine symbolen.

Teksten en maatlabels kunnen in Open CAD Studio worden bewerkt terwijl dezelfde CAD-/gebouwkoppelingen actief blijven. Een aangepaste maattekst verandert geen bronmaat of gebouwfeit. Bewerkingen leven in de Studio-sessie en worden niet automatisch teruggeschreven naar de IFCX-ZIP.

## Native route en conversiegrenzen

De zes bronbladen openen rechtstreeks als IFCX in één blijvende Open CAD Studio-werkruimte. Tekenbytes worden pas bij eerste gebruik opgehaald. De echte native import levert strikte validatie, bronhash, document-ID en source-path/handle/layout-koppelingen; een aparte Explorer-proefimport is niet nodig. Wisselen behoudt geopende documenten en bewerkingen; handmatig sluiten/heropenen vereist nieuwe native koppelingen. Een afgewezen project laat het vorige project bruikbaar. Een complete samengestelde tekening is nodig voor direct openen; oude bronbytes mogen nieuwe CAD-nodes uit overlays niet verbergen.

Bemonsterde broncurven behouden de al vastgelegde geometrie met het eerdere koordcriterium van 0,05 mm; dit is geen gecertificeerde maximale afwijking. Het dakplan vereiste expliciet herstel van twee splines. Native hoekmaten kunnen als oorspronkelijk maatbeeld met echte bronparameters voorkomen; parametrisch bewerken daarvan is niet overal beschikbaar. Arial vervangt oorspronkelijke fonts; originele fontmetadata en conversiemeldingen zijn in de volledige bronvariant bewaard. Exacte PDF-plotkleuren of typografie zijn niet gegarandeerd.

## Omvang en controle

De compacte standaardset bevat 23 documenten, 85.517 nodes, 335.144 relaties, 2.848 bouwdelen, 37 ruimten en zes bladen, zonder loaderwaarschuwingen. De IFCX-bestanden samen zijn 110.401.949 bytes; de ZIP is 16.902.034 bytes. Het bewaarde volle voorbeeld had 150.588.977 IFCX-bytes en een ZIP van 20.110.859 bytes. De set bevat nu zes uitgewerkte bronbladen tegenover vier in de vorige standaardset.

De eerdere [laadverificatie](efficient-loading-verification.json) betreft het volledige pakket vóór deze inhoudelijke vereenvoudiging. De compacte profielcontroles en native browserproeven staan in [de compacte verificatie](compact-drawings-verification.json).

De selectie gebruikt expliciete grenzen voor bekende geometriesoorten, inclusief gebogen polylijnen en polylijn-arceringsgrenzen. Onbekende geometrie of arceringsvarianten blokkeren authoring in plaats van stilzwijgend zichtbare lijnen weg te laten. Na deze reviewcorrectie worden alle zes compacte seeds byte voor byte gereproduceerd.
