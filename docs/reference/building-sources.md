# Bronnen en curatie van het volledige gebouw

Het openbare voorbeeld is een experimentele OpenAEC-referentieschool, geïnspireerd op het Beatrixgebouw-dossier. Oorspronkelijke documenten worden niet opgenomen. De generator gebruikt de technische seeds `crates/ifcx-reference/data/building.json.gz` en `bp21.ifcx.gz`; de privébronstukken zijn daarvoor niet nodig.

## Gecureerde bronfeiten

- Architectonisch IFC2X3-model: 2.848 elementen, exclusief 321 openingen. Vier niveaus op 0 / 3,32 / 6,90 / 8,75 m. 2.746 bladobjecten met brongeometrie en 102 samenstellingen zonder dubbele eigen vorm. Geen onverklaarde geometrie-uitval.
- 762 typen, 69 materialen, materiaalopbouwen, geselecteerde technische Pset-velden en 63 systeemgroepen. Geen OwnerHistory, contacten, adresregister, oorspronkelijke GUID's of volledige vrije eigenschappensets.
- BP-21 en BP-22: 37 ruimteannotaties met nummer, naam, gebruik en oppervlakte. Geen IfcSpace in de IFC; exacte begrenzingen en ruimtevolumes zijn niet verzonnen.
- PP-21 en herkenbare IFC-families: 36 geplande en 35 bestaande palen. Bronclassificatie IfcSlab wordt expliciet naar IfcPile vertaald; oorspronkelijke klasse blijft behouden. Bestaande palen worden niet als nieuw werk begroot.
- Zes GEF-sonderingen: diepte, conusweerstand en plaatselijke wrijving volgens COLUMNINFO-hoeveelheidscodes. Ongeldige 9999-meetwaarden weggelaten. Geen XY aanwezig, dus geen fictieve koppeling naar de dichtstbijzijnde paal. Afwijkend bronmaaiveld +1,94 m van sondering 4 blijft behouden en vraagt controle.
- CB-21 §5.2 en Bijlage A: funderingsbalken 1,14,16,19, bronprofielen, veren, belastingen en geselecteerde uitvoer. Veertien paalcentra corresponderen in lokale XY-stelsels; bronlengten en IFC-vormlengten blijven afzonderlijk vastgelegd. Zie [constructieve bronuitvoer](structural-output.md). De oude entreegegevens zijn verwijderd uit het actuele pakket.

## Geometrie en eenheden

IfcOpenShell 0.9.0.post1 tesselleert bronvormen inclusief openingen met 2 mm mesherdeflectie en wereldcoördinaten. Millimeters worden meters; Z omhoog. Bronplaatsingen blijven inspectiegegevens; plaatsing is al in de mesh verwerkt. Er zijn 761.204 punten en 1.499.856 driehoeken.

Een volume wordt alleen gebruikt wanneer alle ongerichte meshranden tweemaal voorkomen: 2.736 vormen voldoen. Dit is een sluitingscontrole, geen volledige BRep-/zelfdoorsnijdings- of normatieve hoeveelhedenvalidatie. Tien overige vormen krijgen geen verzonnen volume. Installaties, deuren en ramen worden per stuk gemeten. Eenheden en methode staan bij iedere hoeveelheid. Samenstellingen tellen niet bovenop hun kinderen.

Paalpuntdiepten in NAP en IFC/GEF-hoogten worden niet zonder bewezen datumtransformatie gelijkgesteld.

## Lokale hercuratie

Installeer `tools/building_import/requirements.txt` in een afzonderlijke Python-omgeving en voer `curate.py <private-dossier-root> <output.json.gz>` uit. De dossiermap moet de oorspronkelijke BIM-/tekening-/sonderingmappen bevatten. Uitvoer gebruikt stabiele afgeleide identiteiten, gesorteerde JSON en gzip zonder variabele tijdstempel. Tessellatiebytes kunnen tussen platformen/OCC-versies verschillen; de ingecheckte seed is de reproduceerbare basis voor Rust-generatie.

`openings.py <building.json.gz> <map met ground.ifcx en first.ifcx> <opening-geometry.json>` meet daarna de maten van openingen en de draairichting van deuren uit die seed en de plattegronden. Wat niet eenduidig is, blijft weg.

`curate_properties` bevat de technische allowlist. Tests controleren identiteiten, privacyvelden, volumes, ruimte-extractie, sonderingkolommen en paalclassificatie. Audit van de seed vond geen e-mailadressen of lokale bestandspaden. Technische familie- en materiaalnamen blijven behouden. Het gzip-bestand is geen kopie van de oorspronkelijke IFC.

Kosten, werkdatums, aangenomen volumiek gewicht en afgeleide tekenbladen zijn aanvullende referentiegegevens; geen oorspronkelijke begroting, planning, constructieve goedkeuring of originele werktekening.

De beganegrondtekening bevat inmiddels het gecureerde oorspronkelijke BP-21-plattegrondvenster uit de DWG. Maatvoering, stramienen, teksten en symbolen zijn broninhoud; het volledige oorspronkelijke blad blijft privé. PP-21, CP-21 en BDS-21 bevatten daarnaast de volledige technische Model-space-inhoud en alle 21 bronvensters met eigen titelblokken; zie [verbonden tekenbladen](connected-drawings.md). De andere vijf bladen blijven afgeleide modeldoorsneden. Zie [broncuratie en koppelingen](ground-drawing.md).
