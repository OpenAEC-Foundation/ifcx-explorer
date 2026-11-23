# Opslag en gericht gebruik van een verbonden IFCX-gebouw

Onderzoek van 23 november 2026 op de OpenAEC Referentieschool, broncommit
a11bd7067af0f1655ee1b20202e4143819d1c91e.

**Het onderscheid tussen een compact overdrachtspakket en een efficiënt bevraagbare werkvoorraad is de belangrijkste uitkomst.** CBOR/Zstd levert in deze proef het kleinste pakket. SQLite biedt de snelste gerichte toegang en een bruikbaar mechanisme voor gecontroleerde wijzigingen. Door objecten in gecomprimeerde blokken te groeperen ontstaat een tussenvariant van 33,9 MB, met circa 31 ms voor de balkvraag en circa 34 MB piekprivégeheugen.

Deze proef omvat tien opslagvormen en 120 gecontroleerde leesmetingen. De onderzoekscode is een Python-prototype met bestaande native codecs. De getallen beschrijven het teruglezen en opbouwen van gegevens. Ze meten geen browserweergave, CAD-editor, rekenkern of gerealiseerde versnelling van de Explorer.

**Wat is behouden**

Alle 25 IFCX-documenten en de oorspronkelijke manifestgegevens zijn meegenomen, met 85.622 bronobjecten. Per opslagvorm zijn alle JSON-waarden van elk document vergeleken met een SHA-256-controle. Daarin zitten alle geometrie, schema's, imports, objectpaden, koppelingen, brongegevens, aannames en onbekende velden. Arrays en numerieke waarden blijven behouden. De tekstuele schrijfwijze en volgorde van objectvelden mogen verschillen.

De bestaande Rust-projectloader accepteerde het oorspronkelijke pakket, de canonieke reconstructie en de gewijzigde export alle drie met 25 documenten, 85.622 objecten, 338.715 koppelingen en nul waarschuwingen. Bij een andere JSON-schrijfwijze worden de afgeleide bestandschecksums in het manifest opnieuw berekend. De oorspronkelijke broncontroles blijven in het bewijs bewaard. De fysieke bronbestanden uit het Beatrixdossier vallen buiten dit al eerder gecureerde voorbeeld.

**Volledig inlezen**

Alle getallen zijn medianen van drie runs in een vers proces. MB betekent 1.000.000 bytes. Piekprivégeheugen is de Windows peak-commit-teller van het leesproces tot de gevraagde gegevens zijn opgebouwd; het omvat interpreter, bibliotheken en tijdelijke buffers.

| Opslagvorm | Bestand MB | Volledig laden, ms | Piek privégeheugen, MB |
|---|---:|---:|---:|
| Losse IFCX-JSON-bestanden | 112.40 | 591 | 1005 |
| Huidige IFCX-ZIP | 17.23 | 699 | 1005 |
| Eén JSON met Zstd | 13.46 | 547 | 2116 |
| CBOR met Zstd | 12.43 | 846 | 888 |
| Index + NDJSON, ZIP STORE | 158.50 | 1291 | 1209 |
| Index + NDJSON, ZIP DEFLATE | 17.92 | 1426 | 1208 |
| SQLite met JSON-records | 141.73 | 1147 | 676 |
| SQLite met CBOR/Zstd per object | 71.68 | 1884 | 812 |
| SQLite met CBOR/Zstd-blokken | 33.88 | 1154 | 831 |
| Parquet met CBOR-objectpayloads | 16.44 | 1768 | 1195 |

De bronbestanden samen beslaan 112,4 MB. De huidige ZIP brengt dat terug tot 17,23 MB. CBOR/Zstd komt op 12,43 MB, ongeveer 28% kleiner dan de ZIP. De stap van JSON/Zstd naar CBOR/Zstd levert hier nog ongeveer 8% extra reductie op. Zowel de codering als de compressiemethode bepalen de uitkomst.

Het ene grote JSON-document laadt in deze lezer snel, maar piekt op 2,12 GB. De losse bronbestanden pieken rond 1 GB. Dit is concreet bewijs dat het organiseren en materialiseren van de gegevens invloed heeft op het geheugen. De oorzaak van het eerdere browsergeheugen is hiermee nog niet per component vastgesteld.

De post-alpha-geïnspireerde index/tabelvariant is ongecomprimeerd 158,50 MB. De index alleen is 63,89 MB. Met DEFLATE resteert 17,92 MB, circa 4% boven de huidige ZIP. Volledig laden vraagt in deze proef meer tijd en geheugen dan de huidige ZIP. De administratie van de tabelverwijzingen blijft ook bij gerichte queries een belasting, omdat deze lezer de hele JSON-index opbouwt.

**Gerichte vragen**

De balkvraag betreft funderingsbalk 1 plus alle direct verbonden objecten in de geteste tekening-, reken-, hoeveelheids-, kosten- en planningsrelaties: samen 22 objecten en ongeveer 51 kB JSON. De beganegrondvraag retourneert 1.518 volledige objecten, circa 20,17 MB JSON. De tekeningvraag retourneert alle 18.084 objecten van het beganegrondblad, circa 13,31 MB JSON. Elk queryantwoord is volledig op inhoud en objectaantal gecontroleerd.

| Opslagvorm | Balk, ms | Balk, piek MB | Begane grond, ms | Tekening, ms |
|---|---:|---:|---:|---:|
| Losse IFCX-JSON-bestanden | 851.7 | 1005 | 282 | 67 |
| Huidige IFCX-ZIP | 949.3 | 1005 | 344 | 67 |
| Eén JSON met Zstd | 906.3 | 2116 | 856 | 671 |
| CBOR met Zstd | 1290.7 | 920 | 1233 | 987 |
| Index + NDJSON, ZIP STORE | 755.5 | 1208 | 724 | 769 |
| Index + NDJSON, ZIP DEFLATE | 841.1 | 1209 | 815 | 799 |
| SQLite met JSON-records | 6.4 | 20 | 121 | 94 |
| SQLite met CBOR/Zstd per object | 6.5 | 19 | 170 | 200 |
| SQLite met CBOR/Zstd-blokken | 30.6 | 34 | 151 | 143 |
| Parquet met CBOR-objectpayloads | 116.7 | 124 | 257 | 253 |

SQLite/JSON haalt de balkvraag in circa 6 ms op met circa 20 MB piekprivégeheugen. De huidige ZIP vraagt hiervoor circa 949 ms en 1 GB, omdat het vinden van alle verspreide relaties in deze lezer een brede zoekactie vereist. De SQLite-blokvariant vraagt circa 31 ms en 34 MB. Dat is een aantoonbare winst bij deze kleine, verbonden vraag.

Voor een heel tekenblad werkt de gewone ZIP al goed: circa 67 ms. De lezer opent alleen het benodigde document. De gemeten databasevarianten bieden hier vooral minder geheugenverbruik, en behalen in deze implementaties een langere leestijd. Er is dus geen algemene winnaar voor iedere vraag.

De database met per-object CBOR/Zstd is 71,68 MB. Het groeperen van maximaal 256 objecten per document/bouwlaag/bronvolgorde verlaagt dit naar 33,88 MB. De blokken zijn opslaglocaties. De oorspronkelijke objectpaden blijven de gedeelde identiteit. In deze proef zijn 354 blokken gebruikt.

Parquet komt op 16,44 MB en biedt gerichte toegang. De gebruikte mapping heeft echte getypeerde zoekkolommen, maar bewaart volledige objecten als CBOR-payloads. Meshcoördinaten en alle losse eigenschappen zijn niet volledig tot afzonderlijke kolommen uitgewerkt. Dit is daarmee bewijs voor deze hybride mapping, niet voor de maximaal haalbare prestaties van Parquet.

**Een wijziging opslaan**

Eén begrotingspost van de funderingsbalk kreeg een tariefverhoging met een overeenkomstige aanpassing van het regelbedrag. Alle overige 85.621 objecten en alle andere brondocumenten zijn op ongewijzigde inhoud gecontroleerd. De noodzakelijke manifestchecksums voor de export zijn bijgewerkt.

De prototypelezers/schrijvers voor volledige snapshots schrijven daarbij opnieuw circa 12,4 tot 17,9 MB. De gemeten schrijftijden lopen van circa 347 ms voor JSON/Zstd tot circa 5.443 ms voor de index/tabel-ZIP. Dit zijn enkelvoudige verkennende schrijfmetingen; de leestijden hierboven zijn driemaal herhaald.

In de SQLite-revisieproef blijft de basis behouden. Een voorstel wordt afzonderlijk opgeslagen. Het actuele revisiehoofd verandert pas bij acceptatie. Voorstel plus acceptatie kostten hier samen circa 4,7 ms. Het WAL-journal groeide tot 20.632 bytes, inclusief het tweede voorstel. Dat is een journalomvang, geen meting van fysieke schijfschrijfacties of netwerkverkeer.

Een tweede voorstel op de oude basis werd binnen een transactie geweigerd. Het eerste geaccepteerde hoofd en de oude gegevens bleven intact. De aanvullende afhankelijkhedenproef controleert bovendien een kostenvoorstel dat nog op de actuele kostenversie gebaseerd is, terwijl de gebruikte hoeveelheid inmiddels is veranderd. Die proef legde vast welke invoerversies het voorstel had gebruikt en weigerde acceptatie omdat de hoeveelheid was gewijzigd. Het geldende kostenhoofd bleef behouden en het voorstel bleef beschikbaar voor beoordeling.

De basisqueries van de opslagbenchmark lezen onveranderlijke snapshots. De afzonderlijke revisieproef heeft een eigen query voor geaccepteerde revisiehoofden. Er is geen nieuw opslaan/openen-pad in de productie-Studio's gebouwd.

**Betekenis voor het wijzigingsbeleid**

- Een object kan een blijvende identiteit houden terwijl de fysieke opslaglocatie verandert.
- Een voorstel kan naast het geldende ontwerp worden opgeslagen. Publicatie kiest expliciet welke bijdragen gelden.
- Een oude objectbasis kan een conflict opleveren. Ook gewijzigde onderliggende invoer verdient een controle, zelfs wanneer niemand dezelfde eigenschap heeft aangepast.
- De proef gebruikt een conservatieve controle per volledig object. Gelijktijdige wijzigingen aan onafhankelijke attributen en bouwkundige conflicten vragen aanvullende regels.
- Een database kan transacties, historie en zoekindexen leveren. Vakinhoudelijke goedkeuring, bevoegdheden, geldende ontwerpvarianten en herberekeningsregels blijven afspraken van het project.
- Voor samenwerking tussen organisaties kan een dienst de voorstellen en goedgekeurde versies beheren en complete offline snapshots publiceren. Het gelijktijdig openen van één lokaal SQLite-bestand door verschillende organisaties is niet het onderzochte samenwerkingsmodel.

**Aanknopingspunten voor het gesprek**

1. Moet een overdracht één zelfstandig offline dossier zijn, en mag dagelijks werken daaruit een opnieuw op te bouwen werkdatabase gebruiken?
2. Welke informatie hoort een gebruiker direct te zien, en wat mag pas bij selectie worden geladen?
3. Wie accepteert een voorstel voor afmetingen, belastingen, kosten of planning, en voor welke projectversie geldt die acceptatie?
4. Wanneer mag software afhankelijke informatie bijwerken, en wanneer moet zij om herbeoordeling vragen?
5. Welke afhankelijkheden moet een wijzigingsvoorstel vastleggen om verouderde berekeningen en begrotingen te herkennen?
6. Hoeveel van de wijzigingshistorie moet bij een overdracht meegaan, en welke goedgekeurde momentopnamen moeten blijvend raadpleegbaar zijn?
7. Welke gewone laptop en netwerkverbinding bepalen het prestatiebudget voor onze gebruikers?

**Technische vervolgrichting**

Een kansrijke combinatie bestaat uit een compact, zelfstandig overdrachtspakket, een bevraagbare werkvoorraad en expliciete wijzigingsbijdragen. Hetzelfde informatiemodel en dezelfde identiteiten moeten in alle drie terugkomen. De zoekindex en leesblokken kunnen opnieuw uit de bron worden opgebouwd. Wijzigingsvoorstellen, acceptaties en vrijgegeven versies vormen blijvende projectinformatie en mogen bij zo'n herbouw niet verdwijnen.

Voor een volgende proef verdienen een Rust-reader voor hetzelfde geselecteerde datasetdeel, een slanke object-/relatie-index en een vergelijking met een volledig getypeerde tabelmapping aandacht. Eerst aantonen dat dezelfde gegevens en relaties behouden blijven, daarna pas een Studio op de nieuwe leesroute aansluiten. Ook gedeeltelijke netwerkdownloads, koude starts en de opbouwkosten van een werkdatabase verdienen een volgende meting. Die zijn in deze proef niet gemeten. De Explorer blijft daarbij een verkennend referentieproject.

**Meetmethode en grenzen**

Er is een afgestemd rustig venster gebruikt op deze Windows-laptop, met de bestaande gedeelde runner, 11 van 16 logische processors en lagere prioriteit. Er is geen technische exclusiviteit geclaimd. In alle 120 metingen zijn nul andere runner-owners waargenomen. Algemene systeembelasting en beschikbare RAM zijn per proef vastgelegd.

Het bestandssysteemcache is niet geleegd. De resultaten zijn warm-cache metingen met verse processen. De eerste negen varianten zijn per ronde willekeurig afgewisseld; de blokvariant is daarna in hetzelfde venster gemeten. De Python-runtime en de verschillende native bibliotheken beïnvloeden zowel tijd als geheugen. Validatiehashes zijn na de laadmeting berekend.

De tabelvariant gebruikt attribuutverwijzingen en VALUE-bijdragen die op post-alpha zijn geïnspireerd, met behoud van de bestaande documentgrenzen. Zij is geen conforme post-alpha-implementatie. De SQLite- en CBOR-varianten zijn eveneens proefcoderingen. Een generieke IFCX-reader kan deze artefacten niet rechtstreeks openen. Herstelde alpha-brondocumenten worden apart met de bestaande loader gecontroleerd.

De proef vergelijkt volledig gegevensbehoud op ons gebouwvoorbeeld. Zij certificeert geen algemeen IFCX-formaat, verliesloze interoperabiliteit tussen alle Studio's of een productiesnelheid. De byte-identiteit van de JSON-opmaak is ook geen eis van deze semantische vergelijking.

**Bewijs en herhaling**

- [Samenvatting en spreiding](summary.json)
- [108 oorspronkelijke leesproeven](trials.json)
- [12 aanvullende blokproeven](grouped-trials.json)
- [Bron- en querycontroles](expected.json)
- [Opbouw en omvang van de varianten](artifacts.json)
- [Gecomprimeerde blokken](blocks-artifact.json)
- [Wijzigingsproef](update.json)
- [Afhankelijkhedencontrole](dependency-guard.json)
- [Native readback](native-readback.json)
- [Onderzoekscode en reproduceerstappen](../../../tools/storage-study/README.md)

**Lokale afronding**

De tijdelijke opslagvarianten, gereconstrueerde bronkopie en aparte Python-omgeving zijn verwijderd: 1.020.762.095 bytes aan reproduceerbare bestanden. Onderzoekscode en volledig meetbewijs blijven bewaard. De bestaande hoofd-targetmap is hergebruikt; er is geen nieuwe compiler-cache gemaakt. Andere taakbranches en werkmappen zijn behouden wegens taakbezit en lokaal materiaal, zie [audit](retained-local-refs.json). Bronvingerafdrukken van de onderzoekscode staan [hier](research-source-hashes.json).
