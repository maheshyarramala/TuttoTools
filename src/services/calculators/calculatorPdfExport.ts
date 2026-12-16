import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function createCalculatorPdf(title: string, reportLines: string[]): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor('TuttoTools');
  pdf.setSubject('Calculator result report');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = 595.28, height = 841.89, margin = 48, lineHeight = 15;
  let page = pdf.addPage([width, height]);
  let y = height - margin;
  const newPage = () => { page = pdf.addPage([width, height]); y = height - margin; };
  const write = (value: string, heading = false) => {
    const safe = String(value ?? '').replace(/[^\x20-\x7E]/g, ' ').trim();
    if (!safe) { y -= 7; return; }
    const words = safe.split(/\s+/); let line = ''; const wrapped: string[] = [];
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (next.length > 94 && line) { wrapped.push(line); line = word; } else line = next;
    }
    if (line) wrapped.push(line);
    for (const item of wrapped) {
      if (y < margin + lineHeight) newPage();
      page.drawText(item, { x: margin, y, size: heading ? 11 : 10, font: heading ? bold : regular, color: heading ? rgb(0.12,0.22,0.42) : rgb(0.16,0.19,0.24), maxWidth: width - margin * 2 });
      y -= heading ? 18 : lineHeight;
    }
  };
  page.drawText('TuttoTools', { x: margin, y, size: 9, font: bold, color: rgb(0.18,0.34,0.68) });
  y -= 24; write(title, true); write('Generated: ' + new Date().toLocaleString()); y -= 8;
  page.drawLine({ start:{x:margin,y}, end:{x:width-margin,y}, thickness:0.8, color:rgb(0.82,0.85,0.9) }); y -= 18;
  for (const line of reportLines) write(line, line.startsWith('## '));
  y -= 8;
  write('Planning estimate only. Verify rates, fees, taxes and terms with the relevant bank, broker or provider.');
  write('Calculated locally in your browser by TuttoTools.');
  const pages=pdf.getPages();
  pages.forEach((p,i)=>p.drawText('Page '+(i+1)+' of '+pages.length,{x:width-margin-76,y:24,size:8,font:regular,color:rgb(0.45,0.48,0.54)}));
  const savedBytes = await pdf.save();
  const pdfBuffer = new ArrayBuffer(savedBytes.byteLength);
  new Uint8Array(pdfBuffer).set(savedBytes);
  return new Blob([pdfBuffer], { type: 'application/pdf' });
}