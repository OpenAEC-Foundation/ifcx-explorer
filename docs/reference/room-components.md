# Ruimten en gebouwonderdelen

Alle 37 bronruimten hebben nu afgeleide koppelingen naar bestaande 3D-onderdelen: 1.186 relaties met 741 unieke modelobjecten. Wanden, deuren, ramen, beglazing, stijlen/gevelpanelen en gedeelde vloeren/bovenzijden blijven hun oorspronkelijke identiteit en geometrie behouden. Een onderdeel mag bij meerdere ruimten horen. Er zijn geen nieuwe fysieke objecten, exclusieve containmentrelaties of exact begrensde ruimtevolumes toegevoegd.

## Bediening

Selecteer een ruimte in het ruimteregister of een daglicht-/ventilatierapport. De bijbehorende onderdelen lichten op; de camera focust op de omgeving van het ruimtelabel. De inspector toont de lijst met gekoppelde onderdelen. Focus en Isoleren gebruiken dezelfde selectie. Bij een gekozen onderdeel toont de inspector alle verbonden ruimten; een ruimtekeuze opent de beschikbare berekeningen of het ruimteregister.

De ruimteweergave kiest standaard een horizontale snede op vloerniveau +2,40m om het interieur zichtbaar te maken. Zet de snede uit om ook bovenzijden te bekijken. Gedeelde oppervlakken op een ander bouwlaagniveau blijven beschikbaar in de selectie; expliciete zoek-/categoriefilters worden gerespecteerd. Een gedeelde vloer is nog steeds één volledig bronobject en wordt niet kunstmatig in ruimtevlakken gesplitst.

Toon in3D in het berekeningsdetail en de room-inspector behoudt de ruimte-identiteit. Tekeningnavigatie opent de bestaande gekoppelde ruimteteksten in dezelfde native OCS-sessie. Het voorbeeld blijft alleen-lezen in de Explorer; oorspronkelijke raamgroepen worden hiermee niet automatisch aan afzonderlijke ramen toegeschreven en bronberekeningen worden niet opnieuw uitgevoerd.

## Afleiding en IFCX

De IFC bevat geen IfcSpace-geometrie. Bronruimten en oppervlakten komen uit de tekeningsannotaties. De ruimtenummerteksten zijn als anker naar modelcoördinaten getransformeerd. Dezelfde 90-graden/mm-naar-m-transformatie is onafhankelijk gecontroleerd met 17 verspreide gedeelde SystemPanel-plaatsingen op BG en26 op de verdieping.

`tools/room_import/curate.py` gebruikt uitsluitend de gecureerde publieke seeds en voorbeeldtekeningen. Horizontale doorsneden op +1,20/+2,20m leveren zichtbare nabije wand-/deur-/gevelonderdelen, met2-graden zichtmonsters, een0,18m laagcluster en een begrensde zoekafstand. Geprojecteerde bronoppervlakken voegen de gedeelde vloer/bovenzijde toe. De uitkomst is een indicatieve ruimtelijke context: open deuren en ontbrekende geometrie kunnen ook nabijgelegen aangrenzende context opleveren. Dit zijn geen exacte ruimtebegrenzingen, volledige bouwelementtopologie of nieuwe geotechnische/constructieve goedkeuringen.

De gecureerde invoer staat in `crates/ifcx-reference/data/room-contexts.json`. `models/space-context.ifcx` bewaart twee `openaec::spaceRegistration`-records en37 `openaec::spaceContext`-records met anker, brontekst, tekening, rollen, methode en bewijssoort per onderdeel. `contextFor` koppelt de ruimte, `associates` de gedeelde modelobjecten. Camera-focusgrenzen zijn een weergavehulpmiddel rond het label en geen gemodelleerde ruimtegeometrie.

De generator weigert een gewijzigd gebouw- of tekenzaad zonder opnieuw beoordeelde afleiding. Invoerfingerprints bewaken de gekoppelde ruimte en modelonderdelen. De viewer controleert de gebruikte registratie, eindige plaatsingswaarden, werkelijk gekoppelde brontekst, referenties en consistente relaties. Een `STALE_DERIVATION` schakelt de betreffende ruimtekoppelingen en terugverwijzingen uit en toont een melding; de rest van het project blijft beschikbaar.

## Verificatie

Herhaal: Python-unittests onder `tools/room_import`, de bestaande gebouwcuratietests, Rust-releasewerkruimte en viewer tests/build. `integrations/verify-room-links.mjs` doorloopt alle37 ruimten, twee verdiepingen, focus/isolatie, filters/snede, berekening->3D, gedeelde wand->ruimte en native BP-21/BP-22-selectiebevestiging. Dezelfde omgevingsvariabelen als de bestaande Studio-browserproeven. De lokale geometriecontrole gebruikt `tools/room_import/inspect.py` en schrijft uitsluitend naar de genegeerde `.studio-dev/room-inspection`.

Zie [vastgelegde verificatie](room-components-verification.json). De bestaande daglicht-/ventilatie- en constructieve verificaties blijven historische controlepunten; de nieuwe verificatie beschrijft het actuele uitgebreide pakket. Geen push of publicatie uitgevoerd.


## Ruimtemarkering en gedeelde vloeren

Na de eerste implementatie bleek dat hele gedeelde vloeren de ruimteweergave vertroebelden. Alle37 ruimten hebben daarom een optioneel `displayRegion` in hetzelfde IFCX-contextrecord. De gedeelde vloeren/bovenzijden blijven als normale bronobjecten zichtbaar en verbonden, maar worden bij ruimteselectie niet meer helemaal ingekleurd. Wie een fysiek vloerelement kiest, ziet nog steeds de volledige elementselectie en de verbonden ruimten.

`tools/room_import/regions.py` rastert de bronvloeren op0,12m, sluit muren en deurzones af en verdeelt bereikbare vloercellen vanaf de geregistreerde ruimtelabels. Compacte rij-intervallen vormen uitsluitend een afgeleide weergavemarkering, zonder fysiek vloerobject op te splitsen of een exact IfcSpace-volume te claimen. Onbekende/open grenzen en verschillen tussen model- en tekenversies beïnvloeden de markering. De diagnostische `viewAreaM2` is geen bronhoeveelheid en wordt niet als officiële oppervlakte in de UI getoond.

Gang0.03 heeft in de werkelijk gekoppelde brontekst137,23m²; gang0.20 heeft30,54m². Deze bronwaarden blijven behouden en heten in de inspector Bronoppervlakte/Source area. De marker is geen onafhankelijke verificatie daarvan.

Een apart partition-proof-record legt conservatief alle fysieke bronobjecten, alle bronruimten, de gebruikte ruimtenummerteksten en beide registraties als fingerprint-invoer vast. Daardoor maken ook gewijzigde barrières buiten de oude ledenlijsten de markeringen ongeldig. Verouderde afleidingen onderdrukken de markers. Markeringen volgen bronfilters, sneden, thema en projectwissels; cachegeometrie wordt bij een projectwissel vrijgegeven.

Bij ruimteselectie gebruikt de camera een hoger standpunt, zodat het ruimtevlak achter hogere wanden zichtbaar wordt. Handmatig draaien/zoomen blijft beschikbaar; gewone bouwdeelselectie behoudt het bestaande cameragedrag.

Ruimteverwijzingen staan onder **Verbonden gegevens → Ruimte**: nul is uitgeschakeld, één opent direct en meerdere bieden een keuze. De afzonderlijke lijst met verbonden ruimten is daarmee vervangen. Escape of een primaire klik op lege 3D-ruimte wist de modelselectie en ruimtemarkering; de camera en filters blijven behouden en isolatie wordt beëindigd. Tekstinvoer, dialoogvensters, draaien en rechtsklikken behouden hun eigen gedrag. Zie selectiecontroles in selection-controls-verification.json.
