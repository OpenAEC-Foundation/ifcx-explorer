# IFCX-bestanden als lagen onderzoeken

Bjorn Fidder werkt aan een lichte ingang voor IFCX Explorer. Het doel is dat je
ook een hoeveelheid, activiteit of eigen attribuut kunt onderzoeken als je
geen gebouwmodel hebt.
De keuze welke Studio’s op termijn nodig zijn, staat nog open.

## Zelf proberen

Start na de [installatie](../../README.md#snel-beginnen) in `viewer/` met
`pnpm dev:inspect` en open [de lokale Explorer](http://127.0.0.1:5173/).
De [WASM-lezer](inspector-api.md#browserkern) werkt zelfstandig.

Bij **Instellingen → Taal** volgt **Automatisch** de eerste ondersteunde
taal van je browser. Explorer ondersteunt Nederlands en Engels en valt terug
op Engels. Je kunt ook zelf een taal kiezen. De browser onthoudt de keuze.
De namen uit je bestanden blijven in de oorspronkelijke taal.

1. De Explorer opent standaard [Beatrix](#beatrix) in 3D.
   Kies **Voorbeelden → voorbeeld.ifcx** en selecteer de hoeveelheid.
   Rechts staat de waarde 2,1 met de eenheid `m3` uit het bestand. De hoogte van
   de wand heeft geen opgegeven eenheid. De viewer vult deze niet zelf in.
2. Klik op een type bij een attribuut om de definitie te bekijken. Rechtsonder
   kun je alle definities doorzoeken. Klik onder **Lagen** op een bestandsnaam
   voor de gevraagde schemaversie en de herkomst. Klik op de kop **Lagen**
   voor de bestandsdetails van alle lagen samen.
3. De drie pijlen vanuit het project komen uit `children`. De namen van de wand,
   hoeveelheid en activiteit suggereren een verband. Het voorbeeld bevat geen
   rechtstreekse verwijzing tussen die drie objecten. Explorer tekent die dus
   ook niet. Een veld van type `Reference` is wel navigeerbaar in beide richtingen.
4. Open **ifccad-huis.ifcx**, zoom in en klik op een raam. Volg `definition` bij
   `ifccad::blockInstance` naar het blok. **Bron** toont de JSON van het gekozen
   object. Via **Relaties** kun je terug naar de instanties van het blok.
5. Sleep één of meer bestanden op de pagina of gebruik **Openen**.
   Je bestanden blijven lokaal. Voor een ontbrekende OpenAEC-release kan
   de browser [het schema ophalen bij GitHub](#hoe-de-proef-het-schema-gebruikt).
   Alleen taal en thema worden als voorkeur opgeslagen.

## Beatrix

Na het openen van een ander bestand kom je via **Voorbeelden → Beatrix**
terug bij het startproject. Je kunt ook direct een kleiner voorbeeld laden met
`/?example=voorbeeld.ifcx`, `/?example=ifccad-huis.ifcx` of `/?example=hello-wall`.

Selecteer boven het model een van de vier niveaus. Klik op een bouwdeel en volg
de selectie naar de eigenschappen en **Bron**. De coördinaten en driehoekindices
blijven in de bron beschikbaar zonder voor elk getal een tabelrij te maken.

De startpagina en **Voorbeelden → Beatrix** openen beide `Beatrix.ifcx`.
Klik op de bestandsnaam onder **Lagen** om de tien sections te bekijken.
Onder **Voorbeelden** kun je dit experimentele bestand en de oudere ZIP downloaden.
Voor de oudere ZIP controleert de lezer grootte en SHA-256 tegen het meegebouwde pakket.
Andere ZIP-archieven en rechtstreekse STEP-import van `.ifc` worden niet ondersteund.
Losse IFCX-bestanden met verschillende extensies blijven bruikbaar als lagen.

Het model bevat de IFC-objecten, materialen en bestaande geometrie in meters
met de Z-as omhoog. De plaatsingen zijn al verwerkt in de coördinaten.
Van 44 openingen is de maat gemeten in de geometrie, van 23 deuren de draairichting in de plattegrond.

Onder **Tekening** staat de begane grond. [Planning en begroting](beatrix-work.md)
gebruiken dezelfde bouwdelen. De Studio's en de oorspronkelijke tekenbladen
blijven buiten het pakket. Het ontwikkelschema zit voor offline gebruik in de ZIP.

## Gekoppelde selectie

Kies **Vier vakken** in het indelingsmenu boven het model. Klik op een wand op
de begane grond. De bijbehorende snijlijnen, taken en begrotingsgroepen lichten
op. Open een gemarkeerde begrotingsgroep om naar de post te gaan. Omgekeerd
selecteer je vanuit de tekening, planning of begroting de bijbehorende
bouwdelen in 3D. Ook een losgemaakt venster volgt dezelfde selectie.

Het aangeklikte object blijft centraal in **Eigenschappen** en **Relaties**.
Een maatlijn markeert de gekoppelde lijnen en de bouwdelen waaruit die lijnen
komen. Een tekening toont alleen bouwdelen die aan die projectie bijdragen.
Losse teksten blijven dus op zichzelf staan.

## Palenplan

Open een IFCX-bestand uit Open Pile Plan Studio of kies **Palenplan** in
Beatrix. De Explorer tekent palen op de XY-positie van hun belastingpunt.
De knoppen bovenaan tonen aantallen en schakelen palen, belastingpunten
en sonderingen afzonderlijk in en uit. Zet de palen uit om een belastingpunt
op dezelfde positie te selecteren. Zoom in voor de paalnummers.

Klik op een paal voor de eigenschappen en volg via **Relaties** het
belastingpunt. In [Beatrix](beatrix-work.md#palenplan) selecteert **3D**
dezelfde IFC-paal. Het proefplan is fictief en de sonderingsposities zijn
indicatief. De Explorer toont opgeslagen gegevens en berekent geen draagkracht.

## Werken met lagen

Bij **Openen** of slepen op het hoofdvenster vervangt de selectie de huidige
set. Gebruik **Lagen → Toevoegen** of sleep bestanden op de lagenlijst om de
set uit te breiden. Je kunt ook Shift ingedrukt houden tijdens het slepen.
De viewer verwerkt de bestanden in de volgorde die de browser doorgeeft.
De viewer controleert de inhoud bij openen, toevoegen en slepen. Ook
`.ifccad`, `.ifcpp`, `.ifcp`, `.ifccalc` en andere extensies werken als het
bestand IFCX-JSON met een `header` en een lijst `data` bevat. Oudere
applicatieformaten en ZIP-pakketten vereisen een eigen lezer. Bij een
onleesbaar bestand blijft de vorige set in beeld.

- De pijlen verplaatsen een laag. De onderste actieve laag heeft voorrang bij
  dezelfde sleutel op hetzelfde pad. Het vinkje schakelt een laag tijdelijk uit.
  Met het kruis haal je een bestand uit de viewer. Eén laag blijft actief.
- In **Relaties** staat het gekozen object in het midden. Links staan objecten
  die ernaar verwijzen, rechts de objecten waarnaar het zelf verwijst. Je kunt
  per kant bladeren. Klik op een buur om die in het midden te zetten.
- IFCCAD-objecten krijgen waar mogelijk hun naam of tekst. De viewer nummert
  naamloze objecten per soort in de volgorde van de actieve bestanden, zoals
  `Line 1`. Deze nummers kunnen veranderen als je lagen wisselt. Het originele
  pad blijft zichtbaar in **Eigenschappen** en als je over een kaart beweegt.
- Het laagnummer en de bestandsnaam bij een eigenschap of relatie geven de bron
  van de huidige waarde aan. Het nummer is de positie in de lijst. Zo kun je
  ook twee bestanden met dezelfde naam onderscheiden.
- Bij meerdere bijdragen aan dezelfde sleutel staat die eigenschap bovenaan.
  Klik op de bestandsnaam voor de actuele en eerdere waarden. **Bekijk bijdrage**
  opent de oorspronkelijke regel in **Bron**. De index in `data` hoort bij het
  vermelde bestand. Voor een object of lijst geldt de bron voor de hele waarde.
- Klik op het type om te zien uit welk schema de definitie komt. Actieve
  imports vormen samen de beschikbare selectie. Inline definities volgen
  daarna in laagvolgorde. Bij tegenstrijdige definities meldt de viewer het
  verschil en gebruikt hij de laatste inline definitie voor de weergave.

### Schemaversies per laag vergelijken

Klik op de versie onder een bestandsnaam om de definities van die laag te
bekijken. Dat kan ook als de laag uitstaat. De laagvolgorde en de selectie
van objecten blijven gelijk. Rechtsonder open je het schema van alle actieve
lagen samen. De controle van waarden en verwijzingen gebruikt dat samengestelde
schema. De vergelijking is geen afzonderlijke validatie per bestand.

1. Kies **Voorbeelden → voorbeeld.ifcx** voor de wand uit
   [v2026.52.0](../../viewer/src/inspect/samples/voorbeeld.ifcx). Voeg via
   **Lagen → Toevoegen** de [versie uit v2026.52.1](../../viewer/src/inspect/samples/voorbeeld-2026.52.1.ifcx)
   toe en open de schemadefinities rechtsonder.
   Bij `openaec::planning::activity` verandert `start` van `String` in
   een optionele `DateTime`. De nieuwe definitie vraagt ook om `name` en
   `predefinedType`.
2. Kies bij **A** een laag en bij **B** een andere laag of een geladen
   OpenAEC-release. Filter op **Gebruikt in A**, **Lokaal in A** of
   **Verschillen**. De tabel toont gewijzigde velden bovenaan. Een streepje
   betekent dat een veld aan die kant ontbreekt. Open **JSON** voor alle
   geneste beperkingen. De vergelijking negeert de volgorde van objectsleutels.
3. Klik op een melding over een afwijkende definitie in een bestand. Als de
   geïmporteerde release een andere definitie bevat en beschikbaar is,
   opent die naast de lokale definitie. De voorrang bij compositie is onderwerp
   van [ifcx-schema #6](https://github.com/OpenAEC-Foundation/ifcx-schema/issues/6).

### Drie controles

1. Open **Voorbeelden → voorbeeld.ifcx**. Voeg de
   [synthetische wijziging](../../viewer/src/inspect/samples/wijziging.ifcx)
   toe via **Lagen → Toevoegen**.
   De hoogte gaat van 2,8 naar 3 en het volume van 2,1 naar 2,25. Schakel
   de tweede laag uit om de oorspronkelijke waarden terug te zien.
2. Open [base en annotation](https://github.com/OpenAEC-Foundation/ifcx/tree/d1032f1/examples/shared-path)
   uit `ifcx`. De naam `Window` en het label `W-01` komen uit verschillende
   bestanden. Samen vormen ze [één object](https://github.com/OpenAEC-Foundation/ifcx/blob/d1032f1/conformance/shared-path.json).
3. Open uit [Hello Wall](https://github.com/buildingSMART/IFC5-development/tree/1a63082ada967c683cfacee2005f8f749c8e1b79/examples/Hello%20Wall)
   de bestanden `hello-wall.ifcx`, `hello-wall-add-fire-rating-30.ifcx` en
   `hello-wall-add-fire-rating-60.ifcx` in deze volgorde. Bij de wand toont
   `FireRating` nu R60. Verplaats de laatste laag één positie omhoog voor R30.

## Type en instantie vergelijken

Kies **Voorbeelden → Hello Wall** om de wand in 3D te bekijken.
Sleep met de linkermuisknop om te draaien. Houd het muiswiel
ingedrukt en sleep om het beeld te verschuiven. Scroll om te zoomen. Klik op
een raam of het label om het te selecteren. Met **Vergroten** vult het model
het browservenster. Klik opnieuw
of druk op Escape om terug te gaan. **Alles in beeld** kadert het model in
de huidige kijkrichting. Links erft **Window** R30 van WT01. Rechts heeft **Window_001**
een eigen R60. **Ruimtes** toont ook het ruimtevolume. De weergave ondersteunt
driehoeksnetten in `usd::usdgeom::mesh` met een 4×4-matrix in `usd::xformop`.
Selecteer een raam en kies **Overerving** om de waarden te vergelijken.

Bij `pnpm dev:inspect` gebruikt Explorer de lokale voorbeelden uit de
naastgelegen map `IFC5-development` of uit `IFC5_REPO` als die beschikbaar zijn.
Zonder lokale kopie haalt Explorer de twee bestanden pas bij openen op uit
[Hello Wall van buildingSMART](https://github.com/buildingSMART/IFC5-development/tree/1a63082ada967c683cfacee2005f8f749c8e1b79/examples/Hello%20Wall).
De [revisie en SHA-256 per bestand](../../viewer/src/inspect/hello-wall.json)
liggen vast. De bestanden blijven buiten de productiebundel.

1. Open `hello-wall.ifcx` en `hello-wall-add-specific-fire-rating.ifcx` samen.
   In **Overerving** staan de eigenschappen van type `WT01` en de twee ramen
   naast elkaar. Een kolomkop selecteert het bijbehorende object.
2. Klik op **R60**. De bron toont de afwijking op het pad dat eindigt op
   `My_Storey/Wall/Window_001` in `data[1]`. De overschreven waarde R30
   staat bij het type in `data[0]` van hetzelfde bestand. Met **Bekijk bijdrage**
   ga je naar de oorspronkelijke JSON.
3. Schakel de tweede laag uit. De regel `FireRating` verdwijnt. De hoogte
   blijft bij beide ramen afkomstig van het type. Zet de laag weer aan en voeg
   `advanced/3rd-window.ifcx` toe. Ook het derde raam erft R30.

| Eigenschap | Type WT01 | Window | Window_001 |
| --- | --- | --- | --- |
| FireRating | R30 | R30 van type | R60 eigen |
| Height | 1,2 | 1,2 van type | 1,2 van type |
| IsExternal | — | true eigen | true eigen |

De [proef met overerving](../../viewer/src/inspect/inheritance.ts) volgt voor
deze gevallen de [IFC5-alpha van buildingSMART op 1a63082](https://github.com/buildingSMART/IFC5-development/blob/1a63082ada967c683cfacee2005f8f749c8e1b79/src/ifcx-core/composition/compose.ts#L122-L180).
Eerst worden bijdragen per pad samengevoegd. Dan leveren de doelen van
`inherits` de eigenschappen en kinderen, in volgorde van de verwijzingen.
Eigen waarden krijgen voorrang. Een volledig pad via namen in `children`
kan daarna één exemplaar wijzigen. De bestandsvolgorde beslist dus alleen
bij concurrerende bijdragen aan dezelfde sleutel op hetzelfde pad.

## Eén object met meerdere bijdragen

Een pad mag binnen één bestand vaker voorkomen. Bij het openen van het
[Hello Wall-voorbeeld](https://github.com/buildingSMART/IFC5-development/tree/1a63082ada967c683cfacee2005f8f749c8e1b79/examples/Hello%20Wall)
kunnen de klasse, de afmetingen en de relaties van de wand verspreid zijn
over verschillende regels in `data`. De objectlijst telt ieder pad één keer.
Klik onder de objectnaam op het aantal bijdragen. Onder **Bron** kun je
wisselen tussen de samengevoegde weergave en de oorspronkelijke bijdragen.
`data[7]` verwijst naar de achtste positie in de oorspronkelijke lijst.

De [lichte viewer](../../viewer/src/inspect/document.ts) volgt voor deze stap
de [samenvoegregel van ifcx-core](https://github.com/OpenAEC-Foundation/ifcx/blob/ed94ae82e759d3d58ab7a6f7e10b1cbc4eb2992b/crates/ifcx-core/src/compose.rs#L17-L34).
Per pad blijven de sleutels in `attributes`, `children` en `inherits`
bewaard. Bij dezelfde sleutel geldt de laatste waarde in bestandsvolgorde.
Een objectwaarde wordt daarbij in zijn geheel vervangen. Een expliciete
`null` bij een relatie blijft zichtbaar en vormt geen actieve verwijzing.
Daarna bepaalt de viewer de typen en de inkomende en uitgaande relaties.

## Hoe de proef het schema gebruikt

Explorer leest per bestand de release-URI van `openaec.ifcx` uit `imports`.
Bij een afwijkende `header.openaecSchema` krijg je een waarschuwing en gaat
de URI voor. Bij oudere bestanden met alleen een versienummer in de header
geldt dat nummer. Dit volgt de [versieafspraak van ifcx-schema](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/v2026.52.1#schemaversie-in-het-bestand).

Bij iedere [Explorer-release](../../publication/README.md#vaste-schemaregel-voor-iedere-explorer-release)
neemt de website automatisch de twee nieuwste stabiele schemareleases mee.
De ingebouwde voorbeelden behouden daarnaast hun vaste versie zolang ze
daarvan afhankelijk zijn. **Instellingen** toont de versies van de geopende
viewer. De lokale ontwikkelviewer gebruikt deze twee vaste testbestanden.

| Release in de ontwikkelviewer | Definities | Praktijktest |
| --- | ---: | --- |
| [v2026.52.0](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.0) | 146 | Zelfstandig voorbeeld |
| [v2026.52.1](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.1) | 327 | `heiwerk.ifcx`, het Pile Plan-project met de nieuwe import en het schema van de pakketviewer |

De twee testbestanden staan ongewijzigd in [samples](../../viewer/src/inspect/samples/).
De [test](../../viewer/tests/inspector.test.ts) controleert hun SHA-256 en de
[selectie voor de Studio’s](../../crates/ifcx-reference/schemas/studios.json).
Klik op een attribuuttype om de gebruikte definitie en versie te zien.
Bij meerdere versies bepaalt de laatste actieve import de definitie per
sleutel. Daarna volgen de inline definities in laagvolgorde. Explorer meldt
verschillen. Schakel lagen uit om de versies afzonderlijk te beoordelen.

Voor een andere versie vraagt [de schemalader](../../viewer/src/inspect/releases.ts)
de releasegegevens en het schema bij de gelijknamige tag op bij GitHub.
Alleen het versienummer komt uit je bestand. De viewer volgt geen vrije
URL’s uit projecten. Hij gebruikt de vaste adressen van `api.github.com`
en `raw.githubusercontent.com` voor de publieke repo `OpenAEC-Foundation/ifcx-schema`.
Hij maakt de compacte release volgens [harmonize.py](https://github.com/OpenAEC-Foundation/ifcx-schema/blob/v2026.52.1/scripts/harmonize.py)
en accepteert die alleen als de SHA-256 overeenkomt met de gepubliceerde
release. Per selectie probeert hij maximaal vier externe versies, elk
maximaal 8 MiB en tien seconden. Geladen versies worden tijdelijk in het
geheugen bewaard.

Bij een ontbrekende release, een fout of geen verbinding blijft het
project leesbaar. Je kunt het bijbehorende `openaec.ifcx` zelf als laag
toevoegen. Een schemabestand zonder modelobjecten met een overeenkomende
`header.id` kan de import lokaal invullen. De definitie vermeldt dan het
bronbestand. Een oud app-profiel zoals `urn:example:ifcpp:1.0.0` krijgt
geen automatische koppeling aan een andere release.

Voor `ifc`, `usd` en `urn:example:ifccad:0.15.0` gebruikt Explorer de bestaande
selecties van respectievelijk 13, 4 en 70 definities uit v2026.52.0.
Voor de IFC5-voorbeeld-URI’s `ifc@v5a`, `prop@v5a` en `usd@v1` gebruikt de
viewer de overeenkomstige lokale selectie. Van `prop@v5a` zijn vier velden
beschikbaar. De imports voor `ifc-mat` en `nlsfb` blijven in Hello Wall
als ontbrekend gemeld. Je kunt hun waarden wel inspecteren.

## Wat het huisvoorbeeld laat zien

Van de 166 objecten zijn er 91 directe onderdelen van de modelruimte.
De schets toont die 91 met eenvoudige lijnen, vlakken, blokken, tekst en
lineaire maten. De papierindeling is via de objecten te inspecteren. De
schets vereenvoudigt arcering en stijlen en is ongeschikt voor maatcontrole.

De negen meldingen zijn verschillen met de letterlijke velddefinities.
Je kunt vanuit de melding naar het betreffende veld springen.

| Aantal | Wat in het bestand staat | Wat de lokale definitie verwacht |
| --- | --- | --- |
| 3 | De tekening mist drie tellers | `nextTableDataLinkId`, `nextDataTableId` en `nextTableStyleId` |
| 4 | Vier lagen gebruiken `kind: Foreground` | Een kleur met `rgb` |
| 2 | Het papierblad gebruikt `Layout` en `Normal` | De keuzelijsten noemen alleen `Window` en `Custom` |

Bespreek deze verschillen met IFCCAD en de schemabeheerders voordat we het
voorbeeld of het profiel wijzigen. De proef converteert de schooltekeningen niet.

## Grenzen en verificatie

De leesproef verwerkt maximaal 32 MiB aan geopende bestanden samen, inclusief
uitgeschakelde lagen. De viewer groepeert bijdragen met exact hetzelfde pad.
Verwijzingen kunnen tussen actieve bestanden lopen.
Hij controleert onder meer typen, verplichte velden en lokale verwijzingen.
Hij schrijft niets terug. De proef volgt `inherits` naar expliciet aanwezige
paden. Ontbrekende doelen en cycli geven meldingen. Gedeelde onderdelen
blijven samen in de objectlijst tot een specifiek pad een aparte weergave
nodig maakt. De vergelijking toont maximaal twaalf instanties tegelijk.
Volledige expansie van alle samengestelde verwijzingen en een volledige
conformiteitstoets vallen buiten deze proef. De [IFCX-kern](https://github.com/OpenAEC-Foundation/ifcx)
blijft de plek voor gedeeld gedrag.

Voer in `viewer/` eerst `pnpm prepare:inspector` uit en daarna
`node --import tsx --test tests/inspector*.test.ts tests/geometry.test.ts tests/inspector-build.test.mjs`.
De bundeltest werkt in het geheugen. Voor de [browsertest](../../integrations/verify-inspector.mjs)
gebruik je vanuit de projectmap `node integrations/verify-inspector.mjs` bij
de draaiende ontwikkelviewer. Stel `IFCX_EXAMPLES` in op de map `examples` van
een lokale checkout van `ifcx-schema` om de originelen te openen. Zonder die
instelling leest de test de meegeleverde exemplaren. Gebruik `IFCX_REPO` en
`IFC5_REPO` voor de hoofdmappen van respectievelijk `ifcx` en `IFC5-development`
om ook de externe voorbeelden voor lagen en overerving te toetsen.
Met `IFCX_RELEASE_EXAMPLES` kun je de map met `voorbeeld.ifcx` en
`heiwerk.ifcx` uit v2026.52.1 meegeven. De test gebruikt Playwright
en ondersteunt `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER` en `IFCX_INSPECT_URL`.
