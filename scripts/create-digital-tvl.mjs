import { writeFileSync } from "node:fs";
function createDigitalTvl() {
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842"><rect width="595" height="842" fill="white"/>'];
  const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const txt = (t,x,y,size=8,bold=false,color="#242424",anchor="start") => out.push(`<text x="${x}" y="${y}" font-family="Times New Roman, serif" font-size="${size}" font-weight="${bold?700:400}" fill="${color}" text-anchor="${anchor}">${esc(t)}</text>`);
  const box = (x,y,w,h) => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#616161" stroke-width=".65"/>`);
  const line = (x,y,a,b,w=.65,dash="") => out.push(`<path d="M${x} ${y} L${a} ${b}" fill="none" stroke="#616161" stroke-width="${w}"${dash?` stroke-dasharray="${dash}"`:""}/>`);
  const names=["1. POUKÁZKA","2. INVESTICE","3. DOKLAD"], colors=["#245ca6","#19874a","#242424"];
  for(let i=0;i<3;i++){
    const o=i*273+4;
    txt("Kód použité varianty COTO",23,22+o,7.2,true);box(23,26+o,88,15);
    txt(names[i],120,37+o,15,true,colors[i]);
    txt("Datum prvního vložení",283,22+o,7.2,true);box(283,26+o,134,15);
    txt("Počet odeslaných kopií",426,22+o,7.2,true);box(426,26+o,142,15);
    box(23,46+o,214,43);line(23,67.5+o,237,67.5+o);
    txt("Číslo volené strany",27,59+o,9);txt("Číslo vybraného kandidáta",27,80+o,9);
    for(let n=0;n<2;n++)box(148+n*15,49+o,15,15);
    for(let n=0;n<5;n++)box(163+n*14.8,71+o,14.8,15);
    txt("Identifikační kód tiskopisu",23,103+o,7.2);
    txt("4 volitelné symboly",237,103+o,7.2,false,"#242424","end");
    for(let n=0;n<21;n++)box(23+n*214/21,115+o,214/21,17);
    line(23+17*214/21,115+o,23+17*214/21,132+o,1.3);
    box(23,145+o,214,79);line(100,145+o,100,224+o);
    txt("Ověřený správce z ARES",28,154+o,7);
    out.push(`<ellipse cx="61" cy="${179+o}" rx="17" ry="17" stroke="#616161" stroke-width=".65" fill="none"/>`);
    txt("IČO",55,181+o,7);txt("Správce průzkumu",34,205+o,7);
    txt("Datum a čas aktivace TVL",104,155+o,7.5);box(104,159+o,128,14);
    txt("Podpis obsluhy",104,183+o,7.5);line(100,188+o,237,188+o);
    txt("ČASOVÉ RAZÍTKO",104,199+o,8,true);box(104,204+o,128,15);
    box(283,46+o,285,88);txt("Problémy, návrhy řešení, nápady a projekty",287,57+o,8,true);
    txt("k hodnocení stupnicí 1–9",287,68+o,7.5);
    txt("Hodnocení",537,58+o,6.6,true);txt("1–9",549,68+o,7);
    for(let n=0;n<3;n++){const y=74+n*19+o;box(287,y,247,18);box(534,y,30,18);}
    if(i===0){
      box(283,140+o,285,84);line(518,140+o,518,210+o);line(283,210+o,568,210+o);
      ["Jméno a příjmení účastníka","ulice / část obce","obec / PSČ","národnost"].forEach((t,j)=>{
        txt(t,288,151+j*14+o,7);line(375,153+j*14+o,513,153+j*14+o);
      });
      box(529,152+o,28,34);txt("Osobní QR",528,196+o,6.6);
      txt("RČ",288,220+o,7.5);for(let n=0;n<10;n++)box(311+n*12,212+o,12,10);
    }
  }
  for(const y of [277,550]){
    line(36,y,559,y,.7,"3 3");
    for(const x of [24,570]){
      out.push(`<g fill="none" stroke="#616161" stroke-width=".8"><circle cx="${x-2}" cy="${y-3}" r="2"/><circle cx="${x-2}" cy="${y+3}" r="2"/></g>`);
      line(x,y-3,x+10,y+4,.8);line(x,y+3,x+10,y-4,.8);
    }
  }
  return out.join("")+"</svg>";
}
writeFileSync(new URL("../public/tvl-digitalni-a4.svg", import.meta.url), createDigitalTvl());
