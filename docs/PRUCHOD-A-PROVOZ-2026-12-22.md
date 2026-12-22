# COTO – pracovní průchod a příprava provozu
22. 12. 2026

## Obrazovky
- 02: pouze krátká výzva nad původním logem.
- 03: zachovat text a stávající barvy, vedle loga svislé TVL; návrat ze vzoru zpět na tutéž obrazovku. Nový autorský text dosud nedodán.
- 04: odlišit popis tlačítka a žlutou nápovědu, upravitelné v pravém sloupci. Nápověda pouze na pohyb ukazatele nebo při klávesnicovém zaměření, na telefonu zvláštní rozbalení.
- 05: druhá volba „Otevři seznam správců a vlož kód jiného průzkumu“.
- a: společný seznam správců, vyhledání podle kódu TVL. b: dvouúrovňový přehled návrhů správce (datum, varianta, pořadí, poslední vložení, kód, počet dokončených kopií, součet, název na odsazeném řádku). c: neměnný TVL, výběr jednoho návrhu, přečtení popisu, Zavřít/Kopírovat. d: vlastní TVL, hodnocení 1–9, náhled, PDF/tisk, zkušební odeslání; e: návrat do společného seznamu a kontrola výsledků.
- f: třetí kopie stejného projektu omezena pouze v místním prohlížeči; odeslání ukládá anonymní výsledkový řádek, nikoli okno D. g: odlišné podklady a odsazení názvu.
- Prohlídka COTO: ručně přepínané animované kroky s fiktivními, maskovanými údaji.
- Zachována rozpracovaná úprava 07 – tři volby v záhlaví INVESTICE. Mobilní zobrazení skrývá pracovní editor a umožňuje svislý průchod; náhled A4 zůstává v původním poměru.

## Omezení prototypu a podmínky skutečného provozu
Lokální úložiště není společná databáze; lze je vymazat nebo pozměnit. Nepoužívat pro závazná hlasování, platby, reálná RČ ani ostrá data.
IMEI není dostupné ze standardního webového prohlížeče. Nepoužívat sledovací otisk zařízení. Pro skutečný limit zvolit ověřený účet či jednorázový kryptografický token s odděleným ověřením identity; server musí atomicky kontrolovat max. dvě uplatnění na původní projekt a vyloučit opakované odeslání TVL. Limitu na fyzický telefon nelze tímto zaručit.
ARES potvrzuje existenci subjektu, nikoli oprávnění jednající osoby. Formát čísla účtu není bankovní potvrzení. Nutné ověřit správce a dispozici k účtu přes autorizovanou integraci, nikoliv simulací.
Serverové datové úložiště: identita správce, neměnné vydané TVL, původní projektový klíč, oddělené anonymní záznamy INVESTICE a DOKLAD bez údajů D, jedinečné ID, čas zapisovaný serverem, audit změn, idempotentní odeslání, součty všech správců. Současný prototyp ukládá jen výsledkový řádek, ne oba dokumenty.
Zabezpečení: HTTPS, role a autorizace na serveru, zabezpečené relace, validace vstupů, omezení požadavků, omezení přístupu k údajům, oddělení identity a výsledku; zálohy, obnovení, monitoring, hlášení incidentů a testy. Revize ochrany soukromí a právní průkaznosti, důvěryhodné časové razítko, smluvní podmínky před ostrým použitím.
PP: zvlášť dořešit bankovní potvrzení transakce, oddělit od skóre, v testu žádné platby. VT/VL: potvrdit pravidla hlasování, platnost a ukončování.
Před zveřejněním provést skutečné průchody Chrome na Macu, iOS Safari a Android Chrome: návraty 03–04–05, nápovědy bez přilepení, kopie po výběru, třetí pokus, skóre 1 a 9, A4 s třemi díly, obnovu po restartu, souběžná odeslání; u ostré verze i kontrolu dvou různých zařízení nad společnou databází.
