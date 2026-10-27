# Verificatie eerste referentieslice — 26 oktober 2026

## Resultaat

Een werkend, lokaal IFCX-projectpakket en modelgerichte viewer: 13 documenten, 42 nodes, 86 relaties en nul meldingen voor de ongewijzigde entreecasus. De fysieke ligger is één object met twee analytische staven. De privébronstukken zijn niet opgenomen. De viewer gebruikt het OpenAEC-Blueprint-webpakket en het compacte OA-appmerk uit de app-template, met een leesbaar woordmerk zonder slogan.

## Uitgevoerde controles

| Controle | Resultaat |
|---|---|
| `cargo test --workspace` met Python 3.12 voor de bestaande Python-binding | 32 tests en 1 doctest geslaagd |
| WASM-build met `wasm-pack build crates/ifcx-wasm --target web --dev` | Geslaagd |
| `pnpm test` in viewer | 12 tests geslaagd; echte WASM-loader en echte ZIP-invoer |
| `pnpm build` | Typecontrole en zelfstandige webbouw geslaagd; bundelgroottewaarschuwing voor de Three.js-bundel |
| Generator en CLI map-/ZIP-validatie | Deterministische bytes; ingecheckte bestanden en ZIP exact gelijk aan generator |
| Windows-checkout met `core.autocrlf=true` | Eerst checksumfout aangetoond; met bytebehoud via `.gitattributes` nul meldingen |
| Gepinde IFCCAD-reader | Twee modelentiteiten geopend; oorspronkelijke bronbytes exact behouden |
| Browser, geïnstalleerde Edge op Windows | Ontwikkelversie en gebouwde versie doorlopen zonder paginafouten |
| Interactie | Echte 3D-klikselectie, projectboom, IFCCAD-lijnselectie, twee rekenstaven bij één ligger, terugkoppeling, kosten, planning, focus en isoleren |
| Foutafhandeling | Ongeldige ZIP, verkeerde checksum, onondersteunde mesh, vijandige SVG-invoer, verkeerde eindpuntsoort en voorouderplaatsing gecontroleerd |
| Thema en scherm | Alle vijf Blueprint-thema's gecontroleerd; voorkeur na herladen behouden; geen horizontale pagina-overloop op 320/375 px |

## Onafhankelijke review

Een onafhankelijke reviewer beoordeelde de volledige wijziging vanaf `35368d1` tot `3f40289`. Vier belangrijke bevindingen zijn in één herstelronde opgelost, elk met een eerst falende en daarna geslaagde regressiecontrole:

- Pakketgestuurde SVG-invoer: waarden worden ontsmet en de viewer controleert zijn numerieke domeinvelden onafhankelijk van de meegeleverde schema's.
- Verkeerde domeinverwijzingen: eindpunten, hoeveelheden en geconsumeerde veldvormen worden vóór vervanging gecontroleerd. De browserproef bevestigt behoud van het vorige model en de selectie, zowel vanuit Overzicht als Raamwerk.
- Genegeerde plaatsing: gedeclareerde `usd::xformop` wordt expliciet geweigerd zolang de viewer plaatsingscompositie niet ondersteunt, ook op een voorouder.
- Mapgeheugen: manifestgrootte, aantal bestanden en resterend totaalbudget worden tijdens begrensde reads gecontroleerd, vóór overschrijding.

De logo-aanpassing volgde na de review; deze is visueel en in de thema-/mobiele browserproef gecontroleerd. Er is geen tweede reviewronde uitgevoerd.

## Genomen beslissingen en gevolgen

1. Na de expliciete startopdracht is de eerste complete entreecasus inline uitgevoerd zonder extra plangoedkeuring. Het grotere gebouw blijft vervolgfase; bij een andere gewenste prioriteit moet de volgende uitbreiding worden herschikt.
2. Werk is in een aparte, door de app beheerde werkmap uitgevoerd. Vanwege schrijfrechten zijn bestanden eerst in de chatgebonden werkruimte gemaakt en vervolgens gericht overgezet. Gevolg: extra tijdelijke kopieën, terwijl de hoofdcheckout intact blijft.
3. Volledig gebouw, FEM-solver, volledige IFCX-conformiteit en niet-gedeclareerde afhankelijkheden vallen buiten deze slice. Gevolg: het resultaat is een referentieprofiel en bronresultaten zijn geen herberekenbare veiligheidsbeoordeling.
4. Alleen vanaf het entrypoint bereikbare documenten worden semantisch gecomposeerd; ongebruikte documenten krijgen een melding. Hun importgrafen worden niet doorgelopen. Dit is nu expliciet in het pakketcontract vastgelegd; een toekomstige strenge archiefcontrole moet ook die grafen nalopen.
5. Brontranscriptie en IFCCAD-proef zijn daadwerkelijk door de implementer gecontroleerd, maar niet onafhankelijk door de reviewer herhaald. Knoop-3-steun en fysieke groepering blijven benoemde aannames.
6. Het werk en de live ontwikkelserver blijven lokaal beschikbaar in de beheerde werkmap. Integratie of publicatie is geen onderdeel van deze lokale vieweropdracht; daarvoor is later een afzonderlijke handeling nodig.

## Klein resterend punt

Na openen van een ander pakket kan de knop **Isoleren** nog als ingedrukt getoond worden terwijl de nieuwe scène niet geïsoleerd is. De normale selecties en gegevens blijven correct. Deze kleine synchronisatie van de knopstatus is door de reviewer benoemd en uitgesteld; de belangrijke laad- en interpretatiefouten zijn opgelost.

## Volgende inhoudelijke stap

Uitbreiden naar een samenhangende bouwlaag met ruimten, gevel en constructie, gekoppelde tekenbladen, begrotingsstructuur en werkpakketten. Dezelfde objectidentiteiten en het bestaande pakketcontract blijven het vertrekpunt.
