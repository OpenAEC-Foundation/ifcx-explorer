# Constructieve bronuitvoer · Beatrix

## Inventarisatie

De private bronstukken CB-21, Bijlage A en CP-21 zijn onderzocht; geen oorspronkelijke PDF, DWG of programma-uitvoer wordt verspreid. Alleen gecureerde technische feiten worden opgenomen.

| Onderdeel | Beschikbare inhoud | Besluit voor deze uitwerking |
|---|---|---|
| Fundering | Gewichtsberekening, 65 rekenknopen, 25 staven, profielgegevens, veren, G/Q, combinaties, resultaten en wapening van 19 balkgroepen | Balken 1, 14, 16 en 19 uitgewerkt; overige balken geïnventariseerd, nog niet overgenomen |
| Lateien | CB-21 §5.3: vijf belasting-/leverancierskeuzes; CP-21 labels | Kandidaten voor vervolg; individuele IFC-koppelingen nog controleren |
| CLT | CB-21 §5.5: branduitgangspunten en resterende dikten; CP-21 vloeren/wanden | Geen volledige prefab detailberekening in de onderzochte hoofdrapporten; nog geen resultaatkoppeling |
| Vloeren | Belastingsuitgangspunten en tekeningsinformatie | Hoofdrapport noemt aanvullende systeemvloerberekeningen door derden; geen uitgewerkte toets opgenomen |
| Oud entreevoorbeeld | Eerdere transcriptie §5.4 met onzekere geometriekoppelingen | Verwijderd uit het huidige gebouwpakket, inclusief staven, belastingen, controles en resultaten |

## Eerste onderdeel: balk 1

Funderingsbalk 1 / staaf 1, C20/25 400 × 600 mm. Bronprogramma XFEM4U 2024.3.02, berekening 5.2, 29 november 2023. CB-21 §5.2; Bijlage A PDF-pagina's 6-10,12,15-17,20-21,24-25,29,33-35; CP-21 funderingsplattegrond, 13 december 2023.

- IFC-balk: `/elements/af985e46c47254ef82e212d9aaf52181`.
- Rekenstaaf: `/analysis/foundation-b1`; rapport: `/structural/foundation-b1`.
- Bronlengte 8510 mm; fysieke meshbegrenzing 9010 mm. De fysieke vorm blijft ongewijzigd.
- Bronsteunpunten op 600/4200/7800 mm zijn veren van 50000 kN/m.
- Lokale XY-overeenkomst: Xmodel = 0,670 + Xbron/1000; Ymodel = -41,230 + Ybron/1000. Alle drie paalcentra sluiten exact aan. Geen algemene modelregistratie of NAP-transformatie aangenomen.
- Palen: `/elements/94c7bafa344655c2af388723537f0d93`, `/elements/92d7994dc7f654e4b2b392fedd3d30e6`, `/elements/f34db552f3d95cc1b354c204351c4459`.
- Profiel/positie zijn consistent met de CP-21-funderingsplattegrond; reken- en tekeningversie verschillen. Geen automatische goedkeuring van hun volledige onderlinge consistentie.

## Vastgelegde uitvoer

Drie lijnlasten: eigengewicht -5,886 kN/m, overige permanent -41,5 kN/m, veranderlijk -25,1 kN/m. UGT-combinaties 1 en 2; BGT-combinatie 4 voor de geselecteerde knoopverplaatsingen. Acht bronrecords van Vz/Mx/My, zes paalreacties, vijf verticale verplaatsingen en vijf buigontwerprijen met MEd/MRd/As en wapening. Tekeningsactie gebruikt de bestaande geverifieerde CP-21-objectkoppeling.

De paalreacties horen bij het hele gekoppelde funderingsmodel, niet bij een losse herberekening van balk 1. Ze vervangen de PP-21-belastingen niet. Omhullende rijen hebben verschillende broncombinaties en worden niet verbonden tot een verzonnen momentlijn. Ontwerprijen op p.33 zijn verschoven/afgeronde buigontwerpwaarden en verschillen daarom soms van de staafkrachtselectie op p.21.

Pagina 34 vraagt 58 mm² extra langswapening voor wringing, verdeeld langs de omtrek (opmerking 6). De tekstextractie plakt `58` en voetnoot `6)` aaneen; de gerenderde brontabel is visueel gecontroleerd. Scheurbeheersing en dwarskracht-/wringtoetsen zijn niet volledig getranscribeerd. Geen algemene voldoet-status, nieuwe normtoets of herberekening.

## IFCX en bediening

Experimenteel `openaec::structuralReport` bewaart de uitvoer met expliciete bron-, bouwdeel-, rekenstaaf-, paal- en tekeningsverwijzingen. `reports` koppelt hetzelfde rapport aan balk en drie palen. Invoerfingerprints bewaken de geregistreerde geometriekoppeling; ze bewijzen geen rekenkundige geldigheid.

Eén tabblad Berekeningen toont de alleen-lezen uitvoerweergave, met NL/EN, Blueprint-thema's, selecteerbare balk/palen en CP-21-navigatie. Een niet-gekoppeld bouwdeel krijgt geen rapport toegeschreven; de interface biedt een expliciete keuze om balk 1 te bekijken. De Explorer bevat geen nieuwe solver of editor. Structural Calculation Studio en FEM Studio worden niet meegeleverd.

Historische codec-testfixtures en het eerder bewaarde volledige tekenarchief blijven reproductiemateriaal; zij zijn geen aangeboden actuele entreecasus. Alle 2848 echte gebouwobjecten, zes tekenbladen en overige domeinen blijven behouden.

## Verificatie

De [browsercontrole](structural-output-verification.json) gebruikt het echte voorbereide voorbeeld, model-/paalselectie en een bevestigde native CP-21-import in OCS. Herhalen met `node integrations/verify-structural-output.mjs`; dezelfde `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER`, `IFCX_VIEWER_URL` en `STUDIO_TEST_OUTPUT` als de andere integratiecontroles.

De ondersteunde rapportweergave is een beperkt bronuitvoerprofiel: gelijkmatige neerwaartse lijnlasten over benoemde trajecten, paalveren, bron-UGT-combinaties 1/2 en benoemde BGT-combinaties. Afwijkende invoervormen worden afgewezen. De viewer controleert ook de lokale paalcoördinaten, rekenstaafrelatie, vormlengte en werkelijke tekeningskoppelingen voordat het rapport wordt getoond.

## Uitbreiding: vier gekoppelde funderingsbalken

| Balkgroep / bronstaaf | Rekenlengte | IFC-vormlengte | Paalveren | Buigontwerprijen | Specifieke bronpagina's |
|---|---:|---:|---:|---:|---|
| 1 / 1 | 8510 mm | 9010 mm | 3 | 5 | 21,29,33,34 |
| 14 / 16 | 19580 mm | 19610 mm | 3 | 9 | 23,29-32,68,70 |
| 16 / 18 | 11565 mm | 11290 mm | 5 | 19 | 23,31-32,74,76 |
| 19 / 21 | 11565 mm | 11690 mm | 3 | 12 | 23-24,32,83,85 |

Alle vier doorsneden zijn bron-C20/25 400x600 mm. De balkgroepnummers en solverstaafnummers worden afzonderlijk bewaard. Samen bevatten de rapporten 35 geselecteerde staafkrachtrecords, 27 knoopverplaatsingen, 28 paalreactiewaarden en 45 buigontwerprijen. Dubbele bronrijen blijven behouden; er zijn geen nieuwe solverresultaten berekend.

De lokale XY-oorsprong is per onderdeel vastgelegd: balk14 (0,670;-41,230), balk16 (13,950;-41,230), balk19 (20,280;-41,230) m. De bijbehorende bronmodeloorsprongen zijn (0;0), (13255;0), (19580;0) mm. Dit zijn lokale overeenkomsten van paalcentra en géén gemeenschappelijke gebouwregistratie; de benodigde X-correctie verschilt per onderdeel. Eindpunten, vormlengten en NAP blijven onderscheiden.

Balk19 bewaart gesplitste lasttrajecten: 0-8565 mm G=-38,0 en Q=-22,2 kN/m; 8565-11565 mm G=-33,7 en Q=-16,9 kN/m. Eigengewicht -5,886 kN/m loopt over de hele bronlengte. Schema en tabel tonen elke start/eindpositie afzonderlijk.

De bron vraagt extra langswapening voor wringing per zone. Maximum van de getranscribeerde zones: balk14 110 mm², balk16 246 mm², balk19 29 mm². Dit zijn maxima van verschillende trajecten, geen uniforme extra wapening over de hele balk. De waarden en de aangehechte voetnoot6 zijn visueel gecontroleerd in de bron. De zone- en beugeltabellen vervangen geen complete dwarskracht-/wringtoets.

De rapportkeuze bovenaan wisselt naar het bijbehorende bouwdeel. Als meerdere rapporten een paal delen, toont de viewer een expliciete keuze en houdt een eerder gekozen, passend rapport vast. Mouse en toetsenbord bewaren dezelfde context. De huidige vier bronrapporten hebben onderling geen gedeelde paalverwijzingen; de gedeelde-paalroute is aanvullend met een kleine projectfixture getest.

De optional v1-metagegevens `beamNumber`, `sourceMemberNumber` en `outputPages`, last-`offsetMm` en `coverage.torsionZones` verrijken het bestaande profiel. Oude enkelvoudige v1-rapporten blijven leesbaar met hun oorspronkelijke paginamapping. Het analytische document heet nu `analysis/foundation.ifcx`.


## Uitbreiding: alle funderingsgroepen en lateikeuzes

De bovenstaande beschrijving van vier rapporten is historisch. Het actuele pakket bevat alle 19 funderingsgroepen (25 solverstaven) en vijf latei-belasting/leverancierskeuzes, als experimenteel `openaec::structuralSourceReport`. De vier eerdere v1-rapporten blijven op dezelfde identiteiten aanwezig voor hun exacte lokale paalregistratie.

De broncuratie bevat 85 lijnlasttrajecten, 157 staafkrachtrijen, 195 unieke BGT-knoop/combinatierijen, 140 buigontwerprijen, 143 indirecte scheurbeheersingsrijen en 88 wringzones. Groepsstations en afzonderlijke staafstations blijven onderscheiden. De interface biedt bron-XY-schema's, uitklapbare uitvoertabellen en broncombinaties.

18 groepen hebben een gecontroleerde modelcontextverwijzing en bestaande CP-21-objectkoppelingen. Groep 12 heeft geen vastgesteld afzonderlijk modelonderdeel. Alleen groepen 1/14/16/19 behouden exacte lokale paalcentrumkoppelingen. Groep 11 heeft afwijkende lengten; groepen 15/17 hebben een gereduceerd bronsegment dat niet afzonderlijk in de fysieke balk is gemodelleerd. De interface vermeldt deze verschillen.

Bij groep 10 bewaart de bronuitvoer een melding dat de dwarskracht niet voldoet (Bijlage A PDF61, gedrukte pagina60, x10618: Asw benodigd0,541 / aanwezig0,524). Geen nieuwe beoordeling of algemene voldoet-status. Een G/Q-verschil tussen hoofdrapport en solverbijlage is niet eigenhandig gecorrigeerd; de solverinvoer blijft leidend voor deze transcriptie.

Van de vijf lateikeuzes is alleen CN307 D tot2,0m gekoppeld aan een onderbouwde individuele modelidentiteit met bronoverspanning1990mm en bestaande CP-21-objectverwijzing. De overige vier blijven expliciete brongevallen. Leverancierstabellen/capaciteiten zijn niet onafhankelijk geverifieerd; ontbrekende benuttingen blijven onbekend.

Browsercontrole: `integrations/verify-structural-complete.mjs` (dezelfde omgevingsinstellingen als andere Studio-controles). Alle24 rapporten, NL/EN, zichtbare bronmelding en native OCS open/select-bevestiging zijn getest. Zie `structural-complete-verification.json`.


### Herstel schemaweergave

De eenvoudige bron-XY-weergave is vervangen door een belastingsschema per afzonderlijke solverstaaf. Alle 25 staven tonen hun werkelijke lijnlasttrajecten en veeropleggingen. Labelposities hebben aparte rijen om overlap te vermijden; exacte eerdere paalkoppelingen blijven aanklikbaar. Bij smalle panelen kan het schema horizontaal scrollen. Er worden geen nieuwe rekenresultaten afgeleid.

`integrations/verify-structural-diagrams.mjs` controleert in een echte browser alle19 groepen/25 diagrammen op overlappende tekst en tekst door de balk, plus toetsenbordselectie van een gekoppelde paal, Engels en een smal scherm. Aanvullende layouttests staan in `viewer/tests/structural-diagram.test.ts`.
