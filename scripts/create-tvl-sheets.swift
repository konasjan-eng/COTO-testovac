import Foundation
import CoreGraphics
import CoreText
import ImageIO

let dest=CommandLine.arguments[1], original=CommandLine.arguments[2]
let sz=CGSize(width:595.28,height:841.89)
let ink=CGColor(gray:0.14,alpha:1), line=CGColor(gray:0.38,alpha:1), white=CGColor(gray:1,alpha:1)
func r(_ x:CGFloat,_ y:CGFloat,_ w:CGFloat,_ h:CGFloat)->CGRect { CGRect(x:x,y:sz.height-y-h,width:w,height:h) }
func box(_ c:CGContext,_ x:CGFloat,_ y:CGFloat,_ w:CGFloat,_ h:CGFloat) {
 c.setStrokeColor(line);c.setLineWidth(0.65);c.stroke(r(x,y,w,h))
}
func segment(_ c:CGContext,_ x:CGFloat,_ y:CGFloat,_ xx:CGFloat,_ yy:CGFloat) {
 c.setStrokeColor(line);c.setLineWidth(0.65)
 c.move(to:CGPoint(x:x,y:sz.height-y));c.addLine(to:CGPoint(x:xx,y:sz.height-yy));c.strokePath()
}
func txt(_ c:CGContext,_ t:String,_ x:CGFloat,_ y:CGFloat,_ size:CGFloat=8,_ bold:Bool=false,_ color:CGColor=ink) {
 let f=CTFontCreateWithName((bold ? "TimesNewRomanPS-BoldMT" : "TimesNewRomanPSMT") as CFString,size,nil)
 let a:[NSAttributedString.Key:Any]=[NSAttributedString.Key(kCTFontAttributeName as String):f,NSAttributedString.Key(kCTForegroundColorAttributeName as String):color]
 let l=CTLineCreateWithAttributedString(NSAttributedString(string:t,attributes:a))
 c.textMatrix = .identity;c.textPosition=CGPoint(x:x,y:sz.height-y);CTLineDraw(l,c)
}
func draw(_ c:CGContext) {
 c.setFillColor(white);c.fill(CGRect(origin:.zero,size:sz))
 let names=["1. POUKÁZKA","2. INVESTICE","3. DOKLAD"]
 let cols=[CGColor(red:0.14,green:0.36,blue:0.65,alpha:1),CGColor(red:0.10,green:0.53,blue:0.29,alpha:1),ink]
 for i in 0..<3 {
  let o=CGFloat(i)*273+4
  txt(c,"Kód použité varianty COTO",23,22+o,7.2,true);box(c,23,26+o,88,15)
  txt(c,names[i],120,37+o,15,true,cols[i])
  txt(c,"Datum prvního vložení",283,22+o,7.2,true);box(c,283,26+o,134,15)
  txt(c,"Počet odeslaných kopií",426,22+o,7.2,true);box(c,426,26+o,142,15)
  box(c,23,46+o,214,43);segment(c,23,67.5+o,237,67.5+o)
  txt(c,"Číslo volené strany",27,59+o,9)
  txt(c,"Číslo vybraného kandidáta",27,80+o,9)
  for n in 0..<2 { box(c,148+CGFloat(n)*15,49+o,15,15) }
  for n in 0..<5 { box(c,163+CGFloat(n)*14.8,71+o,14.8,15) }
  txt(c,"Identifikační kód tiskopisu",23,103+o,7.2)
  txt(c,"4 volitelné symboly",182,103+o,6.3,true)
  for n in 0..<21 { box(c,23+CGFloat(n)*(214/21.0),115+o,214/21.0,17) }
  c.setStrokeColor(ink);c.setLineWidth(1.3)
  c.move(to:CGPoint(x:23+17*(214/21.0),y:sz.height-115-o))
  c.addLine(to:CGPoint(x:23+17*(214/21.0),y:sz.height-132-o));c.strokePath()
  box(c,23,145+o,214,79);segment(c,100,145+o,100,224+o)
  txt(c,"Ověřený správce z ARES",28,154+o,7)
  c.setStrokeColor(line);c.setLineWidth(0.65);c.strokeEllipse(in:r(44,162+o,34,34))
  txt(c,"IČO",55,181+o,7)
  txt(c,"Správce průzkumu",34,205+o,7)
  txt(c,"Datum a čas aktivace TVL",104,155+o,7.5)
  box(c,104,159+o,128,14)
  txt(c,"Podpis obsluhy",104,183+o,7.5);segment(c,100,188+o,237,188+o)
  txt(c,"ČASOVÉ RAZÍTKO",104,199+o,8,true);box(c,104,204+o,128,15)
  box(c,283,46+o,285,88)
  txt(c,"Problémy, návrhy řešení, nápady a projekty",287,57+o,8,true)
  txt(c,"k hodnocení stupnicí 1–9",287,68+o,7.5)
  txt(c,"Hodnocení",537,58+o,6.6,true);txt(c,"1–9",549,68+o,7)
  for n in 0..<3 {
   let y:CGFloat=74+CGFloat(n)*19+o
   box(c,287,y,247,18);box(c,534,y,30,18)
  }
  if i==0 {
   box(c,283,140+o,285,84)
   segment(c,518,140+o,518,210+o);segment(c,283,210+o,568,210+o)
   for (j,t) in ["Jméno a příjmení účastníka","ulice / část obce","obec / PSČ","národnost"].enumerated() {
    txt(c,t,288,151+CGFloat(j)*14+o,7)
    segment(c,375,153+CGFloat(j)*14+o,513,153+CGFloat(j)*14+o)
   }
   box(c,529,152+o,28,34);txt(c,"Osobní QR",528,196+o,6.6)
   txt(c,"RČ",288,220+o,7.5)
   for n in 0..<10 { box(c,311+CGFloat(n)*12,212+o,12,10) }
  }
 }
 for y:CGFloat in [277,550] {
  c.saveGState();c.setStrokeColor(line);c.setLineWidth(0.7);c.setLineDash(phase:0,lengths:[3,3])
  c.move(to:CGPoint(x:36,y:sz.height-y));c.addLine(to:CGPoint(x:559,y:sz.height-y));c.strokePath();c.restoreGState()
  for x:CGFloat in [24,570] {
   c.setStrokeColor(line);c.setLineWidth(0.8)
   c.strokeEllipse(in:r(x-4,y-5,4,4));c.strokeEllipse(in:r(x-4,y+1,4,4))
   segment(c,x,y-3,x+10,y+4);segment(c,x,y+3,x+10,y-4)
  }
 }
}
var bounds=CGRect(origin:.zero,size:sz)
let pdf=CGContext(URL(fileURLWithPath:dest+"/tvl-digitalni-a4.pdf") as CFURL,mediaBox:&bounds,nil)!
pdf.beginPDFPage(nil);draw(pdf);pdf.endPDFPage();pdf.closePDF()
let scale:CGFloat=4
let c=CGContext(data:nil,width:Int(sz.width*scale),height:Int(sz.height*scale),bitsPerComponent:8,bytesPerRow:0,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
c.scaleBy(x:scale,y:scale);draw(c)
let out=CGImageDestinationCreateWithURL(URL(fileURLWithPath:dest+"/tvl-digitalni-a4.png") as CFURL,"public.png" as CFString,1,nil)!
CGImageDestinationAddImage(out,c.makeImage()!,nil);CGImageDestinationFinalize(out)
let source=CGImageSourceCreateWithURL(URL(fileURLWithPath:original) as CFURL,nil)!
let im=CGImageSourceCreateImageAtIndex(source,0,nil)!
var b=CGRect(origin:.zero,size:sz)
let op=CGContext(URL(fileURLWithPath:dest+"/tvl-original-2012.pdf") as CFURL,mediaBox:&b,nil)!
op.beginPDFPage(nil);op.draw(im,in:b);op.endPDFPage();op.closePDF()
