# Een los IFCX-bestand onderzoeken

Bjorn Fidder werkt aan een lichte ingang voor IFCX Explorer. Het doel is dat je
ook een hoeveelheid, activiteit of eigen attribuut kunt onderzoeken als je
geen gebouwmodel hebt. De referentieschool blijft beschikbaar in de pakketviewer.
De keuze welke Studio’s op termijn nodig zijn, staat nog open.

## Zelf proberen

Gebruik **Los IFCX-bestand** in de pakketviewer of start alleen de proef.
Voer na installatie van de viewerafhankelijkheden in `viewer/` de opdracht
`npm run dev:inspect` uit en open [de lokale viewer](http://127.0.0.1:5173/inspect.html).
Deze ingang gebruikt geen WASM-bouw, schoolpakket of Studio’s.

1. In **Voorbeelden** staat het kleine project al open. Kies de hoeveelheid.
   Rechts staat de waarde 2,1 met de eenheid `m3` uit het bestand. De hoogte van
   de wand heeft geen opgegeven eenheid. De viewer vult deze niet zelf in.
2. Klik op een type bij een attribuut om de definitie te bekijken. Rechtsonder
   kun je alle definities doorzoeken. Klik bovenaan op de bestandsnaam om de
   header en imports te vergelijken met de lokale release.
3. De drie pijlen vanuit het project komen uit `children`. De namen van de wand,
   hoeveelheid en activiteit suggereren een verband. Het voorbeeld bevat geen
   rechtstreekse verwijzing tussen die drie objecten. Explorer tekent die dus
   ook niet. Een veld van type `Reference` is wel navigeerbaar in beide richtingen.
4. Open **ifccad-huis.ifcx**, zoom in en klik op een raam. Volg `definition` bij
   `ifccad::blockInstance` naar het blok. **Bron** toont de JSON van het gekozen
   object. Via **Relaties** kun je terug naar de instanties van het blok.
5. Sleep een eigen bestand op de pagina of gebruik **Bestand openen**.
   De browser leest het bestand lokaal. Imports veroorzaken geen externe
   verzoeken. Alleen taal en thema worden als voorkeur opgeslagen.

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

De twee [voorbeelden](https://github.com/OpenAEC-Foundation/ifcx-schema/tree/54e260a/examples)
en [OpenAEC v2026.52.0](https://github.com/OpenAEC-Foundation/ifcx-schema/releases/tag/v2026.52.0)
staan ongewijzigd in [samples](../../viewer/src/inspect/samples/).
De [test](../../viewer/tests/inspector.test.ts) controleert de SHA-256-waarden,
de release-URI en de [selectie voor de Studio’s](../../crates/ifcx-reference/schemas/studios.json).

De volledige release-URI ontsluit 146 definities. De identificaties `ifc`,
`usd` en `urn:example:ifccad:0.15.0` ontsluiten respectievelijk 13, 4 en 70
definities. Voor de IFC5-voorbeeld-URI’s `ifc@v5a`, `prop@v5a` en `usd@v1`
gebruikt de viewer de overeenkomstige lokale selectie. Van `prop@v5a` zijn vier
velden beschikbaar. De imports voor `ifc-mat` en `nlsfb` blijven in Hello Wall
als ontbrekend gemeld. Je kunt hun waarden wel inspecteren.

Een versienummer in de header alleen activeert geen import.
Bij een andere versie of onbekende URI blijft de bron zichtbaar. Definities
uit `schemas` in het bestand werken ook voor nieuwe sleutels. Bij een conflict
toont de proef een melding en gebruikt hij de lokale bestandsdefinitie voor
de weergave. Dit is een keuze voor de interface. De algemene versieafspraak
staat open in [ifcx-schema #3](https://github.com/OpenAEC-Foundation/ifcx-schema/issues/3).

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

De leesproef verwerkt één JSON-document tot 32 MiB met één of meer bijdragen per pad.
Hij controleert onder meer typen, verplichte velden en lokale verwijzingen.
Hij schrijft niets terug en voert geen compositie van meerdere bestanden, overerving of volledige
conformiteitstoets uit. De [IFCX-kern](https://github.com/OpenAEC-Foundation/ifcx)
blijft de plek voor gedeeld gedrag.

Voer in `viewer/` de gerichte tests uit met
`node --import tsx --test tests/inspector.test.ts tests/inspector-build.test.mjs`.
De bundeltest werkt in het geheugen. Voor de [browsertest](../../integrations/verify-inspector.mjs)
gebruik je vanuit de projectmap `node integrations/verify-inspector.mjs` bij
de draaiende ontwikkelviewer. Stel `IFCX_EXAMPLES` in op de map `examples` van
een lokale checkout van `ifcx-schema` om de originelen te openen. Zonder die
instelling leest de test de meegeleverde exemplaren. De test gebruikt Playwright
en ondersteunt `PLAYWRIGHT_MODULE`, `STUDIO_BROWSER` en `IFCX_INSPECT_URL`.
