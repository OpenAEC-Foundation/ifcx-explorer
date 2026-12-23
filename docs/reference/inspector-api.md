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
over de huidige laagselectie. De objectlijst, de tabel en de 3D-weergave gebruiken haar al.
De overige panelen lezen ook nog rechtstreeks uit het TypeScript-model.
Een verandering van laagvolgorde of actieve lagen levert een nieuwe Inspector
op. Bewaar objectpaden voor selectie. Laag- en bijdrage-indexen gelden alleen
binnen de huidige selectie.

Bij een [experimenteel sectiepakket](roadmap.md#sections-in-één-ifcx-bestand)
geeft `document.inspect` per bron ook `packageSource` met pakketnaam,
laag-ID, intern pad en de sections met hun metadata. In `attribute.history`
en de rijbron van `table.read` verwijst `section.index` naar de section in
het pakket en `section.node` naar de bijdrage daarbinnen. Beide beginnen bij
nul. De bestaande `index` blijft de positie van de bijdrage binnen de laag.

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
| `geometry.scene` | `{}` | Driehoeksnetten, plaatsingen, materiaal, objectpaden en aantal overgeslagen onderdelen |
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

## Browserkern

De [Rust-adapter](../../compat/inspector-wasm/src/lib.rs) gebruikt de vastgezette
[ifcx-core](../../compat/inspector-wasm/Cargo.toml) als enige IFCX-lezer.
`pnpm prepare:inspector` bouwt de adapter in `viewer/`. De ontwikkelserver,
tests en bundelbouw doen dit automatisch. De websitebouw bouwt hem altijd opnieuw.

Wacht in de browser op `initialize()` uit [reader.ts](../../viewer/src/inspect/reader.ts)
voordat je bestanden opent. Iedere laag bewaart een geparseerde Rust-bron.
Wijzig je de volgorde of selectie, dan krijgt `ifcx_core::compose` dezelfde
bronnen in de nieuwe volgorde. Als WASM niet start, meldt de viewer dat.

De interface gebruikt de originele JSON voor sleutelvolgorde, bijdragen en
bronweergave. TypeScript verzorgt voorlopig de overerving, de specifieke
instantiepaden en de koppeling met schema’s. De 3D-weergave vraagt pas
bij openen om `geometry.scene` en laadt dan Three.js. Een hergebruikt
driehoeksnet heeft één geometrie en per plaatsing een eigen objectpad.
De [tests](../../viewer/tests/geometry.test.ts) controleren onder meer de
matrixvolgorde en de herkomst van de twee brandwerendheidswaarden.
