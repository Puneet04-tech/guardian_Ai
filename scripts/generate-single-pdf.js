import puppeteer from 'puppeteer';
import path from 'path';

async function generate() {
  const slide = path.join(process.cwd(), 'presentation', 'slide-11-reliable.html');
  const out = path.join(process.cwd(), 'presentation', 'GuardianAI-reliable.pdf');
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto('file://' + slide, { waitUntil: 'networkidle0' });
    if (page.emulateMediaType) await page.emulateMediaType('print');
    await page.pdf({ path: out, format: 'A4', printBackground: true, margin: { top: 0, bottom: 0, left: 0, right: 0 } });
    console.log('Generated reliable PDF at', out);
  } finally {
    await browser.close();
  }
}

generate().catch(err => { console.error(err); process.exit(1); });