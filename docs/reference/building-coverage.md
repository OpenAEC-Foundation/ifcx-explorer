# Volledig referentiegebouw · dekking

De eerste volledige gebouwfase gebruikt alle 2.848 beschikbare fysieke bronobjecten uit het IFC2X3-model: 2.746 vormen en 102 samenstellingen. Er zijn vier bronniveaus, 762 typen, 69 materialen, 53 laagopbouwen, 321 openingen, 63 systeemgroepen en 37 ruimteannotaties uit tekeningen. De gekozen IFCX-alpha-envelop en gepinde IFC/USD-schema's blijven het uitgangspunt; dit is geen automatische volledige IFC4-naar-IFC5-conversie.

Het project bevat 23 IFCX-documenten; de actuele node-/relatieaantallen staan bij [de BP-21-verificatie](ground-drawing.md). De ZIP van 16.905.944 bytes bevat een manifest en IFCX-documenten. Het entrypoint importeert de domeinen; documenten worden samen binnen het project gecomposeerd. Domeinbestanden zijn niet allemaal zelfstandig gesloten subprojecten. De oorspronkelijke IFC, PDF, DWG en GEF worden niet verspreid.

| Applicatieambitie | Concrete referentie-inhoud | Huidige grens |
|---|---|---|
| Open BIM Studio | Volledige bronvormen, wereldplaatsing, klassen, typen, materiaalopbouwen, geselecteerde Psets, openingen en samenstellingen | Meshweergave; geen volledige parametrische BRep-/bewerkgeschiedenis of algemene IFCX-compositie |
| Open CAD Studio | BP-21 als native IFCX met 116 bronmaten, 12 stramienen, teksten, symbolen en arceringen; 1.172 CAD-objecten naar 398 bouwdelen. Vijf aanvullende lichte modeldoorsneden | Eigen A0-opmaak, fontsubstitutie en expliciete conversiegrenzen; geen oorspronkelijk titelblok of volledig dossier |
| Open Planner Studio | 22 illustratieve activiteiten per niveau/categorie met gedeelde objectkoppelingen en datumafhankelijkheden | Geen oorspronkelijke aannemersplanning, resources, werkelijke voortgang of actieve planner |
| Open Calc Studio | 2.746 hoeveelheden, 2.703 fictief geprijsde posten met eenheden en invoerfingerprints | Geen echte projectbegroting, normatieve meetstaat of volledige bouwkostenraming |
| Open Structural Calculations Studio | 27 illustratieve eigengewichtformules plus bronuitvoer voor vier funderingsbalken met 45 buigontwerprijen | Aangenomen volumiek gewicht; geen nieuwe normtoets of constructieve goedkeuring |
| Open FEM Studio | Vier funderingsbalken: 27 bronknooppunten, 14 paalveren, volledige en gesegmenteerde lijnlasten en geselecteerde bronuitvoer | Geen solver; lokale paalovereenkomsten en verschillen tussen bronlengten en fysieke vormlengten blijven expliciet |
| Open Pile Plan Studio | 36 geplande en 35 bestaande bronpalen met classificatiemapping; zes echte numerieke sonderingsprofielen | Geen fictieve CPT-geolocatie, draagkrachtberekening, kalendering of bewezen NAP/IFC-registratie |

Dit zijn gegevenscontracten en viewerprojecties voor de applicaties, geen reeds gebouwde koppelingen in al die applicaties. Identiteiten en getypeerde verwijzingen maken de gewenste aansluiting concreet en bespreekbaar.

## Bouwdeelgegevens in het IFCX-pakket

De IFC-klasse staat in `bsi::ifc::class`. `openaec::provenance` bewaart de oorspronkelijke IFC-klasse en de herkomst van de zichtbare vorm. De referentieschool gebruikt `openaec::reference::elementRole`, `openaec::reference::category` en `openaec::reference::phase` voor de rol, weergavecategorie en bouwfase in het voorbeeld.

De verdieping volgt uit `children` van de bouwlaag. `openaec::elementType` en `openaec::materialLayerSet` verwijzen naar het type en de geordende lagen. `openaec::assignedMaterials` legt materiaaltoewijzingen vast die niet identiek zijn aan de laagopbouw. De bestaande `quantifies`- en `costs`-relaties leggen vast welke bouwdelen zijn meegenomen in de meetstaat en begroting.

Eerdere pakketten met de gegroepeerde bouwdeelgegevens onder `openaec::element` blijven leesbaar.

## Herkomst en aannames

Ieder fysiek object verwijst naar het bronregister. Klasseherinterpretatie is zichtbaar: bron-IfcSlab-funderingspalen worden IfcPile, WallStandardCase wordt Wall en oudere Door/WindowStyle-typen worden Type. Niet alle mogelijke toekomstige IFC5-betekenissen zijn hiermee vastgelegd.

Hoeveelheden komen van fysieke bladen. Gesloten meshes leveren volume; installaties, deuren, ramen en niet gesloten vormen worden geteld. Samenstellingen worden niet dubbel begroot, bekende bestaande delen krijgen geen nieuwbouwpost. Onbekende bouwfasen blijven `unspecified`; hun opname in voorbeeldwerkpakketten is een benoemde aanname. Het demonstratietotaal van € 397.443,12 heeft geen betekenis als kostenraming van het echte gebouw.

Ruimteoppervlakten zijn bronannotaties; er zijn geen verzonnen ruimtevolumes of exacte contouren. De GEF-bronhoogte +1,94 m van sondering 4 blijft als afwijking zichtbaar. Bronpaalpuntdiepten in NAP worden niet gelijkgesteld aan IFC-modelhoogten zonder bevestigde datumtransformatie.

De oude entreeberekening is uit het actuele pakket verwijderd. [Funderingsbalk 1](structural-output.md) toont gecureerde bronuitvoer uit het gekoppelde funderingsmodel, met bewezen lokale paalposities en een expliciet lengteverschil. Deelresultaten vormen geen volledige normtoets of goedkeuring van de IFC-geometrie.

## Volgende inhoudelijke uitbreidingen

Parametrische bronrepresentaties, echte ruimtebegrenzingen, aanvullende tekenbladen en detailopmaak, rijkere calculatiestructuren, resourceplanning en herberekenbare norm-/FEM-invoer kunnen op dezelfde identiteiten aansluiten. Ontbrekende bronfeiten moeten daarvoor worden aangevuld of als expliciete ontwerpvariant worden gemodelleerd. Een volgende editie kan ook een afzonderlijk IFCCAD-profiel met bredere tekeninhoud toevoegen.
