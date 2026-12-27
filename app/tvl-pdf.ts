// Jednostránkové A4 PDF s vloženým obrázkem. Vše vzniká v prohlížeči.
export function makeA4Pdf(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets = [0];
  let length = 0;
  const append = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    chunks.push(bytes); length += bytes.length;
  };
  const object = (number: number, body: string) => {
    offsets[number] = length;
    append(`${number} 0 obj\n${body}\nendobj\n`);
  };
  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
  offsets[4] = length;
  append(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  append(jpeg); append("\nendstream\nendobj\n");
  const content = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n";
  object(5, `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`);
  const xref = length;
  append("xref\n0 6\n0000000000 65535 f \n");
  for (let n = 1; n <= 5; n++) append(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const result = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; }
  return result;
}

export type SheetField = {
  x: number; y: number; w: number; h: number; centered: boolean; value: string;
};

export async function downloadFilledTvl(source: string, fields: SheetField[]) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 2380; canvas.height = 3368;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Nelze připravit list.");
  context.scale(4, 4);
  context.drawImage(image, 0, 0, 595, 842);
  context.fillStyle = "#17231f";
  for (const field of fields) {
    if (!field.value) continue;
    context.save();
    context.beginPath(); context.rect(field.x, field.y, field.w, field.h); context.clip();
    let size = 8;
    context.font = `600 ${size}px Arial, sans-serif`;
    while (size > 4 && context.measureText(field.value).width > field.w - 3) {
      size -= 0.25; context.font = `600 ${size}px Arial, sans-serif`;
    }
    context.textAlign = field.centered ? "center" : "left";
    context.textBaseline = "middle";
    context.fillText(field.value, field.x + (field.centered ? field.w / 2 : 1), field.y + field.h / 2);
    context.restore();
  }
  const jpeg = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Nelze vytvořit obrázek.")), "image/jpeg", 0.96);
  });
  const pdf = makeA4Pdf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height);
  const url = URL.createObjectURL(new Blob([Uint8Array.from(pdf).buffer], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url; link.download = "COTO-vyplneny-TVL-A4.pdf";
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
