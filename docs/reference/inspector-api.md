# Inspector API voor losse IFCX-bestanden

## Wat gebeurt er als je een tabel opent?

Kies **Tabel** in de [lichte viewer](losse-ifcx.md) en selecteer
`openaec::planning::activity`. Elke rij is een object met dit attribuut.
De tabel gebruikt de veldnamen en typen uit de geladen definitie. Bij de wand
uit het voorbeeld zie je onder meer `start` en `endExclusive`. Een
begrotingspost heeft andere velden. Dezelfde code toont ook attributen van
een applicatie die Explorer nog niet kent.

Alleen velden die ten minste één keer voorkomen krijgen een kolom.
Velden uit het schema komen eerst, gevolgd door extra velden uit het bestand.
De tabel toont maximaal 64 kolommen en 100 rijen per pagina. Een streepje
geeft een ontbrekende waarde aan. Een lijst of object in een cel toont het
aantal onderdelen. Kies de rij om de volledige waarden in de objectdetails te
bekijken. De bestandsnaam onder de objectnaam hoort bij het gekozen attribuut.

## Wie beheert welke gegevens?

De [Project API](https://github.com/OpenAEC-Foundation/ifcx/blob/d8ec3f6a3e6fc4a116d2408fc3ed4dbdeec5d6bf/architecture/project-api.md)
in de IFCX-repo beheert brondocumenten, de huidige projectweergave en gerichte
wijzigingen in één schrijfbare laag. Die API is de beoogde basis voor het
lezen van projectgegevens. Deze proef gebruikt de project-API nog niet.

De [Inspector API](../../viewer/src/inspect/api.ts) beantwoordt leesvragen
over de huidige laagselectie. De objectlijst en de tabel gebruiken haar al.
De overige panelen lezen ook nog rechtstreeks uit het TypeScript-model.
Een verandering van laagvolgorde of actieve lagen levert een nieuwe Inspector
op. Bewaar objectpaden voor selectie. Laag- en bijdrage-indexen gelden alleen
binnen de huidige selectie.

## Aanroepen vanuit TypeScript

```ts
import { createInspector } from "./api";
import { composeLayers } from "./document";

const inspector = createInspector(composeLayers(layers, libraries));
const table = inspector.execute("table.read", {
  key: "openaec::planning::activity",
});
const first = table.rows[0];
if (first) {
  const sources = inspector.execute("attribute.history", {
    path: first.path,
    key: table.key,
  });
}
```

| Opdracht | Invoer | Resultaat |
| --- | --- | --- |
| `document.inspect` | `{}` | Lagen, releases en aantallen |
| `object.list` | Optioneel `search`, `page`, `focus` | Objectpaden, namen, typen en aantal meldingen |
| `object.inspect` | `path` | Effectieve attributen en relaties in beide richtingen |
| `attribute.history` | `path`, `key` | Bijdragen in volgorde, bronlaag, oorspronkelijke positie, overerving en actuele waarde |
| `table.list` | `{}` | Aanwezige attributen met het aantal objecten |
| `table.read` | `key` en optioneel `page`, `focus` | Kolommen, rijen, bron per rij en aantal weggelaten kolommen |

De indexen beginnen bij nul. Met `focus` vraag je de pagina op waar het
opgegeven objectpad staat. De functies werken zonder venster en geven
gegevens terug die als JSON kunnen worden verstuurd. De proef start geen
HTTP-server voor opdrachten en biedt geen schrijfbewerkingen.

## Dezelfde vragen aan twee lezers

De normale ontwikkelviewer gebruikt TypeScript. De optionele [Rust-adapter](../../compat/inspector-wasm/src/lib.rs)
gebruikt `ifcx-core` op de vastgezette revisie in de [eigen Cargo-werkruimte](../../compat/inspector-wasm/Cargo.toml).
De pin van de pakketviewer blijft ongewijzigd.

Bouw de proef vanaf de hoofdmap met `wasm-pack` en het Rust-doel
`wasm32-unknown-unknown`. Gebruik de bestaande Cargo-bouwmap van de checkout.
De volgende opdracht gaat uit van de standaardmap `target` en een POSIX-shell.

```sh
CARGO_TARGET_DIR="$PWD/target" wasm-pack build compat/inspector-wasm --target web --release --out-dir ../../viewer/generated/inspector -- --locked
```

Start de lichte viewer met `npm run dev:inspect` in `viewer/` en open
[de WASM-proef](http://127.0.0.1:5173/inspect.html?reader=wasm). Het label
**WASM** markeert deze keuze. Bij een fout verschijnt een melding. De viewer
schakelt dan niet stilzwijgend over op de andere lezer.

De proef leest de originele teksten ook in Rust en gebruikt de waarden die
`ifcx_core::compose` per pad samenvoegt. TypeScript bewaart de bronvolgorde,
alle bijdragen en de schema’s en berekent de overerving. De proef leest dus
dubbel en werkt nog op de hoofdthread. Een volledige vervanging vergt onder
meer behoud van de volgorde van meerdere basistypen, herkomst per bijdrage
en afzonderlijke plaatsingen. Zie de [roadmap](roadmap.md).

Draai in `viewer/` na de WASM-bouw de [vergelijking](../../viewer/scripts/verify-inspector-core.mjs)
met `node --import tsx scripts/verify-inspector-core.mjs`. Geef optioneel extra
bestandspaden mee als één geordende stapel. De vergelijking vraagt dezelfde
objecten, tabellen en brongegevens op bij beide lezers. De browsertest
[verify-inspector.mjs](../../integrations/verify-inspector.mjs) accepteert
`IFCX_INSPECT_URL` met dezelfde `?reader=wasm` voor de volledige interactieproef.
