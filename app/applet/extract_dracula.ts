import fs from 'fs';
import path from 'path';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

async function main() {
  const pdfPath = path.resolve('/app/applet/public/assets/aistudio/dracula_0858f771.pdf');
  if (!fs.existsSync(pdfPath)) {
    console.error('PDF not found at', pdfPath);
    return;
  }

  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdfDoc = await loadingTask.promise;
  console.log('Total pages:', pdfDoc.numPages);

  let fullText = '';
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(' ');
    fullText += `\n--- PAGE ${i} ---\n` + pageText;
  }

  fs.writeFileSync('/app/applet/src/data/dracula_raw.txt', fullText, 'utf-8');
  console.log('Saved raw text, length:', fullText.length);
}

main().catch(console.error);
