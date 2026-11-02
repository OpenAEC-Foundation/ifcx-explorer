# Constructieve bronuitvoer · Beatrix

## Inventarisatie

De private bronstukken CB-21, Bijlage A en CP-21 zijn onderzocht; geen oorspronkelijke PDF, DWG of programma-uitvoer wordt verspreid. Alleen gecureerde technische feiten worden opgenomen.

| Onderdeel | Beschikbare inhoud | Besluit voor deze uitwerking |
|---|---|---|
| Fundering | Gewichtsberekening, 65 rekenknopen, 25 staven, profielgegevens, veren, G/Q, combinaties, resultaten en wapening van 19 balkgroepen | Balk 1 als eerste uitgewerkt onderdeel; overige balken geïnventariseerd, nog niet overgenomen |
| Lateien | CB-21 §5.3: vijf belasting-/leverancierskeuzes; CP-21 labels | Kandidaten voor vervolg; individuele IFC-koppelingen nog controleren |
| CLT | CB-21 §5.5: branduitgangspunten en resterende dikten; CP-21 vloeren/wanden | Geen volledige prefab detailberekening in de onderzochte hoofdrapporten; nog geen resultaatkoppeling |
| Vloeren | Belastingsuitgangspunten en tekeningsinformatie | Hoofdrapport noemt aanvullende systeemvloerberekeningen door derden; geen uitgewerkte toets opgenomen |
| Oud entreevoorbeeld | Eerdere transcriptie §5.4 met onzekere geometriekoppelingen | Verwijderd uit het huidige gebouwpakket, inclusief staven, belastingen, controles en resultaten |

## Geselecteerd onderdeel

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

De ondersteunde rapportweergave is een beperkt bronuitvoerprofiel: volledige gelijkmatige neerwaartse lijnlasten, paalveren, bron-UGT-combinaties 1/2 en benoemde BGT-combinaties. Afwijkende invoervormen worden afgewezen. De viewer controleert ook de lokale paalcoördinaten, rekenstaafrelatie, vormlengte en werkelijke tekeningskoppelingen voordat het rapport wordt getoond.
