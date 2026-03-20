import fs from 'fs';
import path from 'path';
import puppeteer from 'puppeteer';

async function buildCombinedHtml(slidesDir) {
  const files = fs.readdirSync(slidesDir).filter(f => f.endsWith('.html') && f.startsWith('slide-')).sort();
  const stylePath = path.join(slidesDir, 'styles.css');
  let styles = '';
  if (fs.existsSync(stylePath)) styles = fs.readFileSync(stylePath, 'utf8');

  const pages = files.map(file => {
    const content = fs.readFileSync(path.join(slidesDir, file), 'utf8');
    // extract body innerHTML
    const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    let bodyInner = bodyMatch ? bodyMatch[1] : content;
    // wrap in page container
    return `<section class="print-page">${bodyInner}</section>`;
  }).join('\n\n<!-- PAGE BREAK -->\n\n');

  const combined = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>GuardianAI Presentation</title>
<style>
/* Inlined styles for print */
${styles}
/* Print-specific adjustments */
@page { size: A4; margin: 0; }
.print-page { page-break-after: always; margin: 0; padding: 0; }
@media print { .container { box-shadow: none; margin: 0; padding: 0; border-radius: 0; } }
</style>
</head>
<body>
${pages}
</body>
</html>`;

  return combined;
}

async function generatePdf() {
  const slidesDir = path.join(process.cwd(), 'presentation');
  const outHtml = path.join(slidesDir, 'combined.html');
  const outPdf = path.join(slidesDir, 'GuardianAI-presentation.pdf');

  const combined = await buildCombinedHtml(slidesDir);
  fs.writeFileSync(outHtml, combined, 'utf8');
  console.log('Wrote combined HTML to', outHtml);

  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto('file://' + outHtml, { waitUntil: 'networkidle0' });
    if (page.emulateMediaType) {
      await page.emulateMediaType('print');
    } else if (page.emulateMedia) {
      await page.emulateMedia({ media: 'print' });
    }
    await page.pdf({ path: outPdf, format: 'A4', printBackground: true, margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' } });
    console.log('Generated PDF at', outPdf);
  } finally {
    await browser.close();
  }
}

generatePdf().catch(err => {
  console.error(err);
  process.exit(1);
});
