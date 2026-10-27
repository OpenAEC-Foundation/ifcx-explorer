# Beganegrondtekening met gekoppeld CAD-paneel

De gebruiker heeft het voorstel goedgekeurd: werk de beganegrondtekening uit met maatvoering, teksten en arceringen en gebruik Open CAD Studio als ingesloten tekenpaneel, met koppelingen naar het gebouwmodel. Het volledige gebouw blijft de centrale projectcontext.

- Eén uitgewerkte beganegrondtekening met broncontouren, leesbare materiaal-/onderdeellabels, ruimtegegevens, maatvoering en arceringen. Gegevens blijven bron, afgeleid of ontwerpaanname onderscheiden. Ruimtevolumes of exacte begrenzingen worden niet verzonnen.
- IFCCAD is de tekenbron in hetzelfde offline IFCX-pakket. Lijnen, maatobjecten, teksten en arceringen hebben eigen identiteiten en getypeerde verwijzingen naar modelonderdelen of bronruimterecords. Maten bewaren meetpunten en eenheden; modelafhankelijkheden bewaren fingerprints voor wijzigingsdetectie.
- Gebruik de bestaande gepinde IFCCAD-reader en CAD-converter waar de benodigde families al ondersteund worden. Controleer het geschreven DXF opnieuw en bouw de selectiekoppeling op de werkelijk geschreven/readback-ID's. Ontbrekende of niet gekwalificeerde weergave wordt zichtbaar gerapporteerd.
- Een gecontroleerde DXF-weergave mag als afgeleid cacheobject in het IFCX-document worden opgenomen, met hash, mappings en conversie-evidence. Deze is geen tweede modelbron en geen belofte van terugschrijven uit CAD.
- Open CAD Studio wordt lokaal geleverd en pas gestart bij het openen van Tekeningen. Een bestaande sessie blijft bestaan bij paneel-/selectiewissels. Het tekenpaneel gebruikt de herbruikbare frame-/controlbridge uit IFCCAD en controleert origin, frame, sessie en documentidentiteit.
- Klikken in CAD selecteert het bijbehorende IFCX-tekenobject en modelonderdeel. Selectie vanuit model/inspectie kan het gekoppelde CAD-object tonen. Meervoudige koppelingen bewaren alle relaties; de huidige fysieke selectie blijft behouden wanneer die bij het tekenobject hoort. Geen selectielussen, extra conversies of camerareloads bij gewone selectie.
- CAD-wijzigingen worden in deze fase niet teruggeschreven naar het IFCX-project. De UI maakt de sessiegrens duidelijk. Nieuwe/onbekende CAD-objecten krijgen geen verzonnen modelkoppeling.
- Bouw en tests zijn reproduceerbaar zonder de oorspronkelijke privébestanden. Eigen voorbeeldopmaak wordt gegenereerd; oorspronkelijke PDF/DWG/IFC blijven privé. De lokale IFCCAD-werkmap wordt alleen gelezen. Overgenomen code/runtime krijgt bronpin, hashes en licentievermelding.
- Blueprint-vormgeving, veilige pakketvervanging, correcte UTF-8, logaritmische 3D-diepte en de bestaande model-/domeinfuncties blijven behouden. Het losse entreevoorbeeld blijft verwijderd.
- Uitvoering blijft lokaal in de bestaande beheerde werkmap, zonder push, merge of publicatie.
