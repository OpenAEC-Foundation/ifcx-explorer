# Bronnen en wijzigingen

Dit supplement bevat bronpins, integratiepatches en bouwgegevens. Het is geen gecontroleerd volledig corresponderend bronarchief van alle native apps en afhankelijkheden. Vóór openbare uitgifte moet de beschikbare bronlevering worden vastgelegd in `publication/release-gates.json`.

- Open CAD Studio: https://github.com/HakanSeven12/OpenCADStudio/tree/aedf475c97463213bd654ae96da8454eb0d7aac9 ; lokale wijzigingen, Document-pin, Cargo-lock en bouwopdracht staan in `ocs/`.
- OpenCADDocument: https://github.com/HakanSeven12/opencaddocument/tree/8e2d60952880066365caba6597762f89999400dd ; lokale patch in `ocs/document.patch`.
- Calc, Planner, Pile Plan: repositories/commits in `studios/pins.json`. De patches, gemeenschappelijke `embedded-receiver.ts` en appmanifesten met bron-/lockfile-/assetchecksums staan ernaast. Bouw deze met de instructies uit de referentierepository.
- IFCX-kern: https://github.com/OpenAEC-Foundation/ifcx-rs/tree/35df7389708b8ef7671b38be208118291f8a81fd ; private compatibiliteitsbranch als externe dependency. Regel beschikbaarheid van noodzakelijke broncode bij openbare uitgifte zonder het privédossier te publiceren.
- Blueprint: https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/tree/cff396557c54271815d1de208b2737805ccd98db ; webbestanden/hashes in `/blueprint/source.json`.

De licenties blijven bij hun onderdelen; de volledige bronvermelding staat één niveau hoger in `THIRD_PARTY_NOTICES.md`. Calc heeft een volledige meegeleverde MIT-distributietekst in `/legal/licenses/calc-LICENSE`. De copyrightvermelding `OpenAEC Foundation and contributors` is door de projectgebruiker opgegeven; de bronrevisie verklaart al MIT. `/legal/source-supplement/studios/calc-license-origin.json` legt de herkomst vast. Het oorspronkelijke upstreamcommit bevat geen LICENSE-bestand; deze toevoeging is als aanvulling vastgelegd.

Voor de collega: zorg voor controleerbare openbare bronlevering voor de exacte gedistribueerde versie, inclusief relevante lokale wijzigingen, afhankelijkheden en bouwinstructies. Noteer de locatie/beoordeling voordat de gate groen wordt. Alleen een link naar de private referentierepository is geen openbare bronlevering.
