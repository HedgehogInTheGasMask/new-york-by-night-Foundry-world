// Inspect the setup page controls while a world is active (find the way to stop the active world).
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1500, height: 950 });
await page.goto('http://132.243.125.175:30000/setup', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
const out = await page.evaluate(() => ({
  url: location.href,
  actions: [...document.querySelectorAll('[data-action]')].map(e => `${e.tagName}.${e.className.split(' ').slice(0, 3).join('.')}[${e.dataset.action}]${e.dataset.packageId ? '(' + e.dataset.packageId + ')' : ''}`).slice(0, 60),
  text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 700),
}));
console.log(JSON.stringify(out, null, 1));
await browser.close();
