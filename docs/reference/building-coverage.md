# Volledig referentiegebouw · dekking

De eerste volledige gebouwfase gebruikt alle 2.848 beschikbare fysieke bronobjecten uit het IFC2X3-model: 2.746 vormen en 102 samenstellingen. Er zijn vier bronniveaus, 762 typen, 69 materialen, 53 laagopbouwen, 321 openingen, 63 systeemgroepen en 37 ruimteannotaties uit tekeningen. De gekozen IFCX-alpha-envelop en gepinde IFC/USD-schema's blijven het uitgangspunt; dit is geen automatische volledige IFC4-naar-IFC5-conversie.

Het project bevat 23 IFCX-documenten; de actuele node-/relatieaantallen staan bij [de BP-21-verificatie](ground-drawing.md). De ZIP van 14.265.573 bytes bevat een manifest en IFCX-documenten. Het entrypoint importeert de domeinen; documenten worden samen binnen het project gecomposeerd. Domeinbestanden zijn niet allemaal zelfstandig gesloten subprojecten. De oorspronkelijke IFC, PDF, DWG en GEF worden niet verspreid.

| Applicatieambitie | Concrete referentie-inhoud | Huidige grens |
|---|---|---|
| Open BIM Studio | Volledige bronvormen, wereldplaatsing, klassen, typen, materiaalopbouwen, geselecteerde Psets, openingen en samenstellingen | Meshweergave; geen volledige parametrische BRep-/bewerkgeschiedenis of algemene IFCX-compositie |
| Open CAD Studio | BP-21 als native IFCX met 116 bronmaten, 12 stramienen, teksten, symbolen en arceringen; 1.172 CAD-objecten naar 398 bouwdelen. Vijf aanvullende lichte modeldoorsneden | Eigen A0-opmaak, fontsubstitutie en expliciete conversiegrenzen; geen oorspronkelijk titelblok of volledig dossier |
| Open Planner Studio | 22 illustratieve activiteiten per niveau/categorie met gedeelde objectkoppelingen en datumafhankelijkheden | Geen oorspronkelijke aannemersplanning, resources, werkelijke voortgang of actieve planner |
| Open Calc Studio | 2.746 hoeveelheden, 2.703 fictief geprijsde posten met eenheden en invoerfingerprints | Geen echte projectbegroting, normatieve meetstaat of volledige bouwkostenraming |
| Open Structural Calculations Studio | 27 illustratieve eigengewichtformules plus twee geregistreerde broncontroles en drie raamwerkresultaten | Aangenomen volumiek gewicht; geen nieuwe normtoets of constructieve goedkeuring |
| Open FEM Studio | Entree-dossier met vijf knopen, drie staven, twee profielen en elf belastingen | Geen solver; koppeling naar IFC op profiel/locatie vraagt review wegens afwijkende geometrie |
| Open Pile Plan Studio | 36 geplande en 35 bestaande bronpalen met classificatiemapping; zes echte numerieke sonderingsprofielen | Geen fictieve CPT-geolocatie, draagkrachtberekening, kalendering of bewezen NAP/IFC-registratie |

Dit zijn gegevenscontracten en viewerprojecties voor de applicaties, geen reeds gebouwde koppelingen in al die applicaties. Identiteiten en getypeerde verwijzingen maken de gewenste aansluiting concreet en bespreekbaar.

## Herkomst en aannames

Ieder fysiek object verwijst naar het bronregister. Klasseherinterpretatie is zichtbaar: bron-IfcSlab-funderingspalen worden IfcPile, WallStandardCase wordt Wall en oudere Door/WindowStyle-typen worden Type. Niet alle mogelijke toekomstige IFC5-betekenissen zijn hiermee vastgelegd.

Hoeveelheden komen van fysieke bladen. Gesloten meshes leveren volume; installaties, deuren, ramen en niet gesloten vormen worden geteld. Samenstellingen worden niet dubbel begroot, bekende bestaande delen krijgen geen nieuwbouwpost. Onbekende bouwfasen blijven `unspecified`; hun opname in voorbeeldwerkpakketten is een benoemde aanname. Het demonstratietotaal van € 397.443,12 heeft geen betekenis als kostenraming van het echte gebouw.

Ruimteoppervlakten zijn bronannotaties; er zijn geen verzonnen ruimtevolumes of exacte contouren. De GEF-bronhoogte +1,94 m van sondering 4 blijft als afwijking zichtbaar. Bronpaalpuntdiepten in NAP worden niet gelijkgesteld aan IFC-modelhoogten zonder bevestigde datumtransformatie.

De bronberekening is een tweedimensionale idealisatie. De volledige IFC bevat drie herkenbare fysieke entreeonderdelen met afwijkende lengten/richtingen. `sourceCheck` en `openaec::assessment` leggen de onzekerheid vast; de bron-UC bewijst geen normconformiteit van het gebouwmodel. De bronberekening is opgenomen in het gebouw; de losse entreecasus wordt niet meer als voorbeeld aangeboden.

## Volgende inhoudelijke uitbreidingen

Parametrische bronrepresentaties, echte ruimtebegrenzingen, aanvullende tekenbladen en detailopmaak, rijkere calculatiestructuren, resourceplanning en herberekenbare norm-/FEM-invoer kunnen op dezelfde identiteiten aansluiten. Ontbrekende bronfeiten moeten daarvoor worden aangevuld of als expliciete ontwerpvariant worden gemodelleerd. Een volgende editie kan ook een afzonderlijk IFCCAD-profiel met bredere tekeninhoud toevoegen.
