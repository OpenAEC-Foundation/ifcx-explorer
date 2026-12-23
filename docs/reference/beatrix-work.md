# Beatrix met tekening, palenplan, planning en begroting

De Explorer opent standaard `Beatrix.ifcx` met tien sections. De 22 taken en
de tarieven zijn fictief. Het totaal van € 397.443,12 is de som van de 2.703
geprijsde voorbeeldposten uit het [referentiearchief](../../examples/reference-school.ifcx.zip).
Het is geen offerte. Er is geen opslag of btw bij berekend.

## Bekijken

1. Bekijk het model in **3D** en kies **Tekening** voor de begane grond.
2. Selecteer in **Planning** een taak om de datums en de bron te zien.
   Kies het begrotingspictogram rechts van de balk om de posten voor dat werk te bekijken.
3. Klik op een post voor de hoeveelheid, het tarief en de herkomst. Kies de
   kubus op de regel om het bouwdeel te selecteren en schakel naar **3D**.
4. Met **Begroting** boven het overzicht van de posten ga je terug naar alle
   werkzaamheden. Schakel de begrotingslaag uit om alleen de planning te bekijken.

De Inspector leest de opgeslagen waarden. Plannen, prijzen bewerken en
herberekenen blijven taken voor Planner en Open Calc Studio. De lagen zijn
uitwisselingsgegevens uit het archief, geen door de Studio's opgeslagen
projectbestanden.

## Indeling en selectie

Kies in de tabbladbalk het pictogram met vier vakjes en daarna **Vier vakken**.
Vanuit **3D** komen het model en de planning boven de tekening en de begroting.
Klik op een taak om de bijbehorende bouwdelen te markeren. De eigenschappen
blijven die van de taak. Een losse snijlijn kan meerdere bouwdelen markeren.

Sleep een tabblad naar de rand van een vak om het te splitsen. In het midden
voeg je het tabblad aan dat vak toe. Sleep de scheidingslijnen om vakken en
zijpanelen te verstellen. Met dubbelklikken herstel je de standaardverhouding.
Voor een eigen browservenster sleep je naar **Los venster** bovenaan of kies je
die optie in **Indeling**. De browser moet pop-ups toestaan. Met **Terugzetten**
of door het venster te sluiten komt het tabblad terug. Houd het hoofdvenster
open. De indeling geldt voor de geopende set bestanden.

## Project en model

Open **Relaties** na het laden van het voorbeeld. Het hoofdobject **Beatrix**
(`/project`) heeft vijf onderdelen. De paden identificeren de objecten.
De relaties in `children` bepalen wat bij het project hoort.
De laag `project.ifcx` koppelt het **IFC-gebouwmodel** (`/model` in
`model.ifcx`) en de tekening. Palenplan, planning en begroting voegen elk hun eigen
onderdeel toe op hetzelfde hoofdobject. Bij uitschakelen van een van die
lagen verdwijnt ook de bijbehorende relatie. De planningsgroep heeft alleen
een label en taken, omdat het archief geen werkkalender levert.

De projectie gebruikt `/model` (het bestaande `IfcProject`) als bron en
`/storeys/ground` als referentiepeil. Ook een object van een andere verdieping
kan de snede kruisen. Per tekenlijn verwijst `openaec::projection::source`
naar het aanzicht en de bijdragende bouwdelen. De pakketgenerator controleert
zowel het bronpad als de SHA-256 van de modellaag tegen de projectie.

## Palenplan

De laag `piles.ifcx` zet het fictieve proefplan uit `ground/foundation.ifcx`
om naar de gedeelde funderingsattributen. De 36 geplande palen krijgen
`openaec::foundation::pile` op hun bestaande IFC-pad. Elke paal verwijst
via `loadPoint` naar een belastingpunt met XY in mm en belasting in kN.
De paalmaat is in mm en het puntniveau in m. De 35 bestaande palen blijven
alleen in het IFC-model. De ligging van de zes sonderingen is indicatief.
Het voorbeeld bevat geen berekening van de draagkracht en geeft geen funderingsadvies.

## Lokaal maken

Gebruik vanuit de repository de bestaande Inspector-voorbereiding en de
[pakketgenerator](../../viewer/scripts/beatrix.py). Laat zware stappen
op Windows afzonderlijk door het gedeelde bouwslot uitvoeren.

```sh
python viewer/scripts/beatrix.py
```

De generator maakt één pakket in `viewer/generated/beatrix/` en schrijft een
index voor de ingebouwde ZIP-lezer. De lezer controleert grootte en SHA-256
en leest de lagen vanaf de vastgelegde posities. Dezelfde controle geldt
voor het gedownloade pakket bij **Openen**.

## Plattegrond en schema

De [plattegrond](../../examples/beatrix/begane-grond.ifccad) bevat 4.562
snijlijnen in mm. [Open BIM Drawing](https://github.com/OpenAEC-Foundation/open-bim-drawing/tree/841851f55eeaba3d8bb0aa11f55c00ba58e85189)
projecteerde 782 meshes in het bereik van −0,10 tot +1,20 m. De proef
gebruikte SharedV2 met de wereldassen en een diepte van 1,30 m. Alleen
snijlijnen zijn opgenomen. De [projectielaag](../../examples/beatrix/projectie.ifcx)
behoudt alle 5.053 bijdragen van 426 bouwdelen. De lijn met pad
`e6576958-66e2-85b2-86fd-44200000000a` heeft twee bronnen.

De tekening bevat ook zes lineaire maten op **A-Maatvoering**. Selecteer
bijvoorbeeld de maat 4300 en open **Relaties**. Elk meetpunt volgt een
lijn via `ifccad::dimension.associations[].source` en een selector voor
begin of einde. De lijn verwijst naar de snede en de bouwdelen. De Explorer
volgt specifiek dit bronveld ook als het schema het als `String` beschrijft.
Bij een nieuwe laag leest de schets de eindpunten opnieuw uit de samengestelde
lijnen. Voor andere selectoren en lokale assen blijft de opgeslagen maatdefinitie
gelden. De drie teksten op **A-Tekst** hebben een eigen positie, laag en
tekststijl en staan los van de projectie.

De [offline schemakopie](../../examples/beatrix/openaec.ifcx) is gemaakt met
`scripts/harmonize.py` uit [ifcx-schema op 0f9eaa8](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/0f9eaa8e56edf621ea531cda90ea3a54fb7f3ce7)
onder MPL-2.0. Deze ontwikkelversie bevat de projectiedefinities en de
IFCCAD-definities voor UUID's. Controleer die bij de eerstvolgende release.
Bij het overnemen van het IFC-model uit het referentiearchief verandert
het pad van het `IfcProject` van `/project` naar `/model`. De gegevens uit de
paalstaat gaan naar de laag `piles.ifcx`.
De bouwdelen behouden hun oorspronkelijke IFCX-paden.
De bestandsnaam of een tijdelijk CAD-nummer wordt nergens als objectpad gebruikt.

## Van archief naar gedeelde attributen

- `work.ifcx` groepeert 2.703 bouwdelen op basis van de bestaande werkpakketten.
  Ieder bouwdeel hoort in deze casus bij precies één werkzaamheid.
- `planning.ifcx` bewaart de oorspronkelijke taakpaden en datums. De vijf
  volgorderelaties zijn als einde-begin geïnterpreteerd, omdat de bron geen
  relatietype vermeldde. De brondatums zijn leidend.
- `quantities.ifcx` bevat alle 2.746 afgeleide hoeveelheden, inclusief 43
  zonder prijs. De eenheid en afleidingsmethode blijven bij de hoeveelheid.
- `budget.ifcx` groepeert de posten onder een Calc-begroting. De gedeelde
  kostenpost en `openaec::calc::estimateLine` en `openaec::calc::price` staan
  op hetzelfde pad. Het bedrag komt uit het archief, afgerond per post.
  Elke post verwijst naar haar deel van de werkzaamheid.

De vier lagen volgen het [heiwerkvoorbeeld](https://github.com/OpenAEC-Foundation/ifcx-schema/blob/efb42be92d1fbd0002f2c4a3994c4345d0c3ce36/examples/heiwerk.ifcx).
De onafhankelijke tekening blijft via de oorspronkelijke objectpaden gekoppeld.
