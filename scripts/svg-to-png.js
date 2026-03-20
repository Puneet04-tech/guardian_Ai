import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';

(async function() {
  const svgPath = path.join(process.cwd(),'presentation','assets','architecture.svg');
  const outPath = path.join(process.cwd(),'presentation','assets','architecture.png');
  if(!fs.existsSync(svgPath)) { console.error('SVG not found', svgPath); process.exit(1); }
  const html = `<!doctype html><html><body style="margin:0;background:transparent"><div id="root">${fs.readFileSync(svgPath,'utf8')}</div></body></html>`;
  const tmp = path.join(process.cwd(),'tmp-svg.html');
  fs.writeFileSync(tmp, html, 'utf8');
  const browser = await puppeteer.launch({ args:['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 900, height: 520, deviceScaleFactor: 2 });
  await page.goto('file://'+tmp, { waitUntil: 'networkidle0' });
  const el = await page.$('#root');
  await el.screenshot({ path: outPath, omitBackground: true });
  await browser.close();
  fs.unlinkSync(tmp);
  console.log('Wrote', outPath);
})();