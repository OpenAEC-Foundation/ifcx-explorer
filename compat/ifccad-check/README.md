# Onafhankelijke IFCCAD-readerproef

Vanuit de repositoryroot:

```sh
cargo run --manifest-path compat/ifccad-check/Cargo.toml -- examples/reference-school/drawings/ground.ifcx 562
```

Deze optionele controle haalt de reader op exact het onderzochte checkpoint op. Hij staat buiten de normale workspace, zodat de hoofdbouw niet van de ontwikkeling van IFCCAD afhankelijk wordt. De controle eist het opgegeven aantal leesbare modelentiteiten en exact behoud van de volledige oorspronkelijke bytes. Dit toetst geen CAD-edit-/encode-roundtrip. Dezelfde proef is tijdens ontwikkeling uitgevoerd tegen een volledige lokale checkout van dit checkpoint.

Alle zes gebouwbladen zijn hiermee geopend (474 / 562 / 50 / 148 / 90 / 1 polylijnen). De lezer accepteert de extra OpenAEC-attributen en behoudt de oorspronkelijke documentbytes. Dit is een leesproef; geen volledige bewerk-/encode-roundtrip.
